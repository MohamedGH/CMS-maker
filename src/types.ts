export type ModuleKey =
  | 'online_ordering'
  | 'stock_badges'
  | 'promotions'
  | 'click_collect'
  | 'reviews'
  | 'detailed_analytics'
  | 'low_stock_alerts';

export type ModuleCategory = 'vitrine' | 'ventes' | 'analytics' | 'logistique';

export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'cancelled';

export type DeliveryMode = 'delivery' | 'click_collect';

export type SalesChannel = 'online' | 'click_collect' | 'in_store';

export type SiteRole = 'admin' | 'owner' | 'manager' | 'editor';

export type OwnerSection =
  | 'overview'
  | 'products'
  | 'inventory'
  | 'orders'
  | 'analytics'
  | 'modules'
  | 'pages'
  | 'themes'
  | 'media'
  | 'team';

export type BlockType =
  | 'hero'
  | 'richtext'
  | 'image'
  | 'imagegallery'
  | 'productgrid'
  | 'categorygrid'
  | 'featuredproducts'
  | 'testimonials'
  | 'faq'
  | 'contactform'
  | 'openinghours'
  | 'map'
  | 'cta'
  | 'blogfeed'
  | 'video';

export interface BlockItem {
  id: string;
  title?: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
  author?: string;
  rating?: number;
  question?: string;
  answer?: string;
}

export interface BlockLayout {
  columns?: 1 | 2 | 3;
  colSpan?: 12 | 8 | 6 | 4;
  minHeight?: 'auto' | 'compact' | 'medium' | 'tall';
  padding?: 'compact' | 'normal' | 'spacious';
  align?: 'left' | 'center';
  tone?: 'default' | 'surface' | 'accent';
  hiddenOnMobile?: boolean;
  hiddenOnDesktop?: boolean;
  customId?: string;
  customClass?: string;
}

export interface BlockSettings {
  onlyFeatured?: boolean;
  categoryFilter?: string;
  maxItems?: number;
  showStockBadges?: boolean;
  layout?: BlockLayout;
}

export interface PageBlock {
  id: string;
  type: BlockType;
  title?: string;
  subtitle?: string;
  content?: string;
  imageUrl?: string;
  secondaryImageUrl?: string;
  buttonText?: string;
  buttonUrl?: string;
  items?: BlockItem[];
  settings?: BlockSettings;
}

export interface ReusableBlockTemplate {
  id: string;
  siteId: string;
  ownerUid: string;
  name: string;
  category: string;
  block: PageBlock;
  updatedAt?: unknown;
}

export interface SeoMeta {
  seoTitle?: string;
  seoDescription?: string;
  ogImageUrl?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
}

export interface Page {
  id: string;
  ownerUid: string;
  siteId?: string;
  title: string;
  slug: string;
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
  updatedAt?: unknown;
}

export type ShopType =
  | 'boucherie'
  | 'boulangerie'
  | 'deco'
  | 'fleuriste'
  | 'epicerie';

export interface NavMenuItem {
  id: string;
  label: string;
  url: string;
  location: 'header' | 'footer' | 'both';
  order: number;
  visible: boolean;
}

export interface ThemeTokens {
  canvasBg: string;
  surfaceBg: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  accentText: string;
  border: string;
  displayFont: string;
  bodyFont: string;
  containerWidth: 'narrow' | 'standard' | 'wide';
  sectionSpacing: 'compact' | 'comfortable' | 'airy';
  cardRadius: 'sharp' | 'rounded' | 'soft';
  headerStyle: 'classic' | 'centered' | 'minimal';
}

export interface ThemePreset {
  id: string;
  siteId?: string;
  ownerUid?: string;
  name: string;
  description: string;
  isBuiltIn?: boolean;
  tokens: ThemeTokens;
  updatedAt?: unknown;
}

export interface BoutiqueConfig {
  id: string;
  name: string;
  tagline: string;
  city: string;
  ownerUid: string;
  currency: 'EUR';
  shopType?: ShopType;
  themeId?: string;
  themeTokens?: ThemeTokens;
  headerMenu?: NavMenuItem[];
  footerMenu?: NavMenuItem[];
  seoTitle?: string;
  seoDescription?: string;
  ogImageUrl?: string;
  stripePublishableKey?: string;
  updatedAt?: unknown;
}

export interface BoutiqueMember {
  id: string;
  siteId: string;
  uid?: string;
  email: string;
  role: Exclude<SiteRole, 'admin'>;
  displayName?: string;
  invitedByUid: string;
  updatedAt?: unknown;
}

export interface ProductVariant {
  id: string;
  label: string;
  skuSuffix: string;
  priceDelta: number;
  stock: number;
}

export interface Product {
  id: string;
  siteId?: string;
  ownerUid: string;
  name: string;
  sku: string;
  category: string;
  description: string;
  price: number;
  costPrice: number;
  stock: number;
  lowStockThreshold: number;
  imageUrl: string;
  active: boolean;
  featured: boolean;
  salesCount: number;
  variants?: ProductVariant[];
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StockAvailability = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface PublicProduct {
  id: string;
  siteId?: string;
  ownerUid: string;
  name: string;
  sku: string;
  category: string;
  description: string;
  price: number;
  availability: StockAvailability;
  publicStock: number | null;
  imageUrl: string;
  active: boolean;
  featured: boolean;
  variants?: ProductVariant[];
  isDemo?: boolean;
  updatedAt?: unknown;
}

export type StorefrontProduct = Product | PublicProduct;

export interface CouponRule {
  id: string;
  code: string;
  discountPct: number;
  minSubtotal?: number;
  active: boolean;
}

export interface ShopModule {
  id: string;
  siteId?: string;
  key: ModuleKey;
  ownerUid: string;
  name: string;
  category: ModuleCategory;
  description: string;
  enabled: boolean;
  promoCode?: string;
  promoDiscountPct?: number;
  coupons?: CouponRule[];
  pickupDelayHours?: number;
  defaultLowStockThreshold?: number;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  category: string;
  variantId?: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  unitCost?: number;
}

export interface Order {
  id: string;
  siteId?: string;
  orderNumber: string;
  storeOwnerUid: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryMode: DeliveryMode;
  shippingAddress: string;
  promoCodeApplied: string;
  discountAmount: number;
  subtotal: number;
  total: number;
  itemCount: number;
  itemsSummary: string;
  items: OrderItem[];
  status: OrderStatus;
  paymentProvider?: 'manual' | 'stripe';
  paymentStatus?: 'unpaid' | 'pending_checkout' | 'paid';
  stripeSessionId?: string;
  quoteSignature?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockMovement {
  id: string;
  siteId?: string;
  ownerUid: string;
  productId: string;
  productName: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface SaleRecord {
  id: string;
  siteId?: string;
  ownerUid: string;
  orderId: string;
  productId: string;
  productName: string;
  category: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  revenue: number;
  margin: number;
  channel: SalesChannel;
  dateKey: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface ProductReview {
  id: string;
  siteId?: string;
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  verifiedPurchase?: boolean;
  isDemo?: boolean;
  createdAt?: unknown;
}

export type MediaType = 'image' | 'video' | 'document';

export interface MediaAsset {
  id: string;
  siteId: string;
  ownerUid: string;
  title: string;
  altText: string;
  type: MediaType;
  mimeType: string;
  url: string;
  storagePath?: string;
  folder: string;
  tags: string[];
  width?: number;
  height?: number;
  sizeBytes?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  product: StorefrontProduct;
  variantId?: string;
  variantLabel?: string;
  unitPrice?: number;
  quantity: number;
}

export interface ContactMessagePayload {
  name: string;
  email: string;
  message: string;
  siteId?: string;
  boutiqueName?: string;
  pageSlug?: string;
  website?: string;
  formStartedAt?: number;
}

export interface ContactSubmissionResponse {
  ok: boolean;
  id?: string;
  message?: string;
  error?: string;
  code?: string;
}

export interface OrderQuoteItemInput {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface OrderQuoteResult {
  ok: boolean;
  siteId: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  total: number;
  promoCodeApplied: string;
  currency: 'EUR';
  signature?: string;
  error?: string;
}

export interface CheckoutSessionResult {
  ok: boolean;
  configured: boolean;
  mode: 'stripe' | 'manual';
  sessionId?: string;
  checkoutUrl?: string;
  quote?: OrderQuoteResult;
  error?: string;
}
