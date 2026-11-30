import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  BUILT_IN_THEMES,
  DEFAULT_THEME_TOKENS,
  parseImportedThemeJson,
  sanitizeThemeTokens,
  themeToCssVars,
} from '../src/utils/themes';
import {
  buildSchemaOrgGraph,
  buildXmlSitemap,
  resolvePageSeoMeta,
} from '../src/utils/seo';
import type { BoutiqueConfig, Page, StorefrontProduct } from '../src/types';

const sampleBoutique: BoutiqueConfig = {
  id: 'ma-boucherie',
  name: 'Maison Valmont',
  tagline: 'Boucherie artisanale & maturation longue',
  city: 'Lyon',
  ownerUid: 'owner_1',
  currency: 'EUR',
  shopType: 'boucherie',
  seoTitle: 'Maison Valmont Lyon',
  seoDescription: 'Viandes françaises sélectionnées et préparées sur commande.',
};

const samplePage: Page = {
  id: 'p_faq',
  siteId: 'ma-boucherie',
  ownerUid: 'owner_1',
  title: 'Questions fréquentes',
  slug: 'faq',
  isHomepage: false,
  published: true,
  order: 2,
  seoTitle: 'FAQ Commandes & Maturation',
  blocks: [
    {
      id: 'blk_faq',
      type: 'faq',
      title: 'Questions fréquentes',
      items: [
        {
          id: 'q1',
          question: 'Combien de jours dure la maturation ?',
          answer: 'Entre 28 et 45 jours en cave ventilée.',
        },
      ],
    },
  ],
};

const sampleProducts: StorefrontProduct[] = [
  {
    id: 'prod_1',
    siteId: 'ma-boucherie',
    ownerUid: 'owner_1',
    name: 'Entrecôte Charolaise',
    sku: 'ENT-01',
    category: 'Bœuf',
    description: 'Tendre et persillée',
    price: 29.5,
    availability: 'in_stock',
    publicStock: null,
    imageUrl: '/src/assets/images/product_cote_boeuf_1795944255819.jpg',
    active: true,
    featured: true,
  },
];

describe('1. Theme System Sanitization & JSON Import', () => {
  it('sanitizes invalid colors/fonts cleanly back to defaults', () => {
    const tokens = sanitizeThemeTokens({
      canvasBg: 'javascript:alert(1)',
      accent: '#1b4332',
      displayFont: 'Comic Sans MS' as unknown as string,
      containerWidth: 'wide',
    });
    assert.equal(tokens.canvasBg, DEFAULT_THEME_TOKENS.canvasBg);
    assert.equal(tokens.accent, '#1B4332');
    assert.equal(tokens.displayFont, DEFAULT_THEME_TOKENS.displayFont);
    assert.equal(tokens.containerWidth, 'wide');

    const vars = themeToCssVars(BUILT_IN_THEMES[1].tokens) as Record<string, string>;
    assert.equal(vars['--cms-container'], '1440px');
    assert.equal(vars['--cms-radius'], '0.25rem');
  });

  it('parses imported theme JSON and rejects malformed payloads', () => {
    const imported = parseImportedThemeJson(
      JSON.stringify({
        name: 'Mon Thème Automne',
        description: 'Cuivre et papier ivoire',
        tokens: {
          accent: '#9a3412',
          displayFont: 'Fraunces',
          sectionSpacing: 'airy',
        },
      }),
    );
    assert.equal(imported.name, 'Mon Thème Automne');
    assert.equal(imported.tokens.accent, '#9A3412');
    assert.equal(imported.tokens.displayFont, 'Fraunces');
    assert.equal(imported.tokens.sectionSpacing, 'airy');

    assert.throws(() => parseImportedThemeJson('{invalid json'));
  });
});

describe('2. Multi-Boutique SEO, Schema.org & Sitemap Generation', () => {
  it('resolves canonical URLs for secondary boutiques and builds Schema.org graph', () => {
    const meta = resolvePageSeoMeta({
      boutique: sampleBoutique,
      page: samplePage,
      origin: 'https://boutiques.example.fr/',
    });
    assert.equal(meta.title, 'FAQ Commandes & Maturation — Maison Valmont');
    assert.equal(meta.canonicalUrl, 'https://boutiques.example.fr/s/ma-boucherie/faq');
    assert.equal(meta.noIndex, false);

    const graph = buildSchemaOrgGraph({
      boutique: sampleBoutique,
      page: samplePage,
      products: sampleProducts,
      origin: 'https://boutiques.example.fr',
    });
    const nodes = graph['@graph'] as Array<Record<string, unknown>>;
    assert.ok(nodes.some((n) => n['@type'] === 'Store'));
    assert.ok(nodes.some((n) => n['@type'] === 'FAQPage'));
    assert.ok(nodes.some((n) => n['@type'] === 'Product'));
  });

  it('excludes noIndex pages from XML sitemap and formats multi-site paths', () => {
    const xml = buildXmlSitemap('https://boutiques.example.fr', [
      { slug: 'accueil', isHomepage: true, siteId: 'main', noIndex: false },
      { slug: 'catalogue', isHomepage: false, siteId: 'ma-boucherie', noIndex: false },
      { slug: 'page-cachee', isHomepage: false, siteId: 'ma-boucherie', noIndex: true },
    ]);
    assert.match(xml, /<loc>https:\/\/boutiques\.example\.fr\/<\/loc>/);
    assert.match(xml, /<loc>https:\/\/boutiques\.example\.fr\/s\/ma-boucherie\/catalogue<\/loc>/);
    assert.doesNotMatch(xml, /page-cachee/);
  });
});
