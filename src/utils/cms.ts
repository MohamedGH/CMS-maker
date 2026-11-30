import type {
  BlockSettings,
  BlockType,
  Page,
  PageBlock,
  Product,
  PublicProduct,
  StockAvailability,
  StorefrontProduct,
} from '../types';

export const ALLOWED_BLOCK_TYPES: readonly BlockType[] = [
  'hero',
  'richtext',
  'image',
  'imagegallery',
  'productgrid',
  'categorygrid',
  'featuredproducts',
  'testimonials',
  'faq',
  'contactform',
  'openinghours',
  'map',
  'cta',
  'blogfeed',
  'video',
] as const;

export function sanitizeSlug(value: string, maxLength = 60): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength);
  return cleaned || 'page';
}

export function isSlugUnique(
  pages: Pick<Page, 'id' | 'slug'>[],
  slug: string,
  excludePageId?: string,
): boolean {
  const normalized = sanitizeSlug(slug);
  return !pages.some(
    (p) => p.id !== excludePageId && sanitizeSlug(p.slug) === normalized,
  );
}

export function makeUniqueSlug(
  pages: Pick<Page, 'id' | 'slug'>[],
  desiredSlug: string,
  excludePageId?: string,
): string {
  const base = sanitizeSlug(desiredSlug, 50);
  if (isSlugUnique(pages, base, excludePageId)) return base;
  let counter = 2;
  while (counter < 1000) {
    const candidate = `${base}-${counter}`.slice(0, 60);
    if (isSlugUnique(pages, candidate, excludePageId)) {
      return candidate;
    }
    counter += 1;
  }
  return `${base}-${Date.now().toString(36)}`.slice(0, 60);
}

export function sortPagesByOrder(pages: Page[]): Page[] {
  return [...pages].sort((a, b) => {
    const orderDiff = (Number(a.order) || 0) - (Number(b.order) || 0);
    if (orderDiff !== 0) return orderDiff;
    if (a.isHomepage !== b.isHomepage) return a.isHomepage ? -1 : 1;
    return a.title.localeCompare(b.title, 'fr');
  });
}

export interface PageResolutionResult {
  page: Page | null;
  publishedPages: Page[];
  isNotFound: boolean;
  requestedUnpublished: boolean;
}

export function resolveStorefrontPage(
  pages: Page[],
  requestedSlug?: string | null,
): PageResolutionResult {
  const publishedPages = sortPagesByOrder(pages.filter((p) => p.published === true));
  const rawSlug = (requestedSlug || '').trim().replace(/^\/+|\/+$/g, '');

  if (!rawSlug) {
    const homepage =
      publishedPages.find((p) => p.isHomepage) || publishedPages[0] || null;
    return {
      page: homepage,
      publishedPages,
      isNotFound: publishedPages.length === 0,
      requestedUnpublished: false,
    };
  }

  const normalizedSlug = sanitizeSlug(rawSlug);
  const matchedPublished = publishedPages.find(
    (p) => sanitizeSlug(p.slug) === normalizedSlug,
  );

  if (matchedPublished) {
    return {
      page: matchedPublished,
      publishedPages,
      isNotFound: false,
      requestedUnpublished: false,
    };
  }

  const requestedUnpublished = pages.some(
    (p) => p.published !== true && sanitizeSlug(p.slug) === normalizedSlug,
  );

  return {
    page: null,
    publishedPages,
    isNotFound: true,
    requestedUnpublished,
  };
}

export type AppRoute =
  | { mode: 'owner' }
  | { mode: 'storefront'; pageSlug: string | null };

export function parseAppRoute(pathname: string): AppRoute {
  const clean = (pathname || '/').trim().replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean === '/owner' || clean.startsWith('/admin/')) {
    return { mode: 'owner' };
  }
  if (clean === '/' || clean === '') {
    return { mode: 'storefront', pageSlug: null };
  }
  const firstSegment = clean.replace(/^\/+/, '').split('/')[0];
  return {
    mode: 'storefront',
    pageSlug: firstSegment ? sanitizeSlug(firstSegment) : null,
  };
}

export function buildPagePath(slug?: string | null, isHomepage?: boolean): string {
  if (isHomepage || !slug) return '/';
  return `/${sanitizeSlug(slug)}`;
}

export function isSafeUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const cleaned = url.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned || cleaned.length > 500) return false;
  const lower = cleaned.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('blob:')
  ) {
    return false;
  }
  if (cleaned.startsWith('#')) return true;
  if (cleaned === '/' || (cleaned.startsWith('/') && !cleaned.startsWith('//'))) {
    return true;
  }
  if (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('tel:')
  ) {
    return true;
  }
  return false;
}

export function sanitizeSafeUrl(
  url?: string | null,
  fallback = '#collection',
): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return isSafeUrl(trimmed) ? trimmed : fallback;
}

export function isValidPageBlock(block: PageBlock): boolean {
  if (!block || typeof block !== 'object') return false;
  if (!block.id || !/^[a-zA-Z0-9_-]{1,128}$/.test(block.id)) return false;
  if (!ALLOWED_BLOCK_TYPES.includes(block.type)) return false;
  if (block.buttonUrl && !isSafeUrl(block.buttonUrl)) return false;
  if (block.imageUrl && !isSafeUrl(block.imageUrl)) return false;
  if (block.secondaryImageUrl && !isSafeUrl(block.secondaryImageUrl)) return false;
  if (block.items) {
    if (!Array.isArray(block.items) || block.items.length > 30) return false;
    for (const item of block.items) {
      if (!item || typeof item !== 'object' || !item.id) return false;
      if (item.imageUrl && !isSafeUrl(item.imageUrl)) return false;
    }
  }
  return true;
}

export function filterStorefrontProducts<
  T extends { active: boolean; featured: boolean; category: string },
>(
  products: T[],
  blockType: 'productgrid' | 'featuredproducts',
  settings?: BlockSettings,
): T[] {
  const requireFeatured =
    blockType === 'featuredproducts' || settings?.onlyFeatured === true;
  const catFilter = settings?.categoryFilter?.trim();
  const limit =
    typeof settings?.maxItems === 'number' && settings.maxItems > 0
      ? settings.maxItems
      : blockType === 'featuredproducts'
        ? 4
        : undefined;

  const filtered = products.filter((p) => {
    if (!p.active) return false;
    if (requireFeatured && !p.featured) return false;
    if (catFilter && catFilter !== 'Tous' && p.category !== catFilter) return false;
    return true;
  });

  return limit !== undefined ? filtered.slice(0, limit) : filtered;
}

export function sanitizePageBlocksForStorage(
  blocks: PageBlock[] = [],
): PageBlock[] {
  return blocks.slice(0, 30).map((b, idx) => {
    const safeId =
      b.id && /^[a-zA-Z0-9_-]{1,128}$/.test(b.id)
        ? b.id
        : `blk_${Date.now()}_${idx}`;
    const safeType = ALLOWED_BLOCK_TYPES.includes(b.type) ? b.type : 'richtext';
    const next: PageBlock = {
      id: safeId,
      type: safeType,
    };
    if (typeof b.title === 'string') next.title = b.title.slice(0, 160);
    if (typeof b.subtitle === 'string') next.subtitle = b.subtitle.slice(0, 240);
    if (typeof b.content === 'string') next.content = b.content.slice(0, 5000);
    if (typeof b.imageUrl === 'string') {
      next.imageUrl = sanitizeSafeUrl(b.imageUrl, '');
    }
    if (typeof b.secondaryImageUrl === 'string') {
      next.secondaryImageUrl = sanitizeSafeUrl(b.secondaryImageUrl, '');
    }
    if (typeof b.buttonText === 'string') {
      next.buttonText = b.buttonText.slice(0, 80);
    }
    if (typeof b.buttonUrl === 'string') {
      next.buttonUrl = sanitizeSafeUrl(b.buttonUrl, '#collection');
    }
    if (Array.isArray(b.items)) {
      next.items = b.items.slice(0, 30).map((it, iIdx) => ({
        ...it,
        id:
          it?.id && /^[a-zA-Z0-9_-]{1,128}$/.test(it.id)
            ? it.id
            : `it_${Date.now()}_${idx}_${iIdx}`,
        ...(typeof it?.imageUrl === 'string'
          ? { imageUrl: sanitizeSafeUrl(it.imageUrl, '') }
          : {}),
      }));
    }
    if (b.settings && typeof b.settings === 'object') {
      next.settings = b.settings;
    }
    return next;
  });
}

export function computeStockAvailability(
  stock: number,
  lowStockThreshold: number,
): StockAvailability {
  const safeStock = Math.max(0, Math.round(Number(stock) || 0));
  const safeThreshold = Math.max(0, Math.round(Number(lowStockThreshold) || 0));
  if (safeStock <= 0) return 'out_of_stock';
  if (safeStock <= safeThreshold) return 'low_stock';
  return 'in_stock';
}

function clampString(val: unknown, fallback: string, minLen: number, maxLen: number): string {
  const trimmed = typeof val === 'string' ? val.trim() : '';
  const safe = trimmed.length >= minLen ? trimmed : fallback;
  return safe.slice(0, maxLen);
}

function sanitizeSkuForRule(val: unknown): string {
  const raw = typeof val === 'string' ? val.trim() : '';
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 40);
  return cleaned.length >= 2 ? cleaned : 'SKU-01';
}

export function toPublicProduct(
  product: Product,
  exposeExactStock: boolean,
): PublicProduct {
  const safeStock = Math.max(0, Math.round(Number(product.stock) || 0));
  const safeThreshold = Math.max(0, Math.round(Number(product.lowStockThreshold) || 0));
  const safePrice = Number.isFinite(Number(product.price))
    ? Math.max(0, Math.min(1_000_000, Number(product.price)))
    : 0;
  const safeOwner =
    product.ownerUid && /^[a-zA-Z0-9_-]{1,128}$/.test(product.ownerUid)
      ? product.ownerUid
      : 'owner';

  return {
    id: product.id,
    ownerUid: safeOwner,
    name: clampString(product.name, 'Article', 2, 120),
    sku: sanitizeSkuForRule(product.sku),
    category: clampString(product.category, 'Boutique', 2, 60),
    description: clampString(product.description, 'Article de la boutique', 2, 1000),
    price: safePrice,
    availability: computeStockAvailability(safeStock, safeThreshold),
    publicStock: exposeExactStock ? safeStock : null,
    imageUrl: sanitizeSafeUrl(product.imageUrl, ''),
    active: Boolean(product.active),
    featured: Boolean(product.featured),
    ...(product.isDemo !== undefined ? { isDemo: Boolean(product.isDemo) } : {}),
  };
}

export function getProductAvailability(
  product: StorefrontProduct,
): StockAvailability {
  if ('availability' in product) {
    return product.availability;
  }
  return computeStockAvailability(product.stock, product.lowStockThreshold);
}

export function isProductOrderable(product: StorefrontProduct): boolean {
  return getProductAvailability(product) !== 'out_of_stock';
}

export function getPublicProductStock(
  product: StorefrontProduct,
): number | null {
  if ('publicStock' in product) {
    return product.publicStock;
  }
  return product.stock;
}

export function getMaxOrderableQty(product: StorefrontProduct): number {
  const availability = getProductAvailability(product);
  if (availability === 'out_of_stock') return 0;
  const publicStock = getPublicProductStock(product);
  if (typeof publicStock === 'number') {
    return Math.max(0, publicStock);
  }
  return 20;
}
