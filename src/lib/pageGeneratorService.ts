import express from 'express';
import type { Request, Response, Router } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { BlockLayout, BlockType, PageBlock, ShopType } from '../types.ts';
import {
  ALLOWED_BLOCK_TYPES,
  isSafeUrl,
  sanitizePageBlocksForStorage,
  sanitizeSafeUrl,
  sanitizeSlug,
} from '../utils/cms.ts';

export interface PageGenerationRequestContext {
  prompt: string;
  tone: 'editorial' | 'commercial' | 'minimal' | 'warm';
  blockCount: 'compact' | 'standard' | 'complete';
  shopType: ShopType;
  boutiqueName: string;
  tagline: string;
  city: string;
  categories: string[];
  productNames: string[];
  allowedImageUrls: string[];
}

export interface GeneratedPageResult {
  title: string;
  slug: string;
  seoTitle: string;
  seoDescription: string;
  blocks: PageBlock[];
}

export interface PageGeneratorServiceOptions {
  apiKey?: string;
  rateLimitWindowMs?: number;
  rateLimitMax?: number;
  now?: () => number;
  generateFn?: (ctx: PageGenerationRequestContext) => Promise<unknown>;
}

const VALID_TONES = ['editorial', 'commercial', 'minimal', 'warm'] as const;
const VALID_COUNTS = ['compact', 'standard', 'complete'] as const;
const VALID_SHOP_TYPES: readonly ShopType[] = [
  'boucherie',
  'boulangerie',
  'deco',
  'fleuriste',
  'epicerie',
];

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function cleanMultiline(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim().length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '127.0.0.1';
}

export function validatePageGenerationInput(
  body: Record<string, unknown>,
): { ok: true; ctx: PageGenerationRequestContext } | { ok: false; error: string } {
  const prompt = cleanMultiline(body.prompt, 600);
  if (prompt.length < 5) {
    return {
      ok: false,
      error: 'Décrivez la page souhaitée en au moins 5 caractères.',
    };
  }

  const rawTone = cleanStr(body.tone, 20);
  const tone = (VALID_TONES as readonly string[]).includes(rawTone)
    ? (rawTone as PageGenerationRequestContext['tone'])
    : 'editorial';

  const rawCount = cleanStr(body.blockCount, 20);
  const blockCount = (VALID_COUNTS as readonly string[]).includes(rawCount)
    ? (rawCount as PageGenerationRequestContext['blockCount'])
    : 'standard';

  const rawShopType = cleanStr(body.shopType, 24);
  const shopType = (VALID_SHOP_TYPES as readonly string[]).includes(rawShopType)
    ? (rawShopType as ShopType)
    : 'deco';

  const boutiqueName = cleanStr(body.boutiqueName, 80) || 'Boutique';
  const tagline = cleanStr(body.tagline, 160) || 'Sélection artisanale';
  const city = cleanStr(body.city, 60) || 'Paris';

  const categories = Array.isArray(body.categories)
    ? body.categories
        .map((c) => cleanStr(c, 48))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  const productNames = Array.isArray(body.productNames)
    ? body.productNames
        .map((p) => cleanStr(p, 80))
        .filter(Boolean)
        .slice(0, 15)
    : [];

  const allowedImageUrls = Array.isArray(body.allowedImageUrls)
    ? body.allowedImageUrls
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter((u) => isSafeUrl(u))
        .slice(0, 12)
    : [];

  return {
    ok: true,
    ctx: {
      prompt,
      tone,
      blockCount,
      shopType,
      boutiqueName,
      tagline,
      city,
      categories,
      productNames,
      allowedImageUrls,
    },
  };
}

export function buildPageGenerationPrompt(ctx: PageGenerationRequestContext): string {
  const targetCount =
    ctx.blockCount === 'compact' ? '3' : ctx.blockCount === 'complete' ? '6' : '4 ou 5';
  const toneInstruction =
    ctx.tone === 'commercial'
      ? 'direct, orienté conversion et bénéfices produits'
      : ctx.tone === 'minimal'
        ? 'épuré, concis et haut de gamme'
        : ctx.tone === 'warm'
          ? 'chaleureux, accueillant et proche du client'
          : 'éditorial, authentique et artisanal';

  return [
    `Boutique : "${ctx.boutiqueName}" (${ctx.shopType}) à ${ctx.city}.`,
    `Accroche : "${ctx.tagline}".`,
    ctx.categories.length > 0 ? `Rayons existants : ${ctx.categories.join(', ')}.` : '',
    ctx.productNames.length > 0 ? `Exemples de produits : ${ctx.productNames.join(', ')}.` : '',
    `Objectif de la page demandée : ${ctx.prompt}`,
    `Ton rédactionnel : ${toneInstruction}.`,
    `Nombre de blocs attendu : ${targetCount} blocs complémentaires.`,
    `Types de blocs autorisés : hero, richtext, image, imagegallery, productgrid, categorygrid, featuredproducts, testimonials, faq, contactform, openinghours, map, cta, blogfeed.`,
    `Pour optimiser la mise en page sur 12 colonnes (colSpan: 12, 8, 6 ou 4), combine quand c'est pertinent des paires complémentaires côte à côte (ex: richtext colSpan 8 + image colSpan 4, ou openinghours colSpan 6 + map colSpan 6), tout en gardant hero/productgrid/cta en colSpan 12.`,
    `Pour imageSlotIndex, choisis un entier entre 0 et ${Math.max(0, ctx.allowedImageUrls.length - 1)} correspondant aux visuels de la boutique.`,
    `Rédige exclusivement en français naturel sans placeholder générique.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function normalizeGeneratedPagePayload(
  raw: unknown,
  ctx: PageGenerationRequestContext,
): GeneratedPageResult {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const title = cleanStr(obj.title, 100) || 'Nouvelle page';
  const slug = sanitizeSlug(cleanStr(obj.slug, 60) || title, 60);
  const seoTitle = cleanStr(obj.seoTitle, 160) || `${title} — ${ctx.boutiqueName}`.slice(0, 160);
  const seoDescription =
    cleanStr(obj.seoDescription, 320) ||
    `${title} chez ${ctx.boutiqueName} à ${ctx.city}.`.slice(0, 320);

  const rawBlocks = Array.isArray(obj.blocks) ? obj.blocks.slice(0, 8) : [];
  const defaultImg = ctx.allowedImageUrls[0] || '';
  const pickImage = (slotIdx: unknown, fallbackIdx: number) => {
    if (ctx.allowedImageUrls.length === 0) return '';
    const idx =
      typeof slotIdx === 'number' && Number.isFinite(slotIdx)
        ? Math.abs(Math.round(slotIdx)) % ctx.allowedImageUrls.length
        : fallbackIdx % ctx.allowedImageUrls.length;
    return sanitizeSafeUrl(ctx.allowedImageUrls[idx], defaultImg);
  };

  const mapped: PageBlock[] = rawBlocks.map((entry, idx) => {
    const b = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const rawType = cleanStr(b.type, 32) as BlockType;
    const type: BlockType = ALLOWED_BLOCK_TYPES.includes(rawType) ? rawType : 'richtext';

    const colSpanNum = Number(b.colSpan);
    const colSpan: BlockLayout['colSpan'] =
      colSpanNum === 4 || colSpanNum === 6 || colSpanNum === 8 ? colSpanNum : 12;

    const colsNum = Number(b.columns);
    const columns: BlockLayout['columns'] =
      colsNum === 1 || colsNum === 2 ? colsNum : 3;

    const rawLayoutTone = cleanStr(b.layoutTone, 16);
    const layoutTone: BlockLayout['tone'] =
      rawLayoutTone === 'surface' || rawLayoutTone === 'accent'
        ? rawLayoutTone
        : 'default';

    const rawItems = Array.isArray(b.items) ? b.items.slice(0, 10) : [];
    const items = rawItems.map((it, iIdx) => {
      const itemObj = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
      return {
        id: `it_${Date.now().toString(36)}_${idx}_${iIdx}`,
        ...(itemObj.title ? { title: cleanStr(itemObj.title, 100) } : {}),
        ...(itemObj.subtitle ? { subtitle: cleanStr(itemObj.subtitle, 100) } : {}),
        ...(itemObj.description ? { description: cleanMultiline(itemObj.description, 400) } : {}),
        ...(itemObj.author ? { author: cleanStr(itemObj.author, 80) } : {}),
        ...(typeof itemObj.rating === 'number'
          ? { rating: Math.min(5, Math.max(1, Math.round(itemObj.rating))) }
          : {}),
        ...(itemObj.question ? { question: cleanStr(itemObj.question, 160) } : {}),
        ...(itemObj.answer ? { answer: cleanMultiline(itemObj.answer, 400) } : {}),
        ...(type === 'imagegallery'
          ? { imageUrl: pickImage(itemObj.imageSlotIndex, idx + iIdx) }
          : {}),
      };
    });

    const block: PageBlock = {
      id: `blk_${Date.now().toString(36)}_${idx}`,
      type,
      ...(b.title ? { title: cleanStr(b.title, 160) } : {}),
      ...(b.subtitle ? { subtitle: cleanStr(b.subtitle, 240) } : {}),
      ...(b.content ? { content: cleanMultiline(b.content, 5000) } : {}),
      ...(b.buttonText ? { buttonText: cleanStr(b.buttonText, 80) } : {}),
      ...(b.buttonUrl ? { buttonUrl: sanitizeSafeUrl(String(b.buttonUrl), '#collection') } : {}),
      ...(type === 'hero' || type === 'image'
        ? { imageUrl: pickImage(b.imageSlotIndex, idx) }
        : {}),
      ...(items.length > 0 ? { items } : {}),
      settings: {
        ...(type === 'featuredproducts'
          ? { onlyFeatured: true, maxItems: 4 }
          : type === 'productgrid'
            ? {
                onlyFeatured: false,
                categoryFilter:
                  b.categoryFilter && typeof b.categoryFilter === 'string'
                    ? cleanStr(b.categoryFilter, 60)
                    : 'Tous',
              }
            : {}),
        layout: {
          colSpan,
          columns,
          tone: layoutTone,
          padding: ctx.tone === 'minimal' ? 'spacious' : 'normal',
          align: type === 'cta' ? 'center' : 'left',
        },
      },
    };

    return block;
  });

  return {
    title,
    slug,
    seoTitle,
    seoDescription,
    blocks: sanitizePageBlocksForStorage(mapped),
  };
}

const PAGE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Titre court et clair de la page en français.' },
    slug: { type: Type.STRING, description: 'Slug URL en minuscules sans accents.' },
    seoTitle: { type: Type.STRING, description: 'Balise title SEO optimisée (<= 70 caractères).' },
    seoDescription: { type: Type.STRING, description: 'Meta description concise (<= 155 caractères).' },
    blocks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            description: 'Un des types autorisés : hero, richtext, image, imagegallery, productgrid, categorygrid, featuredproducts, testimonials, faq, contactform, openinghours, map, cta, blogfeed',
          },
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          content: { type: Type.STRING },
          buttonText: { type: Type.STRING },
          buttonUrl: { type: Type.STRING },
          imageSlotIndex: { type: Type.INTEGER },
          colSpan: { type: Type.INTEGER, description: '12 (pleine largeur), 8 (2/3), 6 (1/2), ou 4 (1/3)' },
          columns: { type: Type.INTEGER, description: '1, 2 ou 3 colonnes internes' },
          layoutTone: { type: Type.STRING, description: 'default, surface ou accent' },
          categoryFilter: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subtitle: { type: Type.STRING },
                description: { type: Type.STRING },
                author: { type: Type.STRING },
                rating: { type: Type.INTEGER },
                question: { type: Type.STRING },
                answer: { type: Type.STRING },
                imageSlotIndex: { type: Type.INTEGER },
              },
            },
          },
        },
        required: ['type', 'title'],
      },
    },
  },
  required: ['title', 'slug', 'seoTitle', 'seoDescription', 'blocks'],
};

export function createPageGeneratorRouter(
  options: PageGeneratorServiceOptions = {},
): Router {
  const router = express.Router();
  const rateLimitWindowMs = options.rateLimitWindowMs ?? 10 * 60 * 1000;
  const rateLimitMax = options.rateLimitMax ?? 12;
  const now = options.now ?? (() => Date.now());
  const ipTimestamps = new Map<string, number[]>();

  router.post(
    '/generate',
    express.json({ limit: '24kb' }),
    async (req: Request, res: Response) => {
      const currentNow = now();
      const clientIp = getClientIp(req);

      const recent = (ipTimestamps.get(clientIp) || []).filter(
        (ts) => currentNow - ts < rateLimitWindowMs,
      );
      if (recent.length >= rateLimitMax) {
        const oldest = recent[0] ?? currentNow;
        const retryAfterSec = Math.max(
          1,
          Math.ceil((rateLimitWindowMs - (currentNow - oldest)) / 1000),
        );
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Limite de génération atteinte momentanément. Patientez quelques instants.',
        });
        return;
      }

      const body = (
        req.body && typeof req.body === 'object' ? req.body : {}
      ) as Record<string, unknown>;
      const parsed = validatePageGenerationInput(body);
      if (!parsed.ok) {
        res.status(400).json({
          ok: false,
          code: 'VALIDATION_ERROR',
          error: parsed.error,
        });
        return;
      }

      const apiKey = (options.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
      if (!options.generateFn && (!apiKey || apiKey === 'MY_GEMINI_API_KEY')) {
        res.status(503).json({
          ok: false,
          code: 'AI_NOT_CONFIGURED',
          error:
            'La clé GEMINI_API_KEY n’est pas configurée côté serveur. Utilisez les modèles interactifs instantanés ou ajoutez la clé dans Settings > Secrets.',
        });
        return;
      }

      recent.push(currentNow);
      ipTimestamps.set(clientIp, recent);

      try {
        let rawPayload: unknown;
        if (options.generateFn) {
          rawPayload = await options.generateFn(parsed.ctx);
        } else {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: buildPageGenerationPrompt(parsed.ctx),
            config: {
              systemInstruction:
                'Tu es un architecte CMS e-commerce francophone. Génère des pages web structurées, sobres et authentiques au format JSON strict conforme au schéma.',
              responseMimeType: 'application/json',
              responseSchema: PAGE_RESPONSE_SCHEMA,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });

          const jsonText = (response.text ?? '{}').trim();
          rawPayload = JSON.parse(jsonText);
        }

        const page = normalizeGeneratedPagePayload(rawPayload, parsed.ctx);
        if (page.blocks.length === 0) {
          res.status(502).json({
            ok: false,
            code: 'EMPTY_GENERATION',
            error: 'La proposition générée ne contenait aucun bloc exploitable. Reformulez votre demande.',
          });
          return;
        }

        res.json({ ok: true, page });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur de génération.';
        const lower = message.toLowerCase();
        if (lower.includes('403') || lower.includes('permission') || lower.includes('api_key')) {
          res.status(502).json({
            ok: false,
            code: 'GEMINI_AUTH_ERROR',
            error: 'Vérifiez la clé API Gemini dans Settings > Secrets.',
          });
          return;
        }
        if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
          res.status(429).json({
            ok: false,
            code: 'GEMINI_QUOTA',
            error: 'Quota Gemini temporairement atteint. Utilisez un modèle interactif ou réessayez plus tard.',
          });
          return;
        }
        res.status(500).json({
          ok: false,
          code: 'GENERATION_FAILED',
          error: 'Impossible de générer la page pour le moment. Réessayez ou partez d’un modèle interactif.',
        });
      }
    },
  );

  return router;
}
