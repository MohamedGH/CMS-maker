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

export function computeStockAvailability(
  stock: number,
  lowStockThreshold: number,
): StockAvailability {
  if (stock <= 0) return 'out_of_stock';
  if (stock <= lowStockThreshold) return 'low_stock';
  return 'in_stock';
}

export function toPublicProduct(
  product: Product,
  exposeExactStock: boolean,
): PublicProduct {
  return {
    id: product.id,
    ownerUid: product.ownerUid,
    name: product.name,
    sku: product.sku,
    category: product.category,
    description: product.description,
    price: product.price,
    availability: computeStockAvailability(
      product.stock,
      product.lowStockThreshold,
    ),
    publicStock: exposeExactStock ? product.stock : null,
    imageUrl: product.imageUrl,
    active: product.active,
    featured: product.featured,
    ...(product.isDemo !== undefined ? { isDemo: product.isDemo } : {}),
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
