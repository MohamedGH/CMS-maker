import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { terminate } from 'firebase/firestore';
import { db } from '../src/firebase';

import {
  buildAdminPath,
  buildPagePath,
  buildSanitizedPagePayload,
  canRolePerform,
  computeStockAvailability,
  filterStorefrontProducts,
  isSafeUrl,
  isSlugUnique,
  isValidPageBlock,
  makeUniqueSlug,
  parseAppRoute,
  resolveStorefrontPage,
  sanitizeSafeUrl,
  sanitizeSlug,
  sortPagesByOrder,
  toPublicProduct,
} from '../src/utils/cms';
import { createContactRouter } from '../src/lib/contactService';
import {
  buildDefaultPagesForPreset,
  buildNonDestructiveMigrationPlan,
  planNonDestructivePresetProducts,
  SHOP_TYPE_PRESETS,
} from '../src/data/seedData';
import type { Page, Product } from '../src/types';

function makePage(overrides: Partial<Page> & Pick<Page, 'id' | 'slug' | 'title'>): Page {
  return {
    ownerUid: 'owner-1',
    siteId: 'main',
    isHomepage: false,
    published: true,
    order: 0,
    blocks: [],
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> & Pick<Product, 'id' | 'name' | 'sku'>): Product {
  return {
    ownerUid: 'owner-1',
    category: 'Bœuf maturé',
    description: 'Description détaillée',
    price: 30,
    costPrice: 12,
    stock: 10,
    lowStockThreshold: 3,
    imageUrl: '/src/assets/images/product_cote_boeuf_1795944255819.jpg',
    active: true,
    featured: false,
    salesCount: 5,
    ...overrides,
  };
}

describe('1. Firestore Security Rules Hardening', () => {
  const rulesText = fs.readFileSync(
    path.resolve(process.cwd(), 'firestore.rules'),
    'utf-8',
  );

  it('restricts private /products collection strictly to owner or verified email admin', () => {
    const productsSectionMatch = rulesText.match(
      /match \/products\/\{productId\}[\s\S]*?match \/public_products\/\{productId\}/,
    );
    assert.ok(productsSectionMatch, 'Expected /products and /public_products rule blocks');
    const productsBlock = productsSectionMatch[0];
    assert.match(productsBlock, /allow get:\s*if[\s\S]*isVerified\(\)[\s\S]*existing\(\)\.ownerUid == request\.auth\.uid/);
    assert.match(productsBlock, /allow list:\s*if[\s\S]*isVerified\(\)[\s\S]*existing\(\)\.ownerUid == request\.auth\.uid/);
    assert.doesNotMatch(productsBlock, /allow get:\s*if\s*isValidId\(productId\)\s*;/);
    assert.doesNotMatch(productsBlock, /allow list:\s*if\s*true\s*;/);
  });

  it('isolates /public_products without costPrice, lowStockThreshold, or salesCount', () => {
    const publicMatch = rulesText.match(
      /function isValidPublicProduct\(data\)[\s\S]*?\n    \}/,
    );
    assert.ok(publicMatch, 'Expected isValidPublicProduct validator');
    const validator = publicMatch[0];
    assert.doesNotMatch(validator, /costPrice/);
    assert.doesNotMatch(validator, /lowStockThreshold/);
    assert.doesNotMatch(validator, /salesCount/);
    assert.match(validator, /availability/);
    assert.match(validator, /publicStock/);
  });

  it('blocks public read/list of draft pages and enforces siteId RBAC ownership + URL validation', () => {
    const pagesMatch = rulesText.match(/match \/pages\/\{pageId\}[\s\S]*?\n    \}/);
    assert.ok(pagesMatch, 'Expected /pages rule block');
    const pagesBlock = pagesMatch[0];
    assert.match(pagesBlock, /existing\(\)\.published == true/);
    assert.match(pagesBlock, /isSiteMemberRole\(incoming\(\)\.siteId, \['owner', 'editor'\]\)/);
    assert.match(pagesBlock, /isLegacyOrSitePageOwner\(\)/);
    assert.match(rulesText, /isSiteMemberRole\(existing\(\)\.siteId, \['owner', 'editor'\]\)/);
    assert.match(rulesText, /function isSafeUrl\(u\)/);
    assert.match(rulesText, /javascript\|data\|vbscript\|file\|blob/);
  });
});

describe('2. Draft Isolation & Storefront Routing Engine', () => {
  const draftPage = makePage({
    id: 'p_draft',
    slug: 'promo-privee',
    title: 'Promo Privée',
    published: false,
    order: 0,
  });
  const secondPage = makePage({
    id: 'p_catalog',
    slug: 'catalogue',
    title: 'Catalogue',
    published: true,
    order: 2,
  });
  const homePage = makePage({
    id: 'p_home',
    slug: 'accueil',
    title: 'Accueil',
    isHomepage: true,
    published: true,
    order: 1,
  });

  it('never falls back to an unpublished page when requested directly', () => {
    const res = resolveStorefrontPage([draftPage, secondPage, homePage], 'promo-privee');
    assert.equal(res.page, null);
    assert.equal(res.isNotFound, true);
    assert.equal(res.requestedUnpublished, true);
  });

  it('never exposes an unpublished page even when no published pages exist', () => {
    const res = resolveStorefrontPage([draftPage], null);
    assert.equal(res.page, null);
    assert.equal(res.isNotFound, true);
    assert.equal(res.publishedPages.length, 0);
  });

  it('sorts published pages by order ascending and selects valid published homepage', () => {
    const res = resolveStorefrontPage([secondPage, homePage, draftPage], null);
    assert.equal(res.page?.id, 'p_home');
    assert.deepEqual(
      res.publishedPages.map((p) => p.id),
      ['p_home', 'p_catalog'],
    );
  });

  it('parses and builds real multi-store History API URLs cleanly', () => {
    assert.deepEqual(parseAppRoute('/'), { mode: 'storefront', siteId: 'main', pageSlug: null });
    assert.deepEqual(parseAppRoute('/catalogue'), { mode: 'storefront', siteId: 'main', pageSlug: 'catalogue' });
    assert.deepEqual(parseAppRoute('/Catalogue/'), { mode: 'storefront', siteId: 'main', pageSlug: 'catalogue' });
    assert.deepEqual(parseAppRoute('/admin'), { mode: 'owner', siteId: 'main' });
    assert.deepEqual(parseAppRoute('/owner'), { mode: 'owner', siteId: 'main' });

    assert.deepEqual(parseAppRoute('/s/ma-boucherie'), { mode: 'storefront', siteId: 'ma-boucherie', pageSlug: null });
    assert.deepEqual(parseAppRoute('/s/ma-boucherie/catalogue'), { mode: 'storefront', siteId: 'ma-boucherie', pageSlug: 'catalogue' });
    assert.deepEqual(parseAppRoute('/s/ma-boucherie/admin'), { mode: 'owner', siteId: 'ma-boucherie' });
    assert.deepEqual(parseAppRoute('/', '?site=boulangerie_lyon'), { mode: 'storefront', siteId: 'boulangerie_lyon', pageSlug: null });

    assert.equal(buildPagePath('home', true), '/');
    assert.equal(buildPagePath('contact-atelier', false), '/contact-atelier');
    assert.equal(buildPagePath('home', true, 'ma-boucherie'), '/s/ma-boucherie');
    assert.equal(buildPagePath('contact', false, 'ma-boucherie'), '/s/ma-boucherie/contact');
    assert.equal(buildAdminPath('main'), '/admin');
    assert.equal(buildAdminPath('ma-boucherie'), '/s/ma-boucherie/admin');
  });
});

describe('3. Slug Uniqueness, Safe URLs & Block Validation', () => {
  const existing = [
    makePage({ id: '1', slug: 'catalogue', title: 'Catalogue' }),
    makePage({ id: '2', slug: 'catalogue-copie', title: 'Catalogue (copie)' }),
  ];

  it('enforces unique slugs and generates non-colliding copy slugs', () => {
    assert.equal(isSlugUnique(existing, 'catalogue'), false);
    assert.equal(isSlugUnique(existing, 'catalogue', '1'), true);
    assert.equal(isSlugUnique(existing, 'à-propos'), true);
    assert.equal(sanitizeSlug('À Propos & Atelier !'), 'a-propos-atelier');
    assert.equal(makeUniqueSlug(existing, 'catalogue-copie'), 'catalogue-copie-2');
  });

  it('blocks dangerous URL schemes and preserves safe relative/https URLs', () => {
    assert.equal(isSafeUrl('javascript:alert(1)'), false);
    assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeUrl('vbscript:msgbox(1)'), false);
    assert.equal(isSafeUrl('//evil.example.com'), false);
    assert.equal(isSafeUrl('/catalogue'), true);
    assert.equal(isSafeUrl('#collection'), true);
    assert.equal(isSafeUrl('https://exemple.fr/atelier'), true);
    assert.equal(sanitizeSafeUrl('javascript:alert(1)', '/'), '/');
  });

  it('validates block structure and nested item image URLs', () => {
    assert.equal(
      isValidPageBlock({
        id: 'blk_1',
        type: 'hero',
        title: 'Bienvenue',
        buttonUrl: '/catalogue',
        imageUrl: '/src/assets/images/hero.jpg',
      }),
      true,
    );
    assert.equal(
      isValidPageBlock({
        id: 'blk_bad',
        type: 'hero',
        buttonUrl: 'javascript:alert(1)',
      }),
      false,
    );
    assert.equal(
      isValidPageBlock({
        id: 'blk_bad_item',
        type: 'imagegallery',
        items: [{ id: 'i1', imageUrl: 'data:image/svg+xml,<svg/>' }],
      }),
      false,
    );
  });

  it('builds canonical page payloads without null/undefined fields and enforces min title length', () => {
    const clean = buildSanitizedPagePayload({
      ownerUid: 'owner_1',
      siteId: 'main',
      title: 'A',
      slug: 'a-page',
      isHomepage: true,
      published: false,
      order: 2,
      blocks: [
        {
          id: 'blk_1',
          type: 'imagegallery',
          items: [{ id: 'i1', title: 'Photo', imageUrl: undefined }],
        },
      ],
      seoTitle: '   ',
      ogImageUrl: 'javascript:alert(1)',
      createdAt: 'not-a-timestamp',
    });
    assert.equal(clean.title, 'Nouvelle Page');
    assert.equal('seoTitle' in clean, false);
    assert.equal('ogImageUrl' in clean, false);
    assert.equal('createdAt' in clean, false);
    const items = (clean.blocks as Array<{ items?: Array<Record<string, unknown>> }>)[0].items!;
    assert.equal('imageUrl' in items[0], false);

    const validTs = { seconds: 1700000000, nanoseconds: 0 };
    const preserved = buildSanitizedPagePayload({
      ownerUid: 'owner_1',
      siteId: 'main',
      title: 'Notre Atelier',
      isHomepage: false,
      published: true,
      order: 1,
      blocks: [],
      createdAt: validTs,
    });
    assert.deepEqual(preserved.createdAt, validTs);
  });
});

describe('4. Product Projection & Featured Filtering', () => {
  const products: Product[] = [
    makeProduct({ id: 'p1', name: 'Côte maturée', sku: 'S1', featured: true, active: true, category: 'Bœuf' }),
    makeProduct({ id: 'p2', name: 'Entrecôte', sku: 'S2', featured: false, active: true, category: 'Bœuf' }),
    makeProduct({ id: 'p3', name: 'Volaille inactive', sku: 'S3', featured: true, active: false, category: 'Volaille' }),
    makeProduct({ id: 'p4', name: 'Magret vedette', sku: 'S4', featured: true, active: true, category: 'Volaille' }),
  ];

  it('filters featuredproducts strictly by active && featured and respects block settings', () => {
    const featured = filterStorefrontProducts(products, 'featuredproducts');
    assert.deepEqual(featured.map((p) => p.id), ['p1', 'p4']);

    const filteredGrid = filterStorefrontProducts(products, 'productgrid', {
      onlyFeatured: false,
      categoryFilter: 'Bœuf',
      maxItems: 1,
    });
    assert.deepEqual(filteredGrid.map((p) => p.id), ['p1']);
  });

  it('builds PublicProduct without private commercial fields and masks variant stock when hidden', () => {
    const productWithVariants = makeProduct({
      id: 'p_var',
      name: 'Côte choisie',
      sku: 'COTE1',
      variants: [
        { id: 'v1', label: '1 kg', skuSuffix: '1KG', priceDelta: 0, stock: 7 },
        { id: 'v2', label: '1.5 kg', skuSuffix: '15KG', priceDelta: 14, stock: 0 },
      ],
    });
    const pub = toPublicProduct(productWithVariants, false) as unknown as Record<string, unknown>;
    assert.equal('costPrice' in pub, false);
    assert.equal('lowStockThreshold' in pub, false);
    assert.equal('salesCount' in pub, false);
    assert.equal(pub.publicStock, null);
    const pubVariants = pub.variants as Array<{ id: string; stock: number }>;
    assert.equal(pubVariants[0].stock, 1);
    assert.equal(pubVariants[1].stock, 0);

    assert.equal(computeStockAvailability(0, 4), 'out_of_stock');
    assert.equal(computeStockAvailability(4, 4), 'low_stock');
    assert.equal(computeStockAvailability(9, 4), 'in_stock');
  });

  it('enforces RBAC role permissions accurately', () => {
    assert.equal(canRolePerform('owner', 'manage_team'), true);
    assert.equal(canRolePerform('admin', 'manage_store_settings'), true);
    assert.equal(canRolePerform('manager', 'manage_orders'), true);
    assert.equal(canRolePerform('manager', 'manage_pages'), false);
    assert.equal(canRolePerform('manager', 'manage_team'), false);
    assert.equal(canRolePerform('editor', 'manage_pages'), true);
    assert.equal(canRolePerform('editor', 'manage_themes'), true);
    assert.equal(canRolePerform('editor', 'manage_orders'), false);
    assert.equal(canRolePerform('editor', 'manage_products'), false);
  });
});

describe('5. Existing Content Protection & Seed Hygiene', () => {
  it('never includes auto-published fake testimonials or openinghours blocks in default presets', () => {
    for (const preset of Object.values(SHOP_TYPE_PRESETS)) {
      const pages = buildDefaultPagesForPreset('owner-1', preset, preset.id);
      const blockTypes = pages.flatMap((p) => p.blocks.map((b) => b.type));
      assert.equal(blockTypes.includes('testimonials'), false, `Unexpected testimonials block in ${preset.id}`);
      assert.equal(blockTypes.includes('openinghours'), false, `Unexpected openinghours block in ${preset.id}`);
    }
  });

  it('plans non-destructive preset product imports and preserves real custom data during migration', () => {
    const realProduct = makeProduct({
      id: 'real_custom_1',
      name: 'Spécialité Maison',
      sku: SHOP_TYPE_PRESETS.boulangerie.products[0].sku, // same SKU collision check
      isDemo: false,
    });
    const missingForBoulangerie = planNonDestructivePresetProducts(
      SHOP_TYPE_PRESETS.boulangerie,
      [realProduct],
    );
    assert.equal(
      missingForBoulangerie.some((p) => p.sku === realProduct.sku),
      false,
      'Preset import must never overwrite or duplicate an existing SKU',
    );

    const migration = buildNonDestructiveMigrationPlan({
      products: [realProduct],
      publicProductIds: new Set(),
      pages: [
        makePage({ id: 'custom_1', slug: 'atelier', title: 'Atelier', siteId: '', isHomepage: false, published: true }),
      ],
    });
    assert.equal(migration.productsToSyncPublic.length, 1);
    assert.equal(migration.pagesToBackfillSiteId.length, 1);
    assert.equal(migration.homepageToPromoteId, 'custom_1');
    assert.equal(migration.needsDefaultHomepage, false);
  });
});

describe('6. Real Backend Contact Endpoint (/api/contact)', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-contact-test-'));
  const storagePath = path.join(tempDir, 'messages.json');

  let clockNow = 1_700_000_000_000;
  const app = express();
  app.use(
    '/api/contact',
    createContactRouter({
      storagePath,
      rateLimitMax: 2,
      rateLimitWindowMs: 60_000,
      minElapsedMs: 1500,
      now: () => clockNow,
    }),
  );

  const server = http.createServer(app);
  let baseUrl = '';

  async function postContact(payload: Record<string, unknown>, ip = '203.0.113.10') {
    if (!baseUrl) {
      await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', () => resolve());
      });
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
    }
    const res = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': ip,
      },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, headers: res.headers, body: json };
  }

  after(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
    await terminate(db).catch(() => undefined);
  });

  it('rejects honeypot spam with HTTP 400', async () => {
    const res = await postContact({
      name: 'Bot',
      email: 'bot@example.com',
      message: 'Message valide suffisamment long.',
      website: 'https://spam.example.com',
      formStartedAt: clockNow - 5000,
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'SPAM_HONEYPOT');
  });

  it('rejects ultra-fast submissions and excessive link spam', async () => {
    const fastRes = await postContact({
      name: 'Jean',
      email: 'jean@example.com',
      message: 'Bonjour je souhaite un renseignement.',
      formStartedAt: clockNow - 300,
    });
    assert.equal(fastRes.status, 400);
    assert.equal(fastRes.body.code, 'TOO_FAST');

    const linkRes = await postContact({
      name: 'Jean',
      email: 'jean@example.com',
      message: 'Voir https://a.com https://b.com https://c.com merci',
      formStartedAt: clockNow - 5000,
    });
    assert.equal(linkRes.status, 400);
    assert.equal(linkRes.body.code, 'LINK_SPAM');
  });

  it('persists valid messages atomically and enforces per-IP rate limiting (429)', async () => {
    const first = await postContact(
      {
        name: 'Marie Dupont',
        email: 'marie@exemple.fr',
        message: 'Bonjour, est-il possible de réserver une pièce pour samedi ?',
        siteId: 'main',
        boutiqueName: 'Boucherie Valmont',
        pageSlug: 'contact',
        formStartedAt: clockNow - 4000,
      },
      '198.51.100.42',
    );
    assert.equal(first.status, 201);
    assert.equal(first.body.ok, true);

    const saved = JSON.parse(fs.readFileSync(storagePath, 'utf-8')) as Array<{
      name: string;
      email: string;
    }>;
    assert.equal(saved.length, 1);
    assert.equal(saved[0].name, 'Marie Dupont');
    assert.equal(saved[0].email, 'marie@exemple.fr');

    const second = await postContact(
      {
        name: 'Marie Dupont',
        email: 'marie@exemple.fr',
        message: 'Deuxième message légitime dans le quota autorisé.',
        formStartedAt: clockNow - 4000,
      },
      '198.51.100.42',
    );
    assert.equal(second.status, 201);

    const third = await postContact(
      {
        name: 'Marie Dupont',
        email: 'marie@exemple.fr',
        message: 'Troisième message qui dépasse la limite par fenêtre.',
        formStartedAt: clockNow - 4000,
      },
      '198.51.100.42',
    );
    assert.equal(third.status, 429);
    assert.equal(third.body.code, 'RATE_LIMITED');
    assert.ok(third.headers.get('retry-after'));
  });
});
