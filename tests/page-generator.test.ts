import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { terminate } from 'firebase/firestore';
import { db } from '../src/firebase';

import {
  isValidPageBlock,
  sanitizeBlockSettings,
  sanitizePageBlocksForStorage,
} from '../src/utils/cms';
import {
  buildInteractiveBlueprintPage,
  PAGE_BLUEPRINTS,
} from '../src/utils/pageTemplates';
import {
  createPageGeneratorRouter,
  normalizeGeneratedPagePayload,
  validatePageGenerationInput,
} from '../src/lib/pageGeneratorService';
import type { BoutiqueConfig, Product } from '../src/types';

function makeBoutique(): BoutiqueConfig {
  return {
    id: 'main',
    ownerUid: 'owner-1',
    name: 'Maison Valmont',
    tagline: 'Artisanat & saveurs du terroir',
    city: 'Lyon',
    currency: 'EUR',
    shopType: 'boucherie',
  };
}

function makeProduct(id: string, category: string, featured = false): Product {
  return {
    id,
    ownerUid: 'owner-1',
    name: `Produit ${id}`,
    sku: `SKU-${id}`,
    category,
    description: 'Description authentique',
    price: 24,
    costPrice: 10,
    stock: 8,
    lowStockThreshold: 2,
    imageUrl: '/src/assets/images/product_cote_boeuf_1795944255819.jpg',
    active: true,
    featured,
    salesCount: 3,
  };
}

describe('Interactive Page Generator & Multi-Column Grid', () => {
  it('sanitizes and clamps BlockSettings colSpan, minHeight, and maxItems safely', () => {
    const cleaned = sanitizeBlockSettings({
      onlyFeatured: true,
      maxItems: 999,
      layout: {
        colSpan: 6,
        minHeight: 'medium',
        columns: 2,
        padding: 'spacious',
        align: 'center',
        tone: 'accent',
      },
    });
    assert.deepEqual(cleaned, {
      onlyFeatured: true,
      maxItems: 24,
      layout: {
        colSpan: 6,
        minHeight: 'medium',
        columns: 2,
        padding: 'spacious',
        align: 'center',
        tone: 'accent',
      },
    });

    const sanitizedInvalid = sanitizeBlockSettings({
      layout: {
        colSpan: 5 as unknown as 12,
        minHeight: 'huge' as unknown as 'auto',
        columns: 9 as unknown as 3,
      },
    });
    assert.equal(sanitizedInvalid, undefined);

    const blocks = sanitizePageBlocksForStorage([
      {
        id: 'blk_1',
        type: 'richtext',
        title: 'Notre atelier',
        buttonUrl: 'javascript:alert(1)',
        settings: {
          layout: {
            colSpan: 8,
            minHeight: 'tall',
            tone: 'surface',
          },
        },
      },
    ]);
    assert.equal(blocks[0].buttonUrl, '#collection');
    assert.equal(blocks[0].settings?.layout?.colSpan, 8);
    assert.equal(blocks[0].settings?.layout?.minHeight, 'tall');
  });

  it('builds valid multi-column blueprints and supports stacked full-width mode', () => {
    const boutique = makeBoutique();
    const products = [
      makeProduct('1', 'Maturation', true),
      makeProduct('2', 'Volailles', false),
    ];

    for (const bp of PAGE_BLUEPRINTS) {
      const balanced = buildInteractiveBlueprintPage({
        blueprintId: bp.id,
        shopType: 'boucherie',
        boutique,
        products,
        mediaAssets: [],
        tone: 'editorial',
        density: 'balanced',
      });
      assert.ok(balanced.title.length > 0);
      assert.ok(balanced.slug.length > 0);
      assert.ok(balanced.blocks.length >= 3);
      for (const blk of balanced.blocks) {
        assert.equal(isValidPageBlock(blk), true);
      }

      const stacked = buildInteractiveBlueprintPage({
        blueprintId: bp.id,
        shopType: 'boucherie',
        boutique,
        products,
        mediaAssets: [],
        tone: 'minimal',
        density: 'stacked',
      });
      for (const blk of stacked.blocks) {
        assert.equal(blk.settings?.layout?.colSpan, 12);
      }
    }

    const atelierBalanced = buildInteractiveBlueprintPage({
      blueprintId: 'about_atelier',
      shopType: 'boucherie',
      boutique,
      products,
      mediaAssets: [],
      density: 'balanced',
    });
    const spans = atelierBalanced.blocks.map((b) => b.settings?.layout?.colSpan);
    assert.ok(spans.some((s) => s !== 12), 'Expected side-by-side colSpan in balanced layout');
  });

  it('validates generation input and normalizes AI payloads safely', () => {
    const bad = validatePageGenerationInput({ prompt: 'ab' });
    assert.equal(bad.ok, false);

    const parsed = validatePageGenerationInput({
      prompt: 'Page spéciale coffrets cadeaux pour les fêtes',
      tone: 'warm',
      blockCount: 'standard',
      shopType: 'boulangerie',
      boutiqueName: 'Fournil Lyon',
      allowedImageUrls: [
        'javascript:alert(1)',
        'https://images.exemple.fr/pain.jpg',
        '/src/assets/images/hero.jpg',
      ],
    });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.deepEqual(parsed.ctx.allowedImageUrls, [
      'https://images.exemple.fr/pain.jpg',
      '/src/assets/images/hero.jpg',
    ]);

    const normalized = normalizeGeneratedPagePayload(
      {
        title: 'Coffrets des Fêtes',
        slug: 'Coffrets des Fêtes !!',
        seoTitle: 'Coffrets Artisanaux — Fournil Lyon',
        seoDescription: 'Découvrez nos coffrets préparés sur commande.',
        blocks: [
          {
            type: 'hero',
            title: 'Coffrets de fin d’année',
            buttonText: 'Commander',
            buttonUrl: 'javascript:evil()',
            imageSlotIndex: 1,
            colSpan: 12,
          },
          {
            type: 'unknown_hacked_type',
            title: 'Histoire de la maison',
            colSpan: 8,
            layoutTone: 'surface',
          },
          {
            type: 'faq',
            title: 'Questions fréquentes',
            colSpan: 4,
            items: [
              { question: 'Quand réserver ?', answer: '48h à l’avance.' },
            ],
          },
        ],
      },
      parsed.ctx,
    );

    assert.equal(normalized.slug, 'coffrets-des-fetes');
    assert.equal(normalized.blocks[0].buttonUrl, '#collection');
    assert.equal(normalized.blocks[0].imageUrl, '/src/assets/images/hero.jpg');
    assert.equal(normalized.blocks[1].type, 'richtext');
    assert.equal(normalized.blocks[1].settings?.layout?.colSpan, 8);
    assert.equal(normalized.blocks[2].settings?.layout?.colSpan, 4);
    assert.equal(normalized.blocks[2].items?.[0].question, 'Quand réserver ?');
  });

  describe('HTTP /api/pages/generate endpoint', () => {
    let clockNow = 1_700_000_000_000;
    const appNoKey = express();
    appNoKey.use(
      '/api/pages',
      createPageGeneratorRouter({ apiKey: 'MY_GEMINI_API_KEY' }),
    );

    const appWithMock = express();
    appWithMock.use(
      '/api/pages',
      createPageGeneratorRouter({
        rateLimitMax: 2,
        rateLimitWindowMs: 60_000,
        now: () => clockNow,
        generateFn: async () => ({
          title: 'Traiteur Événements',
          slug: 'traiteur-evenements',
          seoTitle: 'Service Traiteur — Maison Valmont',
          seoDescription: 'Buffets sur mesure pour réceptions.',
          blocks: [
            { type: 'hero', title: 'Traiteur sur mesure', colSpan: 12 },
            { type: 'contactform', title: 'Demander un devis', colSpan: 12 },
          ],
        }),
      }),
    );

    const serverNoKey = http.createServer(appNoKey);
    const serverMock = http.createServer(appWithMock);
    let urlNoKey = '';
    let urlMock = '';

    async function listenIfNeeded(srv: http.Server, currentUrl: string): Promise<string> {
      if (currentUrl) return currentUrl;
      await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
      const addr = srv.address();
      assert.ok(addr && typeof addr === 'object');
      return `http://127.0.0.1:${addr.port}`;
    }

    after(async () => {
      serverNoKey.closeAllConnections();
      serverMock.closeAllConnections();
      await Promise.all([
        new Promise<void>((resolve) => serverNoKey.close(() => resolve())),
        new Promise<void>((resolve) => serverMock.close(() => resolve())),
      ]);
      await terminate(db).catch(() => undefined);
    });

    it('returns HTTP 503 AI_NOT_CONFIGURED when GEMINI_API_KEY is missing or placeholder', async () => {
      urlNoKey = await listenIfNeeded(serverNoKey, urlNoKey);
      const res = await fetch(`${urlNoKey}/api/pages/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Créer une page atelier artisanale' }),
      });
      assert.equal(res.status, 503);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.code, 'AI_NOT_CONFIGURED');
    });

    it('returns HTTP 400 on short prompt, 200 on valid generation, and 429 on rate limit', async () => {
      urlMock = await listenIfNeeded(serverMock, urlMock);

      const badRes = await fetch(`${urlMock}/api/pages/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '198.51.100.77',
        },
        body: JSON.stringify({ prompt: 'ok' }),
      });
      assert.equal(badRes.status, 400);

      const ok1 = await fetch(`${urlMock}/api/pages/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '198.51.100.77',
        },
        body: JSON.stringify({
          prompt: 'Page service traiteur et devis réceptions',
          shopType: 'boucherie',
        }),
      });
      assert.equal(ok1.status, 200);
      const okBody = (await ok1.json()) as { ok: boolean; page: { blocks: unknown[] } };
      assert.equal(okBody.ok, true);
      assert.equal(okBody.page.blocks.length, 2);

      const ok2 = await fetch(`${urlMock}/api/pages/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '198.51.100.77',
        },
        body: JSON.stringify({ prompt: 'Deuxième page générée dans le quota' }),
      });
      assert.equal(ok2.status, 200);

      const limited = await fetch(`${urlMock}/api/pages/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '198.51.100.77',
        },
        body: JSON.stringify({ prompt: 'Troisième requête dépassant la limite' }),
      });
      assert.equal(limited.status, 429);
      const limitBody = (await limited.json()) as Record<string, unknown>;
      assert.equal(limitBody.code, 'RATE_LIMITED');
      assert.ok(limited.headers.get('retry-after'));
    });
  });
});
