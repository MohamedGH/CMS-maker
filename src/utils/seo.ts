import type { BoutiqueConfig, Page, StorefrontProduct } from '../types';
import { buildPagePath, sanitizeSafeUrl } from './cms';

export interface ResolvedSeoMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  ogImageUrl: string;
  noIndex: boolean;
}

export function resolvePageSeoMeta(params: {
  boutique: BoutiqueConfig;
  page: Page | null;
  origin?: string;
}): ResolvedSeoMeta {
  const { boutique, page, origin = '' } = params;
  const pageTitle = page?.seoTitle?.trim() || page?.title?.trim();
  const baseTitle = boutique.seoTitle?.trim() || boutique.name;
  const title =
    pageTitle && !page?.isHomepage
      ? `${pageTitle} — ${boutique.name}`.slice(0, 70)
      : `${baseTitle} — ${boutique.city}`.slice(0, 70);

  const description = (
    page?.seoDescription?.trim() ||
    boutique.seoDescription?.trim() ||
    boutique.tagline ||
    `${boutique.name} à ${boutique.city}`
  ).slice(0, 165);

  const path = page
    ? buildPagePath(page.slug, page.isHomepage, boutique.id)
    : buildPagePath(null, true, boutique.id);
  const canonicalUrl = `${origin.replace(/\/+$/, '')}${path}`;
  const ogImageUrl = sanitizeSafeUrl(
    page?.ogImageUrl || boutique.ogImageUrl || '',
    '',
  );

  return {
    title,
    description,
    canonicalUrl,
    ogImageUrl,
    noIndex: Boolean(page?.noIndex),
  };
}

export function buildSchemaOrgGraph(params: {
  boutique: BoutiqueConfig;
  page: Page | null;
  products: StorefrontProduct[];
  origin?: string;
}): Record<string, unknown> {
  const { boutique, page, products, origin = '' } = params;
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Store',
      name: boutique.name,
      description: boutique.tagline,
      address: {
        '@type': 'PostalAddress',
        addressLocality: boutique.city,
        addressCountry: 'FR',
      },
      url: `${origin}${buildPagePath(null, true, boutique.id)}`,
      priceRange: '€€',
    },
  ];

  const faqBlocks = (page?.blocks || []).filter(
    (b) => b.type === 'faq' && Array.isArray(b.items) && b.items.length > 0,
  );
  if (faqBlocks.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: faqBlocks.flatMap((b) =>
        (b.items || [])
          .filter((it) => it.question && it.answer)
          .map((it) => ({
            '@type': 'Question',
            name: it.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: it.answer,
            },
          })),
      ),
    });
  }

  const activeItems = products.filter((p) => p.active).slice(0, 8);
  for (const prod of activeItems) {
    graph.push({
      '@type': 'Product',
      name: prod.name,
      sku: prod.sku,
      category: prod.category,
      description: prod.description,
      offers: {
        '@type': 'Offer',
        priceCurrency: 'EUR',
        price: prod.price.toFixed(2),
        availability:
          'availability' in prod && prod.availability === 'out_of_stock'
            ? 'https://schema.org/OutOfStock'
            : 'https://schema.org/InStock',
      },
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applyDocumentSeo(params: {
  boutique: BoutiqueConfig;
  page: Page | null;
  products: StorefrontProduct[];
}): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const origin = window.location.origin;
  const meta = resolvePageSeoMeta({ ...params, origin });

  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.noIndex ? 'noindex, nofollow' : 'index, follow');
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', meta.canonicalUrl);
  upsertMeta('property', 'og:site_name', params.boutique.name);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  if (meta.ogImageUrl) {
    const absImage = meta.ogImageUrl.startsWith('/')
      ? `${origin}${meta.ogImageUrl}`
      : meta.ogImageUrl;
    upsertMeta('property', 'og:image', absImage);
  }

  let canonicalLink = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.setAttribute('href', meta.canonicalUrl);

  const schemaScriptId = 'cms-schema-jsonld';
  let script = document.getElementById(schemaScriptId) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = schemaScriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(
    buildSchemaOrgGraph({ ...params, origin }),
  );
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildXmlSitemap(
  baseUrl: string,
  pages: Array<{ slug: string; isHomepage?: boolean; siteId?: string; noIndex?: boolean }>,
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const urls = pages
    .filter((p) => !p.noIndex)
    .map((p) => {
      const path = buildPagePath(p.slug, p.isHomepage, p.siteId || 'main');
      return `  <url>\n    <loc>${escapeXml(`${cleanBase}${path}`)}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>${p.isHomepage ? '1.0' : '0.8'}</priority>\n  </url>`;
    });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...(urls.length > 0
      ? urls
      : [
          `  <url>\n    <loc>${escapeXml(`${cleanBase}/`)}</loc>\n    <priority>1.0</priority>\n  </url>`,
        ]),
    '</urlset>',
  ].join('\n');
}
