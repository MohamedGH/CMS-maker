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

export type OwnerSection =
  | 'overview'
  | 'products'
  | 'inventory'
  | 'orders'
  | 'analytics'
  | 'modules'
  | 'pages';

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

export interface BlockSettings {
  onlyFeatured?: boolean;
  categoryFilter?: string;
  maxItems?: number;
  showStockBadges?: boolean;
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
  isDemo?: boolean;
  updatedAt?: unknown;
}

export type ShopType =
  | 'boucherie'
  | 'boulangerie'
  | 'deco'
  | 'fleuriste'
  | 'epicerie';

export interface BoutiqueConfig {
  id: string;
  name: string;
  tagline: string;
  city: string;
  ownerUid: string;
  currency: 'EUR';
  shopType?: ShopType;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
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
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StockAvailability = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface PublicProduct {
  id: string;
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
  isDemo?: boolean;
  updatedAt?: unknown;
}

export type StorefrontProduct = Product | PublicProduct;

export interface ShopModule {
  id: string;
  key: ModuleKey;
  ownerUid: string;
  name: string;
  category: ModuleCategory;
  description: string;
  enabled: boolean;
  promoCode?: string;
  promoDiscountPct?: number;
  pickupDelayHours?: number;
  defaultLowStockThreshold?: number;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  category: string;
  quantity: number;
  unitPrice: number;
  unitCost?: number;
}

export interface Order {
  id: string;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockMovement {
  id: string;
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
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  verifiedPurchase?: boolean;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface CartItem {
  product: StorefrontProduct;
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
