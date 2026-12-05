import type {
  BlockSettings,
  BlockType,
  NavMenuItem,
  Page,
  PageBlock,
  Product,
  ProductVariant,
  PublicProduct,
  SiteRole,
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
  pages: Pick<Page, 'id' | 'slug' | 'siteId'>[],
  slug: string,
  excludePageId?: string,
  siteId?: string,
): boolean {
  const normalized = sanitizeSlug(slug);
  return !pages.some((p) => {
    if (p.id === excludePageId) return false;
    if (siteId && (p.siteId || 'main') !== siteId) return false;
    return sanitizeSlug(p.slug) === normalized;
  });
}

export function makeUniqueSlug(
  pages: Pick<Page, 'id' | 'slug' | 'siteId'>[],
  desiredSlug: string,
  excludePageId?: string,
  siteId?: string,
): string {
  const base = sanitizeSlug(desiredSlug, 50);
  if (isSlugUnique(pages, base, excludePageId, siteId)) return base;
  let counter = 2;
  while (counter < 1000) {
    const candidate = `${base}-${counter}`.slice(0, 60);
    if (isSlugUnique(pages, candidate, excludePageId, siteId)) {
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
  | { mode: 'owner'; siteId: string }
  | { mode: 'storefront'; siteId: string; pageSlug: string | null };

export function parseAppRoute(pathname: string, search = ''): AppRoute {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const querySite = params.get('site')?.trim();
  const safeQuerySite =
    querySite && /^[a-zA-Z0-9_-]{1,64}$/.test(querySite) ? querySite : 'main';

  const clean = (pathname || '/').trim().replace(/\/+$/, '') || '/';
  const segments = clean.replace(/^\/+/, '').split('/').filter(Boolean);

  if (segments[0] === 'admin' || segments[0] === 'owner') {
    const siteSegment =
      segments[1] && /^[a-zA-Z0-9_-]{1,64}$/.test(segments[1])
        ? segments[1]
        : safeQuerySite;
    return { mode: 'owner', siteId: siteSegment };
  }

  if (segments[0] === 's' && segments[1] && /^[a-zA-Z0-9_-]{1,64}$/.test(segments[1])) {
    const siteId = segments[1];
    if (segments[2] === 'admin' || segments[2] === 'owner') {
      return { mode: 'owner', siteId };
    }
    return {
      mode: 'storefront',
      siteId,
      pageSlug: segments[2] ? sanitizeSlug(segments[2]) : null,
    };
  }

  if (clean === '/' || clean === '') {
    return { mode: 'storefront', siteId: safeQuerySite, pageSlug: null };
  }

  return {
    mode: 'storefront',
    siteId: safeQuerySite,
    pageSlug: segments[0] ? sanitizeSlug(segments[0]) : null,
  };
}

export function buildPagePath(
  slug?: string | null,
  isHomepage?: boolean,
  siteId = 'main',
): string {
  const prefix = siteId && siteId !== 'main' ? `/s/${siteId}` : '';
  if (isHomepage || !slug) return prefix || '/';
  return `${prefix}/${sanitizeSlug(slug)}`;
}

export function buildAdminPath(siteId = 'main'): string {
  return siteId && siteId !== 'main' ? `/s/${siteId}/admin` : '/admin';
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

export function sanitizeBlockSettings(
  settings?: BlockSettings,
): BlockSettings | undefined {
  if (!settings || typeof settings !== 'object') return undefined;
  const clean: BlockSettings = {};

  if (typeof settings.onlyFeatured === 'boolean') {
    clean.onlyFeatured = settings.onlyFeatured;
  }
  if (typeof settings.categoryFilter === 'string' && settings.categoryFilter.trim()) {
    clean.categoryFilter = settings.categoryFilter.trim().slice(0, 60);
  }
  if (
    typeof settings.maxItems === 'number' &&
    Number.isFinite(settings.maxItems) &&
    settings.maxItems > 0
  ) {
    clean.maxItems = Math.max(1, Math.min(24, Math.round(settings.maxItems)));
  }
  if (typeof settings.showStockBadges === 'boolean') {
    clean.showStockBadges = settings.showStockBadges;
  }

  if (settings.layout && typeof settings.layout === 'object') {
    const l = settings.layout;
    const layoutClean: NonNullable<BlockSettings['layout']> = {};
    if (l.columns === 1 || l.columns === 2 || l.columns === 3) {
      layoutClean.columns = l.columns;
    }
    if (l.colSpan === 12 || l.colSpan === 8 || l.colSpan === 6 || l.colSpan === 4) {
      layoutClean.colSpan = l.colSpan;
    }
    if (
      l.minHeight === 'auto' ||
      l.minHeight === 'compact' ||
      l.minHeight === 'medium' ||
      l.minHeight === 'tall'
    ) {
      layoutClean.minHeight = l.minHeight;
    }
    if (l.padding === 'compact' || l.padding === 'normal' || l.padding === 'spacious') {
      layoutClean.padding = l.padding;
    }
    if (l.align === 'left' || l.align === 'center') {
      layoutClean.align = l.align;
    }
    if (l.tone === 'default' || l.tone === 'surface' || l.tone === 'accent') {
      layoutClean.tone = l.tone;
    }
    if (typeof l.hiddenOnMobile === 'boolean') {
      layoutClean.hiddenOnMobile = l.hiddenOnMobile;
    }
    if (typeof l.hiddenOnDesktop === 'boolean') {
      layoutClean.hiddenOnDesktop = l.hiddenOnDesktop;
    }
    if (typeof l.customId === 'string' && l.customId.trim()) {
      layoutClean.customId = l.customId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    }
    if (typeof l.customClass === 'string' && l.customClass.trim()) {
      layoutClean.customClass = l.customClass.trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 80);
    }
    if (Object.keys(layoutClean).length > 0) {
      clean.layout = layoutClean;
    }
  }

  return Object.keys(clean).length > 0 ? clean : undefined;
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
      next.items = b.items.slice(0, 30).map((it, iIdx) => {
        const cleanItem: Record<string, unknown> = {
          id:
            it?.id && /^[a-zA-Z0-9_-]{1,128}$/.test(it.id)
              ? it.id
              : `it_${Date.now()}_${idx}_${iIdx}`,
        };
        if (typeof it?.title === 'string') cleanItem.title = it.title.slice(0, 160);
        if (typeof it?.subtitle === 'string') cleanItem.subtitle = it.subtitle.slice(0, 240);
        if (typeof it?.description === 'string') cleanItem.description = it.description.slice(0, 1000);
        if (typeof it?.imageUrl === 'string') cleanItem.imageUrl = sanitizeSafeUrl(it.imageUrl, '');
        if (typeof it?.author === 'string') cleanItem.author = it.author.slice(0, 100);
        if (typeof it?.rating === 'number' && Number.isFinite(it.rating)) {
          cleanItem.rating = Math.max(1, Math.min(5, Math.round(it.rating)));
        }
        if (typeof it?.question === 'string') cleanItem.question = it.question.slice(0, 240);
        if (typeof it?.answer === 'string') cleanItem.answer = it.answer.slice(0, 1500);
        return cleanItem as unknown as NonNullable<PageBlock['items']>[number];
      });
    }
    const cleanSettings = sanitizeBlockSettings(b.settings);
    if (cleanSettings) {
      next.settings = cleanSettings;
    }
    return next;
  });
}

export function sanitizeNavMenuItems(items: NavMenuItem[] = []): NavMenuItem[] {
  return items
    .slice(0, 20)
    .map((item, idx): NavMenuItem => {
      const location: NavMenuItem['location'] =
        item.location === 'footer' || item.location === 'both'
          ? item.location
          : 'header';
      return {
        id:
          item.id && /^[a-zA-Z0-9_-]{1,64}$/.test(item.id)
            ? item.id
            : `nav_${idx}_${Date.now().toString(36)}`,
        label: String(item.label || 'Lien').trim().slice(0, 60) || 'Lien',
        url: sanitizeSafeUrl(item.url, '/'),
        location,
        order: Math.max(0, Math.min(100, Math.round(Number(item.order) || idx))),
        visible: item.visible !== false,
      };
    })
    .sort((a, b) => a.order - b.order);
}

export function sanitizeVariants(variants?: ProductVariant[]): ProductVariant[] | undefined {
  if (!Array.isArray(variants) || variants.length === 0) return undefined;
  return variants.slice(0, 20).map((v, idx) => ({
    id:
      v.id && /^[a-zA-Z0-9_-]{1,64}$/.test(v.id)
        ? v.id
        : `var_${idx + 1}`,
    label: String(v.label || `Option ${idx + 1}`).trim().slice(0, 60) || `Option ${idx + 1}`,
    skuSuffix: String(v.skuSuffix || `V${idx + 1}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 16) || `V${idx + 1}`,
    priceDelta: Number.isFinite(Number(v.priceDelta))
      ? Number(Number(v.priceDelta).toFixed(2))
      : 0,
    stock: Math.max(0, Math.round(Number(v.stock) || 0)),
  }));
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
  const variants = sanitizeVariants(product.variants)?.map((v) => ({
    ...v,
    stock: exposeExactStock ? v.stock : v.stock > 0 ? 1 : 0,
  }));

  return {
    id: product.id,
    siteId: product.siteId || 'main',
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
    ...(variants ? { variants } : {}),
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

export function getMaxOrderableQty(
  product: StorefrontProduct,
  variantId?: string,
): number {
  if (variantId && product.variants?.length) {
    const v = product.variants.find((item) => item.id === variantId);
    if (v) {
      if (v.stock <= 0) return 0;
      const pubStock = getPublicProductStock(product);
      if (typeof pubStock === 'number') return Math.max(0, v.stock);
      return 20;
    }
  }
  const availability = getProductAvailability(product);
  if (availability === 'out_of_stock') return 0;
  const publicStock = getPublicProductStock(product);
  if (typeof publicStock === 'number') {
    return Math.max(0, publicStock);
  }
  return 20;
}

export function canRolePerform(
  role: SiteRole,
  action:
    | 'view_overview'
    | 'manage_pages'
    | 'manage_themes'
    | 'manage_media'
    | 'manage_products'
    | 'manage_inventory'
    | 'manage_orders'
    | 'view_analytics'
    | 'manage_modules'
    | 'manage_team'
    | 'manage_store_settings',
): boolean {
  if (role === 'admin' || role === 'owner') return true;
  if (role === 'manager') {
    return [
      'view_overview',
      'manage_products',
      'manage_inventory',
      'manage_orders',
      'view_analytics',
      'manage_media',
    ].includes(action);
  }
  if (role === 'editor') {
    return [
      'view_overview',
      'manage_pages',
      'manage_themes',
      'manage_media',
    ].includes(action);
  }
  return false;
}

function isFirestoreTimestampLike(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj.toMillis === 'function' ||
    (typeof obj.seconds === 'number' && typeof obj.nanoseconds === 'number')
  );
}

export function buildSanitizedPagePayload(params: {
  ownerUid: string;
  siteId: string;
  title: string;
  slug?: string;
  isHomepage: boolean;
  published: boolean;
  order: number;
  blocks: PageBlock[];
  seoTitle?: string;
  seoDescription?: string;
  ogImageUrl?: string;
  noIndex?: boolean;
  isDemo?: boolean;
  createdAt?: unknown;
}): Record<string, unknown> {
  const safeOwnerUid = /^[a-zA-Z0-9_-]{1,128}$/.test(params.ownerUid)
    ? params.ownerUid
    : 'owner';
  const safeSiteId = /^[a-zA-Z0-9_-]{1,128}$/.test(params.siteId)
    ? params.siteId
    : 'main';
  const trimmedTitle = String(params.title || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, 100);
  const finalTitle = trimmedTitle.length >= 2 ? trimmedTitle : 'Nouvelle Page';
  const cleanSlug = sanitizeSlug(params.slug || finalTitle, 60);

  const out: Record<string, unknown> = {
    ownerUid: safeOwnerUid,
    siteId: safeSiteId,
    title: finalTitle,
    slug: cleanSlug,
    isHomepage: Boolean(params.isHomepage),
    published: Boolean(params.published),
    order: Math.max(0, Math.min(1000, Math.round(Number(params.order) || 0))),
    blocks: sanitizePageBlocksForStorage(params.blocks || []),
  };

  if (typeof params.seoTitle === 'string' && params.seoTitle.trim()) {
    out.seoTitle = params.seoTitle.trim().slice(0, 160);
  }
  if (typeof params.seoDescription === 'string' && params.seoDescription.trim()) {
    out.seoDescription = params.seoDescription.trim().slice(0, 320);
  }
  if (typeof params.ogImageUrl === 'string' && params.ogImageUrl.trim()) {
    const cleanOg = sanitizeSafeUrl(params.ogImageUrl, '');
    if (cleanOg) {
      out.ogImageUrl = cleanOg;
    }
  }
  if (typeof params.noIndex === 'boolean') {
    out.noIndex = params.noIndex;
  }
  if (typeof params.isDemo === 'boolean') {
    out.isDemo = params.isDemo;
  }
  if (isFirestoreTimestampLike(params.createdAt)) {
    out.createdAt = params.createdAt;
  }

  return out;
}

