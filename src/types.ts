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
  settings?: Record<string, any>;
}

export interface Page {
  id: string;
  ownerUid: string;
  title: string;
  slug: string;
  isHomepage: boolean;
  published: boolean;
  order: number;
  blocks: PageBlock[];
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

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
  unitCost: number;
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
  createdAt?: unknown;
}

export interface ProductReview {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
