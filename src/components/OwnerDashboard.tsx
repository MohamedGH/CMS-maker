import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Boxes,
  Building2,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LogIn,
  LogOut,
  Minus,
  Package,
  Palette,
  Plus,
  Puzzle,
  ShoppingCart,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  BoutiqueConfig,
  BoutiqueMember,
  CouponRule,
  MediaAsset,
  ModuleKey,
  NavMenuItem,
  Order,
  OrderStatus,
  OwnerSection,
  Page,
  PageBlock,
  Product,
  ProductReview,
  ProductVariant,
  ReusableBlockTemplate,
  SaleRecord,
  ShopModule,
  ShopType,
  SiteRole,
  StockMovement,
  ThemePreset,
  ThemeTokens,
} from '../types';
import {
  formatCurrency,
  PresetSwitchResult,
  sanitizeId,
  sanitizeText,
  SHOP_TYPE_LIST,
  SHOP_TYPE_PRESETS,
} from '../data/seedData';
import { canRolePerform, sanitizeVariants } from '../utils/cms';
import { ProductImage } from './ProductImage';
import { AnalyticsView } from './AnalyticsView';
import { VisualPageEditor } from './VisualPageEditor';
import { ThemeCustomizer } from './ThemeCustomizer';
import { MediaLibrary, MediaPickerModal } from './MediaLibrary';
import { TeamManager } from './TeamManager';

interface OwnerDashboardProps {
  user: User | null;
  authReady: boolean;
  isPersistedStore: boolean;
  activeSiteId: string;
  currentUserRole: SiteRole | null;
  accessibleBoutiques: BoutiqueConfig[];
  members: BoutiqueMember[];
  activeShopType: ShopType;
  boutique: BoutiqueConfig;
  products: Product[];
  pages: Page[];
  customThemes: ThemePreset[];
  mediaAssets: MediaAsset[];
  reusableBlocks: ReusableBlockTemplate[];
  modules: Record<ModuleKey, ShopModule>;
  moduleList: ShopModule[];
  orders: Order[];
  stockMovements: StockMovement[];
  salesRecords: SaleRecord[];
  reviews: ProductReview[];
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchSite: (siteId: string) => void;
  onCreateStore: (payload: {
    siteId: string;
    name: string;
    tagline: string;
    city: string;
    shopType: ShopType;
    includeDemoCatalog: boolean;
  }) => Promise<void>;
  onInitializeStore: (shopType: ShopType) => Promise<void>;
  onApplyShopTypePreset: (
    shopType: ShopType,
    options?: { importDemoCatalog?: boolean },
  ) => Promise<PresetSwitchResult>;
  onRemoveDemoData: () => Promise<{
    removedProducts: number;
    removedSales: number;
    removedMovements: number;
  }>;
  onRunMigration: () => Promise<{
    syncedPublicProducts: number;
    updatedPages: number;
    createdHomepage: boolean;
  }>;
  onReturnToStorefront: () => void;
  onOpenPageInStorefront: (path: string) => void;
  onUpdateBoutique: (data: {
    name: string;
    tagline: string;
    city: string;
    seoTitle?: string;
    seoDescription?: string;
    ogImageUrl?: string;
  }) => Promise<void>;
  onApplyTheme: (themeId: string, tokens: ThemeTokens) => Promise<void>;
  onSaveCustomTheme: (payload: {
    name: string;
    description: string;
    tokens: ThemeTokens;
  }) => Promise<void>;
  onDeleteCustomTheme: (themeId: string) => Promise<void>;
  onSaveMenus: (
    headerMenu: NavMenuItem[],
    footerMenu: NavMenuItem[],
  ) => Promise<void>;
  onSaveReusableBlock: (payload: {
    name: string;
    category: string;
    block: PageBlock;
  }) => Promise<void>;
  onDeleteReusableBlock: (templateId: string) => Promise<void>;
  onInviteMember: (payload: {
    email: string;
    role: Exclude<SiteRole, 'admin'>;
    displayName: string;
  }) => Promise<void>;
  onUpdateMemberRole: (
    memberId: string,
    role: Exclude<SiteRole, 'admin'>,
  ) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onSaveProduct: (
    product: Omit<Product, 'id' | 'ownerUid' | 'salesCount' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onSavePage: (page: Omit<Page, 'id' | 'ownerUid' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onSetHomepage: (pageId: string) => Promise<void>;
  onDuplicatePage: (page: Page) => Promise<string>;
  onDeletePage: (pageId: string) => Promise<void>;
  onAdjustStock: (payload: {
    product: Product;
    delta: number;
    reason: string;
    recordCounterSale?: boolean;
  }) => Promise<void>;
  onUpdateOrderStatus: (order: Order, nextStatus: OrderStatus) => Promise<void>;
  onToggleModule: (mod: ShopModule, enabled: boolean) => Promise<void>;
  onUpdateModuleConfig: (
    mod: ShopModule,
    patch: Partial<
      Pick<
        ShopModule,
        | 'promoCode'
        | 'promoDiscountPct'
        | 'coupons'
        | 'pickupDelayHours'
        | 'defaultLowStockThreshold'
      >
    >,
  ) => Promise<void>;
}

const SECTION_LABELS: Record<OwnerSection, string> = {
  overview: "Vue d'ensemble",
  pages: 'Éditeur visuel CMS',
  themes: 'Thèmes & Design',
  media: 'Médiathèque',
  products: 'Catalogue & Variantes',
  inventory: 'Gestion des Stocks',
  orders: 'Commandes en ligne',
  analytics: 'Analytics Ventes',
  modules: 'Modules & Boutique',
  team: 'Multi-boutiques & Équipe',
};

const ROLE_BADGES: Record<SiteRole, string> = {
  admin: 'Super Admin',
  owner: 'Propriétaire',
  manager: 'Responsable E-commerce',
  editor: 'Éditeur CMS',
};

const ORDER_STATUS_META: Record<OrderStatus, { label: string; colorClass: string }> = {
  pending: { label: 'En attente', colorClass: 'text-[#D97706]' },
  confirmed: { label: 'Confirmée', colorClass: 'text-[#1B4332]' },
  shipped: { label: 'Expédiée', colorClass: 'text-[#16A34A]' },
  cancelled: { label: 'Annulée', colorClass: 'text-[#DC2626]' },
};

export function OwnerDashboard({
  user,
  authReady,
  isPersistedStore,
  activeSiteId,
  currentUserRole,
  accessibleBoutiques,
  members,
  activeShopType,
  boutique,
  products,
  pages,
  customThemes,
  mediaAssets,
  reusableBlocks,
  modules,
  moduleList,
  orders,
  stockMovements,
  salesRecords,
  reviews,
  onSignInGoogle,
  onSignOut,
  onSwitchSite,
  onCreateStore,
  onInitializeStore,
  onApplyShopTypePreset,
  onRemoveDemoData,
  onRunMigration,
  onReturnToStorefront,
  onOpenPageInStorefront,
  onUpdateBoutique,
  onApplyTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  onSaveMenus,
  onSaveReusableBlock,
  onDeleteReusableBlock,
  onInviteMember,
  onUpdateMemberRole,
  onRemoveMember,
  onSaveProduct,
  onDeleteProduct,
  onSavePage,
  onSetHomepage,
  onDuplicatePage,
  onDeletePage,
  onAdjustStock,
  onUpdateOrderStatus,
  onToggleModule,
  onUpdateModuleConfig,
}: OwnerDashboardProps) {
  const [section, setSection] = useState<OwnerSection>('overview');
  const [initShopType, setInitShopType] = useState<ShopType>(activeShopType);
  const [productSearch, setProductSearch] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'low' | 'out'>('all');
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);

  // Add / Edit Product Modal State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [formName, setFormName] = useState('');
  const [formSku, setFormSku] = useState('');
  const [formCategory, setFormCategory] = useState('Céramique');
  const [formDescription, setFormDescription] = useState('');
  const [formPrice, setFormPrice] = useState('85');
  const [formCostPrice, setFormCostPrice] = useState('32');
  const [formStock, setFormStock] = useState('10');
  const [formThreshold, setFormThreshold] = useState('5');
  const [formImageUrl, setFormImageUrl] = useState(
    SHOP_TYPE_PRESETS[activeShopType].studioImages[0].url,
  );
  const [formActive, setFormActive] = useState(true);
  const [formFeatured, setFormFeatured] = useState(false);
  const [formVariants, setFormVariants] = useState<ProductVariant[]>([]);
  const [isProductMediaPickerOpen, setIsProductMediaPickerOpen] = useState(false);

  // Stock Adjustment Modal State
  const [stockTarget, setStockTarget] = useState<Product | null>(null);
  const [stockDelta, setStockDelta] = useState('5');
  const [stockReason, setStockReason] = useState('Réapprovisionnement fournisseur');
  const [recordCounterSale, setRecordCounterSale] = useState(false);

  // Boutique Identity & Global SEO Form State
  const [storeNameInput, setStoreNameInput] = useState(boutique.name);
  const [storeTaglineInput, setStoreTaglineInput] = useState(boutique.tagline);
  const [storeCityInput, setStoreCityInput] = useState(boutique.city);
  const [seoTitleInput, setSeoTitleInput] = useState(boutique.seoTitle || '');
  const [seoDescInput, setSeoDescInput] = useState(boutique.seoDescription || '');
  const [ogImageInput, setOgImageInput] = useState(boutique.ogImageUrl || '');

  // Module inline config state
  const [promoCodeDraft, setPromoCodeDraft] = useState(
    modules.promotions?.promoCode || SHOP_TYPE_PRESETS[activeShopType].promoCode,
  );
  const [promoPctDraft, setPromoPctDraft] = useState(
    String(
      modules.promotions?.promoDiscountPct ??
        SHOP_TYPE_PRESETS[activeShopType].promoDiscountPct,
    ),
  );
  const [couponsDraft, setCouponsDraft] = useState<CouponRule[]>(
    modules.promotions?.coupons || [],
  );
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponPct, setNewCouponPct] = useState('10');
  const [newCouponMin, setNewCouponMin] = useState('0');
  const [pickupHoursDraft, setPickupHoursDraft] = useState(
    String(
      modules.click_collect?.pickupDelayHours ??
        SHOP_TYPE_PRESETS[activeShopType].pickupDelayHours,
    ),
  );

  // Data Protection & Migration State
  const [importDemoOnSwitch, setImportDemoOnSwitch] = useState(false);
  const [confirmPurgeDemo, setConfirmPurgeDemo] = useState(false);

  useEffect(() => {
    setStoreNameInput(boutique.name);
    setStoreTaglineInput(boutique.tagline);
    setStoreCityInput(boutique.city);
    setSeoTitleInput(boutique.seoTitle || '');
    setSeoDescInput(boutique.seoDescription || '');
    setOgImageInput(boutique.ogImageUrl || '');
  }, [
    boutique.name,
    boutique.tagline,
    boutique.city,
    boutique.seoTitle,
    boutique.seoDescription,
    boutique.ogImageUrl,
  ]);

  useEffect(() => {
    setPromoCodeDraft(
      modules.promotions?.promoCode || SHOP_TYPE_PRESETS[activeShopType].promoCode,
    );
    setPromoPctDraft(
      String(
        modules.promotions?.promoDiscountPct ??
          SHOP_TYPE_PRESETS[activeShopType].promoDiscountPct,
      ),
    );
    setCouponsDraft(modules.promotions?.coupons || []);
    setPickupHoursDraft(
      String(
        modules.click_collect?.pickupDelayHours ??
          SHOP_TYPE_PRESETS[activeShopType].pickupDelayHours,
      ),
    );
  }, [
    activeShopType,
    modules.promotions?.promoCode,
    modules.promotions?.promoDiscountPct,
    modules.promotions?.coupons,
    modules.click_collect?.pickupDelayHours,
  ]);

  const openNewProductModal = () => {
    const preset = SHOP_TYPE_PRESETS[activeShopType];
    const firstProd = preset.products[0];
    setEditingProduct(null);
    setFormName('');
    setFormSku(`${firstProd.sku.split('-')[0]}-${Math.floor(100 + Math.random() * 899)}`);
    setFormCategory(firstProd.category);
    setFormDescription('');
    setFormPrice(String(firstProd.price));
    setFormCostPrice(String(firstProd.costPrice));
    setFormStock('12');
    setFormThreshold(String(modules.low_stock_alerts?.defaultLowStockThreshold ?? 5));
    setFormImageUrl(preset.studioImages[0].url);
    setFormActive(true);
    setFormFeatured(false);
    setFormVariants([]);
    setIsProductModalOpen(true);
  };

  const openEditProductModal = (prod: Product) => {
    setEditingProduct(prod);
    setFormName(prod.name);
    setFormSku(prod.sku);
    setFormCategory(prod.category);
    setFormDescription(prod.description);
    setFormPrice(String(prod.price));
    setFormCostPrice(String(prod.costPrice));
    setFormStock(String(prod.stock));
    setFormThreshold(String(prod.lowStockThreshold));
    setFormImageUrl(prod.imageUrl);
    setFormActive(prod.active);
    setFormFeatured(prod.featured);
    setFormVariants(prod.variants ? prod.variants.map((v) => ({ ...v })) : []);
    setIsProductModalOpen(true);
  };

  const handleProductFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionErrorMsg(null);
    setActionBusy('save-product');
    try {
      const cleanVariants = sanitizeVariants(formVariants);
      await onSaveProduct(
        {
          siteId: activeSiteId,
          name: sanitizeText(formName, 120),
          sku: sanitizeId(formSku, 40).toUpperCase(),
          category: sanitizeText(formCategory, 60) || 'Général',
          description: sanitizeText(formDescription, 1000) || 'Article artisanal.',
          price: Math.max(0, Number(formPrice) || 0),
          costPrice: Math.max(0, Number(formCostPrice) || 0),
          stock: Math.max(0, Math.round(Number(formStock) || 0)),
          lowStockThreshold: Math.max(0, Math.round(Number(formThreshold) || 0)),
          imageUrl: sanitizeText(formImageUrl, 500),
          active: formActive,
          featured: formFeatured,
          ...(cleanVariants ? { variants: cleanVariants } : {}),
        },
        editingProduct?.id,
      );
      setIsProductModalOpen(false);
      setFeedbackMsg(
        editingProduct
          ? `Article « ${formName} » mis à jour.`
          : `Article « ${formName} » ajouté à la vitrine.`,
      );
    } catch (err) {
      setActionErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la sauvegarde produit.',
      );
    } finally {
      setActionBusy(null);
    }
  };

  const handleStockModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockTarget) return;
    const parsedDelta = Math.round(Number(stockDelta) || 0);
    if (parsedDelta === 0) return;
    setActionBusy('adjust-stock');
    try {
      await onAdjustStock({
        product: stockTarget,
        delta: parsedDelta,
        reason: sanitizeText(stockReason, 120) || 'Ajustement manuel',
        recordCounterSale: parsedDelta < 0 && recordCounterSale,
      });
      setStockTarget(null);
      setFeedbackMsg(`Stock mis à jour pour « ${stockTarget.name} ».`);
    } finally {
      setActionBusy(null);
    }
  };

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold),
    [products],
  );
  const outOfStockProducts = useMemo(
    () => products.filter((p) => p.stock <= 0),
    [products],
  );
  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders],
  );
  const totalRevenue = useMemo(
    () => salesRecords.reduce((sum, r) => sum + r.revenue, 0),
    [salesRecords],
  );
  const totalMargin = useMemo(
    () => salesRecords.reduce((sum, r) => sum + r.margin, 0),
    [salesRecords],
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [products, productSearch]);

  const filteredInventory = useMemo(() => {
    return products.filter((p) => {
      if (inventoryFilter === 'low') return p.stock > 0 && p.stock <= p.lowStockThreshold;
      if (inventoryFilter === 'out') return p.stock <= 0;
      return true;
    });
  }, [products, inventoryFilter]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  // Auth Gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 max-w-sm w-full text-center space-y-3">
          <p className="text-sm font-medium text-[#18181B]">
            Vérification de la session propriétaire...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-10 max-w-md w-full space-y-6">
          <div className="space-y-2">
            <p className="text-xs text-[#71717A]">Espace Propriétaire</p>
            <h1 className="font-serif text-3xl font-semibold text-[#18181B]">
              {boutique.name}
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              Connectez-vous avec votre compte Google pour ajouter des articles,
              piloter vos stocks, consulter vos analytics et activer les modules de
              votre vitrine.
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Connexion Propriétaire avec Google
            </button>
            <button
              type="button"
              onClick={onReturnToStorefront}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-[#52525B] border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Retourner à la boutique vitrine
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Initialization Gate if boutique hasn't been created in Firestore yet
  if (!isPersistedStore) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-10 max-w-2xl w-full space-y-6">
          <div className="space-y-2">
            <p className="text-xs text-[#71717A]">
              Connecté en tant que {user.email}
            </p>
            <h1 className="font-serif text-3xl font-semibold text-[#18181B]">
              Choisissez votre type de boutique
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              Sélectionnez le métier de départ pour déployer son catalogue d’articles,
              ses niveaux de stock, ses modules et ses analytics en base Firestore.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SHOP_TYPE_LIST.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setInitShopType(preset.id)}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  initShopType === preset.id
                    ? 'border-[#1B4332] bg-[#1B4332]/5'
                    : 'border-[#E6E4DE] hover:bg-[#FAF9F6]'
                }`}
              >
                <p className="text-sm font-semibold text-[#18181B]">{preset.label}</p>
                <p className="text-xs text-[#52525B] mt-1">{preset.sectorSummary}</p>
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={actionBusy === 'init'}
              onClick={async () => {
                setActionBusy('init');
                try {
                  await onInitializeStore(initShopType);
                } finally {
                  setActionBusy(null);
                }
              }}
              className="flex-1 px-4 py-3 text-sm font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {actionBusy === 'init'
                ? 'Initialisation en cours...'
                : `Initialiser (${SHOP_TYPE_PRESETS[initShopType].shortLabel})`}
            </button>
            <button
              type="button"
              onClick={onReturnToStorefront}
              className="px-4 py-3 text-xs font-medium text-[#52525B] border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] cursor-pointer"
            >
              Voir la vitrine
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Access Gate if user is signed in but has no RBAC permission on this persisted store
  if (isPersistedStore && !currentUserRole) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 max-w-md w-full space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-mono text-[#DC2626]">Accès restreint</p>
            <h1 className="font-serif text-2xl font-semibold text-[#18181B]">
              {boutique.name}
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              Le compte <span className="font-mono text-xs">{user.email}</span> n’est pas autorisé à administrer cette boutique ({activeSiteId}). Demandez au propriétaire de vous inviter depuis l’onglet Équipe.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {accessibleBoutiques.length > 0 && (
              <button
                type="button"
                onClick={() => onSwitchSite(accessibleBoutiques[0].id)}
                className="w-full px-4 py-2.5 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] cursor-pointer"
              >
                Ouvrir ma boutique ({accessibleBoutiques[0].name})
              </button>
            )}
            <button
              type="button"
              onClick={onReturnToStorefront}
              className="w-full px-4 py-2.5 text-xs font-medium border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] cursor-pointer"
            >
              Retourner à la vitrine publique
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="w-full px-4 py-2 text-xs text-[#71717A] hover:text-[#18181B] cursor-pointer"
            >
              Changer de compte Google
            </button>
          </div>
        </div>
      </div>
    );
  }

  const effectiveRole: SiteRole = currentUserRole || 'owner';

  const allNavItems: {
    id: OwnerSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    counter?: number;
    perm: Parameters<typeof canRolePerform>[1];
  }[] = [
    { id: 'overview', label: "Vue d'ensemble", icon: LayoutDashboard, perm: 'view_overview' },
    { id: 'pages', label: 'Éditeur visuel CMS', icon: FileText, counter: pages.length, perm: 'manage_pages' },
    { id: 'themes', label: 'Thèmes & Design', icon: Palette, perm: 'manage_themes' },
    { id: 'media', label: 'Médiathèque', icon: ImageIcon, counter: mediaAssets.length, perm: 'manage_media' },
    { id: 'products', label: 'Articles', icon: Package, counter: products.length, perm: 'manage_products' },
    {
      id: 'inventory',
      label: 'Stocks',
      icon: Boxes,
      counter: lowStockProducts.length + outOfStockProducts.length,
      perm: 'manage_inventory',
    },
    {
      id: 'orders',
      label: 'Commandes',
      icon: ShoppingCart,
      counter: pendingOrdersCount,
      perm: 'manage_orders',
    },
    { id: 'analytics', label: 'Analytics Ventes', icon: BarChart3, perm: 'view_analytics' },
    { id: 'modules', label: 'Modules & SEO', icon: Puzzle, perm: 'manage_modules' },
    { id: 'team', label: 'Multi-boutiques & Équipe', icon: Users, perm: 'manage_team' },
  ];

  const navItems = allNavItems.filter((it) => canRolePerform(effectiveRole, it.perm));
  const activeSectionAllowed = navItems.some((it) => it.id === section);
  const currentSection: OwnerSection = activeSectionAllowed
    ? section
    : navItems[0]?.id || 'overview';

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#18181B] flex flex-col lg:flex-row overflow-x-clip min-w-0">
      {/* Sidebar Navigation (260px on desktop) */}
      <aside className="w-full lg:w-[260px] min-w-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E6E4DE] flex flex-col justify-between shrink-0">
        <div className="min-w-0">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E4DE] space-y-2">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="font-serif text-lg font-semibold text-[#18181B] truncate min-w-0">
                {boutique.name}
              </span>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E6E4DE] text-[#52525B] shrink-0">
                {ROLE_BADGES[effectiveRole]}
              </span>
            </div>
            {accessibleBoutiques.length > 0 && (
              <div className="flex items-center gap-1.5 min-w-0">
                <Building2 className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                <select
                  aria-label="Sélectionner une boutique"
                  value={activeSiteId}
                  onChange={(e) => onSwitchSite(e.target.value)}
                  className="w-full min-w-0 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-md px-2 py-1 text-[#18181B]"
                >
                  {!accessibleBoutiques.some((b) => b.id === activeSiteId) && (
                    <option value={activeSiteId}>{boutique.name} ({activeSiteId})</option>
                  )}
                  {accessibleBoutiques.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.id})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <nav className="p-2.5 sm:p-3 flex lg:flex-col gap-1 overflow-x-auto max-w-full min-w-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = currentSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center justify-between gap-3 px-3 py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1B4332] text-white'
                      : 'text-[#52525B] hover:bg-[#FAF9F6] hover:text-[#18181B]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 sm:gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.counter !== undefined && item.counter > 0 && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        active ? 'text-white/85' : 'text-[#71717A]'
                      }`}
                    >
                      {item.counter}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E6E4DE] space-y-2 hidden lg:block">
          <button
            type="button"
            onClick={onReturnToStorefront}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#18181B] bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg hover:bg-[#F1F0EC] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voir la vitrine publique
          </button>
          <div className="pt-2 flex items-center justify-between gap-2 text-xs text-[#71717A]">
            <span className="truncate">{user.email}</span>
            <button
              type="button"
              onClick={() => void onSignOut()}
              aria-label="Se déconnecter"
              className="p-1.5 text-[#52525B] hover:text-[#DC2626] rounded cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Header */}
        <header className="min-h-16 bg-white border-b border-[#E6E4DE] px-4 sm:px-6 py-2 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-[#71717A] hidden sm:inline shrink-0">Espace Propriétaire</span>
            <span className="text-[#71717A] hidden sm:inline shrink-0">/</span>
            <h1 className="font-semibold text-[#18181B] truncate">
              {SECTION_LABELS[currentSection]}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onReturnToStorefront}
              className="lg:hidden px-2.5 sm:px-3 py-1.5 text-xs font-medium border border-[#E6E4DE] rounded-lg whitespace-nowrap"
            >
              Vitrine
            </button>
            {canRolePerform(effectiveRole, 'manage_products') && (
              <button
                type="button"
                onClick={openNewProductModal}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Nouvel article</span>
                <span className="sm:hidden">Article</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6 min-w-0 overflow-x-hidden">
          {feedbackMsg && (
            <div className="bg-white border border-[#E6E4DE] rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#18181B] min-w-0">
              <span className="inline-flex items-center gap-2 min-w-0 break-words">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span className="min-w-0 break-words">{feedbackMsg}</span>
              </span>
              <button
                type="button"
                onClick={() => setFeedbackMsg(null)}
                className="text-[#71717A] hover:text-[#18181B] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {actionErrorMsg && (
            <div className="bg-[#DC2626]/5 border border-[#DC2626]/30 rounded-lg px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#DC2626] min-w-0">
              <span className="inline-flex items-center gap-2 min-w-0 break-words">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="min-w-0 break-words">{actionErrorMsg}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionErrorMsg(null)}
                className="text-[#DC2626] hover:opacity-75 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* SECTION 1: OVERVIEW */}
          {currentSection === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#71717A]">Chiffre d’affaires cumulé</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums">
                    {formatCurrency(totalRevenue)}
                  </p>
                  <p className="text-xs text-[#16A34A] tabular-nums">
                    Marge brute : {formatCurrency(totalMargin)}
                  </p>
                </div>

                <div className="bg-white border border-[#E6E4DE] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#71717A]">Commandes en ligne</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums">
                    {orders.length}
                  </p>
                  <p className="text-xs text-[#52525B] tabular-nums">
                    {pendingOrdersCount} en attente de validation
                  </p>
                </div>

                <div className="bg-white border border-[#E6E4DE] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#71717A]">Références catalogue</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums">
                    {products.length}
                  </p>
                  <p className="text-xs text-[#52525B] tabular-nums">
                    {products.filter((p) => p.active).length} visibles en vitrine
                  </p>
                </div>

                <div className="bg-white border border-[#E6E4DE] rounded-xl p-5 space-y-1">
                  <p className="text-xs text-[#71717A]">Santé des stocks</p>
                  <p className="text-2xl font-mono font-semibold tabular-nums">
                    {lowStockProducts.length + outOfStockProducts.length}
                  </p>
                  <p className="text-xs text-[#D97706] tabular-nums">
                    {lowStockProducts.length} faibles · {outOfStockProducts.length} ruptures
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-w-0">
                <div className="lg:col-span-7 min-w-0 bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Modules actifs de la boutique
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('modules')}
                      className="text-xs font-medium text-[#1B4332] hover:underline cursor-pointer shrink-0"
                    >
                      Tout configurer
                    </button>
                  </div>

                  <div className="divide-y divide-[#E6E4DE]">
                    {moduleList.map((mod) => (
                      <div
                        key={mod.id}
                        className="py-3 flex items-center justify-between gap-3 sm:gap-4 min-w-0"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-[#18181B] truncate">
                            {mod.name}
                          </p>
                          <p className="text-xs text-[#71717A] truncate">
                            {mod.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onToggleModule(mod, !mod.enabled)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            mod.enabled
                              ? 'bg-[#1B4332] text-white border-[#1B4332]'
                              : 'bg-white text-[#52525B] border-[#E6E4DE] hover:bg-[#FAF9F6]'
                          }`}
                        >
                          {mod.enabled ? 'Activé' : 'Désactivé'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 min-w-0 bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Articles à surveiller
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('inventory')}
                      className="text-xs font-medium text-[#1B4332] hover:underline cursor-pointer shrink-0"
                    >
                      Gérer les stocks
                    </button>
                  </div>

                  {lowStockProducts.length + outOfStockProducts.length === 0 ? (
                    <p className="text-sm text-[#71717A] py-8 text-center">
                      Tous les niveaux de stock sont conformes aux seuils définis.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E6E4DE]">
                      {[...outOfStockProducts, ...lowStockProducts].map((p) => (
                        <div
                          key={p.id}
                          className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 min-w-0"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[#18181B] truncate">
                              {p.name}
                            </p>
                            <p className="text-xs font-mono text-[#71717A] truncate">
                              {p.sku} · Seuil {p.lowStockThreshold}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                            <span
                              className={`text-xs font-mono font-semibold tabular-nums ${
                                p.stock <= 0 ? 'text-[#DC2626]' : 'text-[#D97706]'
                              }`}
                            >
                              {p.stock <= 0 ? 'Rupture' : `${p.stock} restants`}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setStockTarget(p);
                                setStockDelta('10');
                                setStockReason('Réapprovisionnement atelier');
                                setRecordCounterSale(false);
                              }}
                              className="px-2.5 py-1 text-xs font-medium border border-[#E6E4DE] rounded-md hover:bg-[#FAF9F6] cursor-pointer"
                            >
                              + Stock
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: PRODUCTS CRUD */}
          {section === 'products' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  type="search"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Filtrer par nom, SKU ou catégorie..."
                  className="px-3.5 py-2 text-sm bg-white border border-[#E6E4DE] rounded-lg w-full sm:w-80"
                />
                <button
                  type="button"
                  onClick={openNewProductModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] whitespace-nowrap w-fit cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter un article
                </button>
              </div>

              <div className="bg-white border border-[#E6E4DE] rounded-xl overflow-hidden min-w-0 w-full">
                <div className="overflow-x-auto w-full min-w-0">
                  <table className="w-full min-w-[680px] text-sm">
                    <thead>
                      <tr className="border-b border-[#E6E4DE] text-xs text-[#71717A] text-left bg-[#FAF9F6]">
                        <th className="py-3 px-4 font-medium">Article</th>
                        <th className="py-3 px-4 font-medium">SKU</th>
                        <th className="py-3 px-4 font-medium">Catégorie</th>
                        <th className="py-3 px-4 font-medium text-right">Prix vente</th>
                        <th className="py-3 px-4 font-medium text-right">Coût</th>
                        <th className="py-3 px-4 font-medium text-right">Stock</th>
                        <th className="py-3 px-4 font-medium">Vitrine</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E4DE]">
                      {filteredProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-md overflow-hidden bg-[#F1F0EC] border border-[#E6E4DE] shrink-0">
                                <ProductImage src={p.imageUrl} alt={p.name} />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-[#18181B] truncate max-w-[220px]">
                                  {p.name}
                                </p>
                                {p.featured && (
                                  <span className="text-[11px] text-[#9A6B2F]">
                                    Pièce mise en avant
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#52525B]">
                            {p.sku}
                          </td>
                          <td className="py-3 px-4 text-[#52525B]">{p.category}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                            {formatCurrency(p.price)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#71717A]">
                            {formatCurrency(p.costPrice)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {p.stock}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span
                              className={
                                p.active ? 'text-[#16A34A] font-medium' : 'text-[#71717A]'
                              }
                            >
                              {p.active ? 'Publié' : 'Masqué'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditProductModal(p)}
                                className="px-2.5 py-1 text-xs font-medium border border-[#E6E4DE] rounded-md hover:bg-[#F1F0EC] cursor-pointer"
                              >
                                Modifier
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteProduct(p.id)}
                                aria-label={`Supprimer ${p.name}`}
                                className="p-1.5 text-[#71717A] hover:text-[#DC2626] rounded-md cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: INVENTORY MANAGEMENT */}
          {section === 'inventory' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 min-w-0">
                <div className="flex items-center gap-1 p-1 bg-[#EAE8E1] rounded-lg max-w-full overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: `Tout (${products.length})` },
                      { id: 'low', label: `Stock faible (${lowStockProducts.length})` },
                      { id: 'out', label: `Ruptures (${outOfStockProducts.length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setInventoryFilter(f.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                        inventoryFilter === f.id
                          ? 'bg-white text-[#18181B] shadow-sm'
                          : 'text-[#52525B]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#E6E4DE] rounded-xl overflow-hidden min-w-0 w-full">
                <div className="overflow-x-auto w-full min-w-0">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-[#E6E4DE] text-xs text-[#71717A] text-left bg-[#FAF9F6]">
                        <th className="py-3 px-4 font-medium">Article / SKU</th>
                        <th className="py-3 px-4 font-medium">État</th>
                        <th className="py-3 px-4 font-medium text-right">Seuil alerte</th>
                        <th className="py-3 px-4 font-medium text-right">Stock actuel</th>
                        <th className="py-3 px-4 font-medium text-right">Valeur (coût)</th>
                        <th className="py-3 px-4 font-medium text-right">Ajustement rapide</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E4DE]">
                      {filteredInventory.map((p) => {
                        const isOut = p.stock <= 0;
                        const isLow = p.stock > 0 && p.stock <= p.lowStockThreshold;
                        return (
                          <tr key={p.id} className="hover:bg-[#FAF9F6]">
                            <td className="py-3 px-4">
                              <p className="font-medium text-[#18181B]">{p.name}</p>
                              <p className="text-xs font-mono text-[#71717A]">{p.sku}</p>
                            </td>
                            <td className="py-3 px-4 text-xs font-medium">
                              {isOut ? (
                                <span className="inline-flex items-center gap-1 text-[#DC2626]">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Rupture
                                </span>
                              ) : isLow ? (
                                <span className="inline-flex items-center gap-1 text-[#D97706]">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Stock faible
                                </span>
                              ) : (
                                <span className="text-[#16A34A]">Nominal</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#71717A]">
                              {p.lowStockThreshold}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                              {p.stock}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#52525B]">
                              {formatCurrency(p.stock * p.costPrice)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={p.stock <= 0}
                                  onClick={() =>
                                    void onAdjustStock({
                                      product: p,
                                      delta: -1,
                                      reason: 'Sortie manuelle',
                                    })
                                  }
                                  className="p-1.5 border border-[#E6E4DE] rounded-md hover:bg-[#F1F0EC] disabled:opacity-40 cursor-pointer"
                                  aria-label="Retirer 1"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onAdjustStock({
                                      product: p,
                                      delta: 1,
                                      reason: 'Entrée rapide',
                                    })
                                  }
                                  className="p-1.5 border border-[#E6E4DE] rounded-md hover:bg-[#F1F0EC] cursor-pointer"
                                  aria-label="Ajouter 1"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStockTarget(p);
                                    setStockDelta('10');
                                    setStockReason('Réapprovisionnement fournisseur');
                                    setRecordCounterSale(false);
                                  }}
                                  className="px-2.5 py-1 text-xs font-medium border border-[#E6E4DE] rounded-md hover:bg-[#F1F0EC] cursor-pointer"
                                >
                                  Mouvement
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {modules.low_stock_alerts?.enabled && (
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-6 space-y-4">
                  <h2 className="text-sm font-semibold text-[#18181B]">
                    Journal d’audit des mouvements de stock
                  </h2>
                  {stockMovements.length === 0 ? (
                    <p className="text-xs text-[#71717A]">
                      Aucun mouvement enregistré pour le moment.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E6E4DE]">
                      {stockMovements.slice(0, 12).map((mov) => (
                        <div
                          key={mov.id}
                          className="py-2.5 flex items-center justify-between gap-4 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-[#18181B]">
                              {mov.productName}
                            </span>
                            <span className="text-[#71717A] mx-2">·</span>
                            <span className="text-[#52525B]">{mov.reason}</span>
                          </div>
                          <div className="font-mono tabular-nums shrink-0 flex items-center gap-3">
                            <span
                              className={
                                mov.delta >= 0
                                  ? 'text-[#16A34A] font-semibold'
                                  : 'text-[#DC2626] font-semibold'
                              }
                            >
                              {mov.delta >= 0 ? `+${mov.delta}` : mov.delta}
                            </span>
                            <span className="text-[#71717A]">
                              {mov.previousStock} → {mov.newStock}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SECTION 4: ONLINE ORDERS */}
          {section === 'orders' && (
            <div className="space-y-4">
              {!modules.online_ordering?.enabled && (
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#18181B]">
                      Le module « Commande en ligne » est actuellement désactivé
                    </p>
                    <p className="text-xs text-[#52525B]">
                      Les visiteurs ne peuvent pas passer de nouvelle commande sur la
                      vitrine tant que le module est en pause.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void onToggleModule(modules.online_ordering, true)
                    }
                    className="px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] whitespace-nowrap cursor-pointer"
                  >
                    Réactiver la commande en ligne
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1 p-1 bg-[#EAE8E1] rounded-lg w-full sm:w-fit max-w-full overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'Toutes' },
                    { id: 'pending', label: 'En attente' },
                    { id: 'confirmed', label: 'Confirmées' },
                    { id: 'shipped', label: 'Expédiées' },
                    { id: 'cancelled', label: 'Annulées' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setOrderFilter(st.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      orderFilter === st.id
                        ? 'bg-white text-[#18181B] shadow-sm'
                        : 'text-[#52525B]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 sm:p-12 text-center space-y-2">
                  <p className="text-sm font-medium text-[#18181B]">
                    Aucune commande dans cette vue
                  </p>
                  <p className="text-xs text-[#71717A]">
                    Passez une commande test depuis la vitrine publique lorsque le
                    module Commande en ligne est actif.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#E6E4DE] rounded-xl overflow-hidden min-w-0 w-full">
                  <div className="overflow-x-auto w-full min-w-0">
                    <table className="w-full min-w-[720px] text-sm">
                      <thead>
                        <tr className="border-b border-[#E6E4DE] text-xs text-[#71717A] text-left bg-[#FAF9F6]">
                          <th className="py-3 px-4 font-medium">N° Commande</th>
                          <th className="py-3 px-4 font-medium">Client</th>
                          <th className="py-3 px-4 font-medium">Articles</th>
                          <th className="py-3 px-4 font-medium">Mode</th>
                          <th className="py-3 px-4 font-medium text-right">Total</th>
                          <th className="py-3 px-4 font-medium">Statut</th>
                          <th className="py-3 px-4 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6E4DE]">
                        {filteredOrders.map((ord) => {
                          const meta = ORDER_STATUS_META[ord.status];
                          return (
                            <tr key={ord.id} className="hover:bg-[#FAF9F6]">
                              <td className="py-3 px-4 font-mono text-xs font-semibold">
                                {ord.orderNumber}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-medium text-[#18181B]">
                                  {ord.customerName}
                                </p>
                                <p className="text-xs text-[#71717A]">
                                  {ord.customerEmail}
                                </p>
                              </td>
                              <td className="py-3 px-4 text-xs text-[#52525B] max-w-[240px] truncate">
                                {ord.itemsSummary}
                              </td>
                              <td className="py-3 px-4 text-xs text-[#52525B]">
                                {ord.deliveryMode === 'click_collect'
                                  ? 'Click & Collect'
                                  : 'Livraison'}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                                {formatCurrency(ord.total)}
                              </td>
                              <td className="py-3 px-4 text-xs font-medium">
                                <span className={meta.colorClass}>{meta.label}</span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  {ord.status === 'pending' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void onUpdateOrderStatus(ord, 'confirmed')
                                        }
                                        className="px-2.5 py-1 text-xs font-semibold bg-[#1B4332] text-white rounded-md hover:bg-[#143326] whitespace-nowrap cursor-pointer"
                                      >
                                        Valider & Déduire stock
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void onUpdateOrderStatus(ord, 'cancelled')
                                        }
                                        className="px-2.5 py-1 text-xs font-medium text-[#DC2626] border border-[#E6E4DE] rounded-md hover:bg-[#FAF9F6] cursor-pointer"
                                      >
                                        Annuler
                                      </button>
                                    </>
                                  )}
                                  {ord.status === 'confirmed' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void onUpdateOrderStatus(ord, 'shipped')
                                      }
                                      className="px-2.5 py-1 text-xs font-semibold bg-[#18181B] text-white rounded-md hover:bg-[#27272A] whitespace-nowrap cursor-pointer"
                                    >
                                      Marquer expédiée
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 5: DETAILED ANALYTICS */}
          {section === 'analytics' && (
            <AnalyticsView
              salesRecords={salesRecords}
              products={products}
              moduleEnabled={modules.detailed_analytics?.enabled ?? true}
              onEnableModule={() =>
                onToggleModule(modules.detailed_analytics, true)
              }
            />
          )}

          {/* SECTION 6: MODULES & BOUTIQUE CONFIG */}
          {section === 'modules' && (
            <div className="space-y-8">
              {/* Shop Type Presets Grid (Non-Destructive) */}
              <div className="bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-5 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Modèles de boutique par métier
                    </h2>
                    <p className="text-xs text-[#71717A] break-words">
                      Changez l’identité sectorielle de la boutique sans jamais effacer vos pages personnalisées, vos produits réels ni votre historique de ventes.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#18181B] cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={importDemoOnSwitch}
                      onChange={(e) => setImportDemoOnSwitch(e.target.checked)}
                      className="rounded border-[#E6E4DE]"
                    />
                    <span>Importer aussi les articles démo manquants</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 min-w-0">
                  {SHOP_TYPE_LIST.map((preset) => {
                    const isCurrent = activeShopType === preset.id;
                    const busyKey = `preset-${preset.id}`;
                    return (
                      <div
                        key={preset.id}
                        className={`border rounded-xl p-4 flex flex-col justify-between gap-4 min-w-0 ${
                          isCurrent
                            ? 'border-[#1B4332] bg-[#FAF9F6]'
                            : 'border-[#E6E4DE] bg-white'
                        }`}
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-[#71717A]">
                              {preset.products.length} articles démo
                            </span>
                            {isCurrent && (
                              <span className="font-semibold text-[#1B4332]">
                                Modèle actif
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-semibold text-[#18181B] break-words">
                            {preset.label}
                          </h3>
                          <p className="text-xs text-[#52525B] leading-relaxed break-words">
                            {preset.sectorSummary}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={actionBusy !== null}
                          onClick={async () => {
                            setActionBusy(busyKey);
                            try {
                              const res = await onApplyShopTypePreset(preset.id, {
                                importDemoCatalog: importDemoOnSwitch,
                              });
                              setFeedbackMsg(
                                `Modèle « ${preset.label} » appliqué (pages conservées : ${res.preservedPagesCount}, articles existants conservés : ${res.preservedProductsCount}${res.importedProductsCount > 0 ? `, +${res.importedProductsCount} démo ajoutés` : ''}).`,
                              );
                            } finally {
                              setActionBusy(null);
                            }
                          }}
                          className={`w-full py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                            isCurrent
                              ? 'bg-white border border-[#E6E4DE] text-[#18181B] hover:bg-[#F1F0EC]'
                              : 'bg-[#1B4332] text-white hover:bg-[#143326]'
                          }`}
                        >
                          {actionBusy === busyKey
                            ? 'Application...'
                            : isCurrent
                              ? importDemoOnSwitch
                                ? 'Compléter avec démo manquants'
                                : 'Réappliquer identité métier'
                              : `Appliquer ${preset.shortLabel}`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Demo Isolation & Non-Destructive Migration Toolbar */}
                <div className="pt-4 border-t border-[#E6E4DE] flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
                  <div className="text-xs text-[#52525B] space-y-0.5 min-w-0">
                    <p className="font-medium text-[#18181B]">
                      Protection des données & Migration non destructive
                    </p>
                    <p className="text-[#71717A] break-words">
                      Articles réels : {products.filter((p) => !p.isDemo).length} · Articles démo : {products.filter((p) => p.isDemo).length} · Pages : {pages.length}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={async () => {
                        setActionBusy('migrate');
                        try {
                          const res = await onRunMigration();
                          setFeedbackMsg(
                            `Migration terminée : ${res.syncedPublicProducts} fiche(s) vitrine synchronisée(s), ${res.updatedPages} page(s) mise(s) à jour.`,
                          );
                        } finally {
                          setActionBusy(null);
                        }
                      }}
                      className="px-3 py-2 text-xs font-medium bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg hover:bg-[#F1F0EC] cursor-pointer"
                    >
                      Synchroniser la vitrine
                    </button>
                    {!confirmPurgeDemo ? (
                      <button
                        type="button"
                        disabled={actionBusy !== null}
                        onClick={() => setConfirmPurgeDemo(true)}
                        className="px-3 py-2 text-xs font-medium text-[#DC2626] border border-[#E6E4DE] rounded-lg hover:bg-[#DC2626]/5 cursor-pointer"
                      >
                        Purger les données de démo
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg px-3 py-1.5 max-w-full">
                        <span className="text-xs text-[#DC2626]">
                          Supprimer uniquement les démos ?
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            setActionBusy('purge-demo');
                            try {
                              const res = await onRemoveDemoData();
                              setConfirmPurgeDemo(false);
                              setFeedbackMsg(
                                `Nettoyage démo terminé : ${res.removedProducts} article(s), ${res.removedSales} vente(s), ${res.removedMovements} mouvement(s) démo supprimés. Vos données réelles sont intactes.`,
                              );
                            } finally {
                              setActionBusy(null);
                            }
                          }}
                          className="px-2.5 py-1 text-xs font-semibold bg-[#DC2626] text-white rounded cursor-pointer"
                        >
                          Confirmer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmPurgeDemo(false)}
                          className="px-2 py-1 text-xs text-[#52525B] hover:text-[#18181B] cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Boutique Identity & Global SEO Settings */}
              <div className="bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-4 min-w-0">
                <div>
                  <h2 className="text-sm font-semibold text-[#18181B]">
                    Identité & Référencement SEO de la boutique vitrine
                  </h2>
                  <p className="text-xs text-[#71717A]">
                    Ces informations alimentent l’en-tête vitrine, les balises Open Graph et Schema.org.
                  </p>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onUpdateBoutique({
                      name: sanitizeText(storeNameInput, 80),
                      tagline: sanitizeText(storeTaglineInput, 160),
                      city: sanitizeText(storeCityInput, 60),
                      seoTitle: sanitizeText(seoTitleInput, 160),
                      seoDescription: sanitizeText(seoDescInput, 320),
                      ogImageUrl: ogImageInput.trim(),
                    });
                    setFeedbackMsg('Identité & paramètres SEO enregistrés.');
                  }}
                  className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
                >
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#52525B]">
                      Nom de la boutique
                    </label>
                    <input
                      type="text"
                      value={storeNameInput}
                      onChange={(e) => setStoreNameInput(e.target.value)}
                      maxLength={80}
                      className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#52525B]">
                      Ville / Quartier
                    </label>
                    <input
                      type="text"
                      value={storeCityInput}
                      onChange={(e) => setStoreCityInput(e.target.value)}
                      maxLength={60}
                      className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#52525B]">
                      Titre SEO par défaut
                    </label>
                    <input
                      type="text"
                      value={seoTitleInput}
                      onChange={(e) => setSeoTitleInput(e.target.value)}
                      maxLength={160}
                      placeholder={boutique.name}
                      className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-medium text-[#52525B]">
                      Description d’accroche
                    </label>
                    <input
                      type="text"
                      value={storeTaglineInput}
                      onChange={(e) => setStoreTaglineInput(e.target.value)}
                      maxLength={160}
                      className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#52525B]">
                      Image Open Graph (URL)
                    </label>
                    <input
                      type="text"
                      value={ogImageInput}
                      onChange={(e) => setOgImageInput(e.target.value)}
                      maxLength={500}
                      placeholder="https://... ou /src/assets/..."
                      className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-medium text-[#52525B]">
                      Meta description globale (SEO)
                    </label>
                    <input
                      type="text"
                      value={seoDescInput}
                      onChange={(e) => setSeoDescInput(e.target.value)}
                      maxLength={320}
                      placeholder="Description affichée sur les moteurs de recherche..."
                      className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] h-[38px] cursor-pointer"
                  >
                    Enregistrer identité & SEO
                  </button>
                </form>
              </div>

              {/* Modular Features Grid */}
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[#18181B]">
                    Catalogue des modules fonctionnels
                  </h2>
                  <p className="text-xs text-[#71717A]">
                    Chaque capacité de la vitrine et du back-office fonctionne comme un
                    module indépendant activable à la carte.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 min-w-0">
                  {moduleList.map((mod) => (
                    <div
                      key={mod.id}
                      className="bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-5 min-w-0"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A]">
                          <span className="capitalize">Module · {mod.category}</span>
                          <span
                            className={`font-medium ${
                              mod.enabled ? 'text-[#16A34A]' : 'text-[#71717A]'
                            }`}
                          >
                            {mod.enabled ? 'Actif' : 'Inactif'}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-[#18181B] break-words">
                          {mod.name}
                        </h3>
                        <p className="text-xs text-[#52525B] leading-relaxed break-words">
                          {mod.description}
                        </p>
                      </div>

                      {/* Module-specific configuration controls */}
                      {mod.key === 'promotions' && mod.enabled && (
                        <div className="pt-3 border-t border-[#E6E4DE] space-y-3 min-w-0">
                          <div className="flex flex-wrap sm:flex-nowrap items-end gap-2 min-w-0">
                            <div className="flex-1 min-w-[110px] space-y-1">
                              <label className="text-[11px] text-[#71717A]">Code principal</label>
                              <input
                                type="text"
                                value={promoCodeDraft}
                                onChange={(e) => setPromoCodeDraft(e.target.value.toUpperCase())}
                                maxLength={32}
                                className="w-full min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-md"
                              />
                            </div>
                            <div className="w-20 space-y-1 shrink-0">
                              <label className="text-[11px] text-[#71717A]">Remise %</label>
                              <input
                                type="number"
                                min={1}
                                max={90}
                                value={promoPctDraft}
                                onChange={(e) => setPromoPctDraft(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-md"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await onUpdateModuleConfig(mod, {
                                  promoCode: sanitizeId(promoCodeDraft, 32),
                                  promoDiscountPct: Math.min(
                                    90,
                                    Math.max(1, Math.round(Number(promoPctDraft) || 10)),
                                  ),
                                  coupons: couponsDraft,
                                });
                                setFeedbackMsg('Paramètres promotionnels & coupons mis à jour.');
                              }}
                              className="px-3 py-1.5 text-xs font-medium bg-[#18181B] text-white rounded-md cursor-pointer shrink-0"
                            >
                              Enregistrer
                            </button>
                          </div>

                          <div className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg p-3 space-y-2 min-w-0">
                            <p className="text-[11px] font-semibold text-[#18181B]">
                              Coupons additionnels ({couponsDraft.length})
                            </p>
                            {couponsDraft.map((cp, cpIdx) => (
                              <div key={cp.id} className="flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
                                <span className="font-mono font-semibold text-[#1B4332] break-all min-w-0">
                                  {cp.code} (-{cp.discountPct}%
                                  {cp.minSubtotal ? `, min ${cp.minSubtotal} €` : ''})
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCouponsDraft((prev) =>
                                      prev.filter((_, i) => i !== cpIdx),
                                    )
                                  }
                                  className="text-[#DC2626] hover:underline cursor-pointer shrink-0"
                                >
                                  Retirer
                                </button>
                              </div>
                            ))}
                            <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 pt-1">
                              <input
                                type="text"
                                placeholder="CODE"
                                value={newCouponCode}
                                onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                                maxLength={24}
                                className="col-span-2 sm:col-span-4 px-2 py-1 text-xs font-mono bg-white border border-[#E6E4DE] rounded min-w-0"
                              />
                              <input
                                type="number"
                                min={1}
                                max={90}
                                placeholder="%"
                                value={newCouponPct}
                                onChange={(e) => setNewCouponPct(e.target.value)}
                                className="col-span-1 sm:col-span-3 px-2 py-1 text-xs font-mono bg-white border border-[#E6E4DE] rounded min-w-0"
                              />
                              <input
                                type="number"
                                min={0}
                                placeholder="Min €"
                                value={newCouponMin}
                                onChange={(e) => setNewCouponMin(e.target.value)}
                                className="col-span-1 sm:col-span-3 px-2 py-1 text-xs font-mono bg-white border border-[#E6E4DE] rounded min-w-0"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const cleanCode = sanitizeId(newCouponCode, 24).toUpperCase();
                                  if (!cleanCode) return;
                                  setCouponsDraft((prev) => [
                                    ...prev,
                                    {
                                      id: `cp_${Date.now()}`,
                                      code: cleanCode,
                                      discountPct: Math.min(90, Math.max(1, Math.round(Number(newCouponPct) || 10))),
                                      minSubtotal: Math.max(0, Number(newCouponMin) || 0),
                                      active: true,
                                    },
                                  ]);
                                  setNewCouponCode('');
                                }}
                                className="col-span-2 sm:col-span-2 px-2 py-1 text-xs font-semibold bg-[#1B4332] text-white rounded cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {mod.key === 'click_collect' && mod.enabled && (
                        <div className="pt-3 border-t border-[#E6E4DE] flex flex-wrap sm:flex-nowrap items-end gap-2 min-w-0">
                          <div className="flex-1 min-w-[140px] space-y-1">
                            <label className="text-[11px] text-[#71717A]">
                              Délai de préparation (heures)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={72}
                              value={pickupHoursDraft}
                              onChange={(e) => setPickupHoursDraft(e.target.value)}
                              className="w-full min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-md"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateModuleConfig(mod, {
                                pickupDelayHours: Math.min(
                                  72,
                                  Math.max(1, Math.round(Number(pickupHoursDraft) || 2)),
                                ),
                              });
                              setFeedbackMsg('Délai Click & Collect mis à jour.');
                            }}
                            className="px-3 py-1.5 text-xs font-medium bg-[#18181B] text-white rounded-md cursor-pointer shrink-0"
                          >
                            Appliquer
                          </button>
                        </div>
                      )}

                      <div className="pt-3 border-t border-[#E6E4DE] flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-mono text-[#71717A]">
                          {mod.key}
                        </span>
                        <button
                          type="button"
                          onClick={() => void onToggleModule(mod, !mod.enabled)}
                          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            mod.enabled
                              ? 'bg-[#FAF9F6] text-[#18181B] border border-[#E6E4DE] hover:bg-[#F1F0EC]'
                              : 'bg-[#1B4332] text-white hover:bg-[#143326]'
                          }`}
                        >
                          {mod.enabled ? 'Désactiver le module' : 'Activer le module'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 7: VISUAL DRAG & DROP PAGE EDITOR */}
          {currentSection === 'pages' && (
            <VisualPageEditor
              siteId={activeSiteId}
              activeShopType={activeShopType}
              boutique={boutique}
              pages={pages}
              products={products}
              reviews={reviews}
              mediaAssets={mediaAssets}
              reusableBlocks={reusableBlocks}
              onlineOrderingEnabled={modules.online_ordering?.enabled ?? true}
              stockBadgesEnabled={modules.stock_badges?.enabled ?? true}
              canEdit={canRolePerform(effectiveRole, 'manage_pages')}
              onSavePage={onSavePage}
              onSetHomepage={onSetHomepage}
              onDuplicatePage={onDuplicatePage}
              onDeletePage={onDeletePage}
              onSaveMenus={onSaveMenus}
              onSaveReusableBlock={onSaveReusableBlock}
              onDeleteReusableBlock={onDeleteReusableBlock}
              onOpenPageInStorefront={onOpenPageInStorefront}
              onFeedback={(msg) => setFeedbackMsg(msg)}
            />
          )}

          {/* SECTION 8: THEME SYSTEM */}
          {currentSection === 'themes' && (
            <ThemeCustomizer
              boutique={boutique}
              customThemes={customThemes}
              canEdit={canRolePerform(effectiveRole, 'manage_themes')}
              onApplyTheme={onApplyTheme}
              onSaveCustomTheme={onSaveCustomTheme}
              onDeleteCustomTheme={onDeleteCustomTheme}
              onFeedback={(msg) => setFeedbackMsg(msg)}
            />
          )}

          {/* SECTION 9: MEDIA LIBRARY */}
          {currentSection === 'media' && (
            <MediaLibrary
              siteId={activeSiteId}
              ownerUid={boutique.ownerUid || user.uid}
              activeShopType={activeShopType}
              assets={mediaAssets}
              canEdit={canRolePerform(effectiveRole, 'manage_media')}
              onFeedback={(msg) => setFeedbackMsg(msg)}
            />
          )}

          {/* SECTION 10: MULTI-STORE & RBAC TEAM */}
          {currentSection === 'team' && (
            <TeamManager
              activeSiteId={activeSiteId}
              activeBoutique={boutique}
              accessibleBoutiques={accessibleBoutiques}
              members={members}
              currentUserRole={effectiveRole}
              onSwitchSite={onSwitchSite}
              onCreateStore={onCreateStore}
              onInviteMember={onInviteMember}
              onUpdateMemberRole={onUpdateMemberRole}
              onRemoveMember={onRemoveMember}
              onFeedback={(msg) => setFeedbackMsg(msg)}
            />
          )}
        </main>
      </div>

      {/* Add / Edit Product Modal */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-[#E6E4DE] rounded-xl max-w-lg w-full max-h-[92vh] overflow-y-auto overflow-x-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[#E6E4DE] flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#18181B] min-w-0 truncate">
                {editingProduct ? 'Modifier l’article' : 'Nouvel article en vitrine'}
              </h2>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="p-1 text-[#71717A] hover:text-[#18181B] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProductFormSubmit} className="p-4 sm:p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">Nom de l’article</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  maxLength={120}
                  placeholder="Ex. Filet de Bœuf Charolais (500 g)"
                  className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="text-xs font-medium text-[#52525B]">SKU</label>
                  <input
                    type="text"
                    required
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                    maxLength={40}
                    className="w-full min-w-0 px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="text-xs font-medium text-[#52525B]">Catégorie</label>
                  <input
                    type="text"
                    required
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    maxLength={60}
                    className="w-full min-w-0 px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="text-xs font-medium text-[#52525B]">Prix (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="text-xs font-medium text-[#52525B]">Coût (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formCostPrice}
                    onChange={(e) => setFormCostPrice(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="text-xs font-medium text-[#52525B]">Stock</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formStock}
                    onChange={(e) => setFormStock(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="text-xs font-medium text-[#52525B]">Seuil</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formThreshold}
                    onChange={(e) => setFormThreshold(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#52525B]">
                    Visuel studio, médiathèque ou URL image
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsProductMediaPickerOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#1B4332]/10 text-[#1B4332] rounded-md hover:bg-[#1B4332]/20 cursor-pointer shrink-0"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Choisir dans la médiathèque
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SHOP_TYPE_PRESETS[activeShopType].studioImages.map((opt) => (
                    <button
                      key={opt.url}
                      type="button"
                      onClick={() => setFormImageUrl(opt.url)}
                      className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                        formImageUrl === opt.url
                          ? 'border-[#1B4332] bg-[#1B4332]/10 text-[#1B4332] font-medium'
                          : 'border-[#E6E4DE] text-[#52525B]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  maxLength={500}
                  placeholder="/src/assets/images/..."
                  className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>

              {/* Product Variants Editor */}
              <div className="p-3.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl space-y-3 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#18181B]">
                      Variantes & déclinaisons ({formVariants.length})
                    </p>
                    <p className="text-[11px] text-[#71717A]">
                      Ex. formats, poids, tailles ou finitions avec delta tarifaire et stock dédié.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFormVariants((prev) => [
                        ...prev,
                        {
                          id: `var_${Date.now()}_${prev.length + 1}`,
                          label: `Option ${prev.length + 1}`,
                          skuSuffix: `V${prev.length + 1}`,
                          priceDelta: 0,
                          stock: 10,
                        },
                      ])
                    }
                    className="px-2.5 py-1 text-xs font-medium bg-[#18181B] text-white rounded-md cursor-pointer shrink-0"
                  >
                    + Variante
                  </button>
                </div>

                {formVariants.length > 0 && (
                  <div className="space-y-2">
                    {formVariants.map((variant, vIdx) => (
                      <div
                        key={variant.id}
                        className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center bg-white border border-[#E6E4DE] rounded-lg p-2"
                      >
                        <input
                          type="text"
                          placeholder="Libellé (ex. 500 g)"
                          value={variant.label}
                          onChange={(e) =>
                            setFormVariants((prev) =>
                              prev.map((it, i) =>
                                i === vIdx ? { ...it, label: e.target.value } : it,
                              ),
                            )
                          }
                          className="col-span-2 sm:col-span-4 px-2 py-1 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded min-w-0"
                        />
                        <input
                          type="text"
                          placeholder="SKU"
                          value={variant.skuSuffix}
                          onChange={(e) =>
                            setFormVariants((prev) =>
                              prev.map((it, i) =>
                                i === vIdx ? { ...it, skuSuffix: e.target.value } : it,
                              ),
                            )
                          }
                          className="col-span-1 sm:col-span-2 px-2 py-1 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded min-w-0"
                        />
                        <input
                          type="number"
                          step="0.01"
                          title="Delta prix (€)"
                          value={variant.priceDelta}
                          onChange={(e) =>
                            setFormVariants((prev) =>
                              prev.map((it, i) =>
                                i === vIdx
                                  ? { ...it, priceDelta: Number(e.target.value) || 0 }
                                  : it,
                              ),
                            )
                          }
                          className="col-span-1 sm:col-span-3 px-2 py-1 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded min-w-0"
                        />
                        <input
                          type="number"
                          min={0}
                          title="Stock variante"
                          value={variant.stock}
                          onChange={(e) =>
                            setFormVariants((prev) =>
                              prev.map((it, i) =>
                                i === vIdx
                                  ? { ...it, stock: Math.max(0, Math.round(Number(e.target.value) || 0)) }
                                  : it,
                              ),
                            )
                          }
                          className="col-span-1 sm:col-span-2 px-2 py-1 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded min-w-0"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFormVariants((prev) => prev.filter((_, i) => i !== vIdx))
                          }
                          aria-label="Supprimer la variante"
                          className="col-span-1 text-[#DC2626] flex justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">Description</label>
                <textarea
                  rows={3}
                  required
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  maxLength={1000}
                  className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-[#18181B]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="rounded border-[#E6E4DE]"
                  />
                  Visible sur la vitrine
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formFeatured}
                    onChange={(e) => setFormFeatured(e.target.checked)}
                    className="rounded border-[#E6E4DE]"
                  />
                  Pièce signature
                </label>
              </div>

              <div className="pt-3 border-t border-[#E6E4DE] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={actionBusy === 'save-product'}
                  className="px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 cursor-pointer"
                >
                  {actionBusy === 'save-product'
                    ? 'Enregistrement...'
                    : editingProduct
                      ? 'Mettre à jour'
                      : 'Ajouter à la vitrine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Movement Modal */}
      {stockTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-[#E6E4DE] rounded-xl max-w-md w-full max-h-[92vh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-4 border-b border-[#E6E4DE] flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#18181B] min-w-0 truncate">
                Mouvement de stock · {stockTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setStockTarget(null)}
                className="p-1 text-[#71717A] hover:text-[#18181B] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleStockModalSubmit} className="p-4 sm:p-6 space-y-4">
              <div className="text-xs text-[#52525B] flex justify-between">
                <span>Stock actuel</span>
                <span className="font-mono font-semibold text-[#18181B] tabular-nums">
                  {stockTarget.stock} unités
                </span>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">
                  Variation (+ entrée / - sortie)
                </label>
                <input
                  type="number"
                  required
                  value={stockDelta}
                  onChange={(e) => setStockDelta(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">Motif</label>
                <input
                  type="text"
                  required
                  value={stockReason}
                  onChange={(e) => setStockReason(e.target.value)}
                  maxLength={120}
                  className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>

              {Number(stockDelta) < 0 && (
                <label className="flex items-center gap-2 text-xs text-[#18181B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recordCounterSale}
                    onChange={(e) => setRecordCounterSale(e.target.checked)}
                  />
                  Comptabiliser comme vente comptoir dans les analytics
                </label>
              )}

              <div className="pt-3 border-t border-[#E6E4DE] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStockTarget(null)}
                  className="px-4 py-2 text-xs font-medium border border-[#E6E4DE] rounded-lg"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={actionBusy === 'adjust-stock'}
                  className="px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 cursor-pointer"
                >
                  Valider le mouvement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MediaPickerModal
        open={isProductMediaPickerOpen}
        siteId={activeSiteId}
        ownerUid={boutique.ownerUid || user.uid}
        activeShopType={activeShopType}
        assets={mediaAssets}
        canEdit={canRolePerform(effectiveRole, 'manage_media')}
        onSelectUrl={(url) => {
          setFormImageUrl(url);
          setIsProductMediaPickerOpen(false);
        }}
        onClose={() => setIsProductMediaPickerOpen(false)}
      />
    </div>
  );
}
