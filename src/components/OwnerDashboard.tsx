import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Boxes,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Minus,
  Monitor,
  Package,
  Plus,
  Puzzle,
  ShoppingCart,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import {
  BlockItem,
  BlockSettings,
  BlockType,
  BoutiqueConfig,
  ModuleKey,
  Order,
  OrderStatus,
  OwnerSection,
  Page,
  PageBlock,
  Product,
  ProductReview,
  SaleRecord,
  ShopModule,
  ShopType,
  StockMovement,
} from '../types';
import {
  formatCurrency,
  PresetSwitchResult,
  sanitizeId,
  sanitizeText,
  SHOP_TYPE_LIST,
  SHOP_TYPE_PRESETS,
} from '../data/seedData';
import {
  buildPagePath,
  isSafeUrl,
  isSlugUnique,
  makeUniqueSlug,
  sanitizeSafeUrl,
  sanitizeSlug,
  sortPagesByOrder,
} from '../utils/cms';
import { ProductImage } from './ProductImage';
import { AnalyticsView } from './AnalyticsView';
import { PageRenderer } from './PageRenderer';

interface OwnerDashboardProps {
  user: User | null;
  authReady: boolean;
  isPersistedStore: boolean;
  activeShopType: ShopType;
  boutique: BoutiqueConfig;
  products: Product[];
  pages: Page[];
  modules: Record<ModuleKey, ShopModule>;
  moduleList: ShopModule[];
  orders: Order[];
  stockMovements: StockMovement[];
  salesRecords: SaleRecord[];
  reviews: ProductReview[];
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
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
  onUpdateBoutique: (data: { name: string; tagline: string; city: string }) => Promise<void>;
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
        'promoCode' | 'promoDiscountPct' | 'pickupDelayHours' | 'defaultLowStockThreshold'
      >
    >,
  ) => Promise<void>;
}

const SECTION_LABELS: Record<OwnerSection, string> = {
  overview: "Vue d'ensemble",
  products: 'Catalogue & Articles',
  inventory: 'Gestion des Stocks',
  orders: 'Commandes en ligne',
  analytics: 'Analytics Ventes',
  modules: 'Modules & Boutique',
  pages: 'Pages & Blocs CMS',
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
  activeShopType,
  boutique,
  products,
  pages,
  modules,
  moduleList,
  orders,
  stockMovements,
  salesRecords,
  reviews,
  onSignInGoogle,
  onSignOut,
  onInitializeStore,
  onApplyShopTypePreset,
  onRemoveDemoData,
  onRunMigration,
  onReturnToStorefront,
  onOpenPageInStorefront,
  onUpdateBoutique,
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

  // Stock Adjustment Modal State
  const [stockTarget, setStockTarget] = useState<Product | null>(null);
  const [stockDelta, setStockDelta] = useState('5');
  const [stockReason, setStockReason] = useState('Réapprovisionnement fournisseur');
  const [recordCounterSale, setRecordCounterSale] = useState(false);

  // Boutique Identity Form State
  const [storeNameInput, setStoreNameInput] = useState(boutique.name);
  const [storeTaglineInput, setStoreTaglineInput] = useState(boutique.tagline);
  const [storeCityInput, setStoreCityInput] = useState(boutique.city);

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
  const [pickupHoursDraft, setPickupHoursDraft] = useState(
    String(
      modules.click_collect?.pickupDelayHours ??
        SHOP_TYPE_PRESETS[activeShopType].pickupDelayHours,
    ),
  );

  // Data Protection & Migration State
  const [importDemoOnSwitch, setImportDemoOnSwitch] = useState(false);
  const [confirmPurgeDemo, setConfirmPurgeDemo] = useState(false);

  // Pages & Blocks Builder State
  const sortedPages = useMemo(() => sortPagesByOrder(pages), [pages]);
  const [activePageId, setActivePageId] = useState<string>(sortedPages[0]?.id || '');
  const [editingPageTitle, setEditingPageTitle] = useState('');
  const [editingPageSlug, setEditingPageSlug] = useState('');
  const [editingPagePublished, setEditingPagePublished] = useState(false);
  const [editingPageOrder, setEditingPageOrder] = useState('0');
  const [editingPageBlocks, setEditingPageBlocks] = useState<PageBlock[]>([]);
  const [confirmDeletePageId, setConfirmDeletePageId] = useState<string | null>(null);
  const [pageErrorMsg, setPageErrorMsg] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  // Block Edit Modal State
  const [editingBlockIndex, setEditingBlockIndex] = useState<number | null>(null);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [blockTypeDraft, setBlockTypeDraft] = useState<BlockType>('richtext');
  const [blockTitleDraft, setBlockTitleDraft] = useState('');
  const [blockSubtitleDraft, setBlockSubtitleDraft] = useState('');
  const [blockContentDraft, setBlockContentDraft] = useState('');
  const [blockButtonTextDraft, setBlockButtonTextDraft] = useState('');
  const [blockButtonUrlDraft, setBlockButtonUrlDraft] = useState('');
  const [blockImageUrlDraft, setBlockImageUrlDraft] = useState('');
  const [blockItemsDraft, setBlockItemsDraft] = useState<BlockItem[]>([]);
  const [blockSettingsDraft, setBlockSettingsDraft] = useState<BlockSettings>({});

  const activeEditablePage = useMemo(
    () => sortedPages.find((p) => p.id === activePageId) || sortedPages[0],
    [sortedPages, activePageId],
  );

  useEffect(() => {
    if (activeEditablePage) {
      setActivePageId(activeEditablePage.id);
      setEditingPageTitle(activeEditablePage.title);
      setEditingPageSlug(activeEditablePage.slug);
      setEditingPagePublished(activeEditablePage.published);
      setEditingPageOrder(String(activeEditablePage.order ?? 0));
      setEditingPageBlocks(activeEditablePage.blocks || []);
      setConfirmDeletePageId(null);
      setPageErrorMsg(null);
    }
  }, [activeEditablePage?.id]);

  const slugHasConflict = useMemo(() => {
    if (!activeEditablePage) return false;
    return !isSlugUnique(sortedPages, editingPageSlug, activeEditablePage.id);
  }, [sortedPages, editingPageSlug, activeEditablePage]);

  const handleSaveCurrentPage = async () => {
    if (!activeEditablePage) return;
    setPageErrorMsg(null);
    const cleanSlug = sanitizeSlug(editingPageSlug || editingPageTitle, 60);
    if (!isSlugUnique(sortedPages, cleanSlug, activeEditablePage.id)) {
      setPageErrorMsg(`Le slug « /${cleanSlug} » est déjà utilisé par une autre page.`);
      return;
    }

    setActionBusy('save-page');
    try {
      await onSavePage(
        {
          siteId: activeEditablePage.siteId || 'main',
          title: sanitizeText(editingPageTitle, 100) || 'Nouvelle Page',
          slug: cleanSlug,
          isHomepage: activeEditablePage.isHomepage,
          published: editingPagePublished,
          order: Math.max(0, Math.min(1000, Math.round(Number(editingPageOrder) || 0))),
          blocks: editingPageBlocks,
          ...(activeEditablePage.isDemo !== undefined ? { isDemo: activeEditablePage.isDemo } : {}),
        },
        activeEditablePage.id,
      );
      setEditingPageSlug(cleanSlug);
      setFeedbackMsg(`Page « ${editingPageTitle} » enregistrée (${editingPagePublished ? 'publiée' : 'brouillon'}).`);
    } catch (err) {
      setPageErrorMsg(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleCreateDraftPage = async () => {
    setPageErrorMsg(null);
    const newPageId = `page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const uniqueSlug = makeUniqueSlug(sortedPages, 'nouvelle-page');
    const maxOrder = sortedPages.reduce((m, p) => Math.max(m, Number(p.order) || 0), 0);
    setActionBusy('create-page');
    try {
      await onSavePage(
        {
          siteId: 'main',
          title: 'Nouvelle Page (Brouillon)',
          slug: uniqueSlug,
          isHomepage: false,
          published: false,
          order: Math.min(1000, maxOrder + 1),
          isDemo: false,
          blocks: [
            {
              id: `blk_${Date.now()}`,
              type: 'hero',
              title: 'Titre de votre nouvelle page',
              subtitle: 'Brouillon en préparation',
              content: 'Personnalisez ce texte puis activez « Page publiée » lorsque la page est prête.',
              buttonText: 'Découvrir la boutique',
              buttonUrl: '#collection',
              imageUrl: SHOP_TYPE_PRESETS[activeShopType].studioImages[0].url,
            },
          ],
        },
        newPageId,
      );
      setActivePageId(newPageId);
      setFeedbackMsg('Nouvelle page créée en état brouillon (non visible au public).');
    } catch (err) {
      setPageErrorMsg(err instanceof Error ? err.message : 'Création impossible.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleAddBlock = (type: BlockType) => {
    const newBlock: PageBlock = {
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      title:
        type === 'hero'
          ? 'Nouveau Titre Hero'
          : type === 'productgrid'
            ? 'Catalogue de la Boutique'
            : type === 'featuredproducts'
              ? 'Sélection Signature'
              : type === 'openinghours'
                ? 'Horaires d’ouverture'
                : type === 'testimonials'
                  ? 'Témoignages'
                  : type === 'faq'
                    ? 'Questions fréquentes'
                    : type === 'imagegallery'
                      ? 'Galerie photo'
                      : type === 'categorygrid'
                        ? 'Nos rayons'
                        : type === 'blogfeed'
                          ? 'Actualités de la maison'
                          : 'Nouveau bloc',
      subtitle: 'Sous-titre explicatif',
      content: 'Contenu descriptif du bloc...',
      buttonText: 'En savoir plus',
      buttonUrl: '#collection',
      imageUrl: SHOP_TYPE_PRESETS[activeShopType].studioImages[0].url,
      settings:
        type === 'featuredproducts'
          ? { onlyFeatured: true, maxItems: 4 }
          : type === 'productgrid'
            ? { onlyFeatured: false, categoryFilter: 'Tous' }
            : undefined,
      items:
        type === 'testimonials'
          ? [
              {
                id: `it_${Date.now()}`,
                title: 'Nom du client',
                description: 'Saisissez un témoignage client réel.',
                rating: 5,
                author: 'Client',
              },
            ]
          : type === 'faq'
            ? [
                {
                  id: `it_${Date.now()}`,
                  question: 'Quels sont les délais de préparation ?',
                  answer: 'Précisez votre réponse ici.',
                },
              ]
            : type === 'openinghours'
              ? [
                  {
                    id: `it_${Date.now()}`,
                    title: 'Mardi au Samedi',
                    description: 'Renseignez vos horaires',
                  },
                ]
              : type === 'imagegallery'
                ? [
                    {
                      id: `it_${Date.now()}`,
                      title: 'Savoir-faire atelier',
                      description: 'Légende de la photographie',
                      imageUrl: SHOP_TYPE_PRESETS[activeShopType].studioImages[0].url,
                    },
                  ]
                : type === 'categorygrid' || type === 'blogfeed'
                  ? [
                      {
                        id: `it_${Date.now()}`,
                        title: 'Élément 1',
                        subtitle: 'Catégorie ou date',
                        description: 'Description courte.',
                      },
                    ]
                  : [],
    };
    setEditingPageBlocks((prev) => [...prev, newBlock]);
  };

  const handleRemoveBlock = (idx: number) => {
    setEditingPageBlocks((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleMoveBlock = (idx: number, direction: 'up' | 'down') => {
    const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (nextIdx < 0 || nextIdx >= editingPageBlocks.length) return;
    const copy = [...editingPageBlocks];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setEditingPageBlocks(copy);
  };

  const createEmptyBlockItem = (type: BlockType): BlockItem => {
    const id = `it_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    if (type === 'faq') {
      return { id, question: 'Nouvelle question ?', answer: 'Votre réponse.' };
    }
    if (type === 'testimonials') {
      return { id, author: 'Nom du client', rating: 5, description: 'Texte du témoignage.' };
    }
    if (type === 'openinghours') {
      return { id, title: 'Jour / Période', description: '09:00 - 18:00' };
    }
    if (type === 'imagegallery') {
      return {
        id,
        title: 'Nouvelle photo',
        description: 'Description',
        imageUrl: SHOP_TYPE_PRESETS[activeShopType].studioImages[0].url,
      };
    }
    return { id, title: 'Nouvel élément', subtitle: '', description: 'Description' };
  };

  useEffect(() => {
    setStoreNameInput(boutique.name);
    setStoreTaglineInput(boutique.tagline);
    setStoreCityInput(boutique.city);
  }, [boutique.name, boutique.tagline, boutique.city]);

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
    setIsProductModalOpen(true);
  };

  const handleProductFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBusy('save-product');
    try {
      await onSaveProduct(
        {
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
        },
        editingProduct?.id,
      );
      setIsProductModalOpen(false);
      setFeedbackMsg(
        editingProduct
          ? `Article « ${formName} » mis à jour.`
          : `Article « ${formName} » ajouté à la vitrine.`,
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

  const navItems: {
    id: OwnerSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    counter?: number;
  }[] = [
    { id: 'overview', label: "Vue d'ensemble", icon: LayoutDashboard },
    { id: 'products', label: 'Articles', icon: Package, counter: products.length },
    {
      id: 'inventory',
      label: 'Stocks',
      icon: Boxes,
      counter: lowStockProducts.length + outOfStockProducts.length,
    },
    {
      id: 'orders',
      label: 'Commandes',
      icon: ShoppingCart,
      counter: pendingOrdersCount,
    },
    { id: 'analytics', label: 'Analytics Ventes', icon: BarChart3 },
    { id: 'modules', label: 'Modules', icon: Puzzle },
    { id: 'pages', label: 'Pages & Blocs CMS', icon: FileText, counter: pages.length },
  ];

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#18181B] flex flex-col lg:flex-row">
      {/* Sidebar Navigation (260px on desktop) */}
      <aside className="w-full lg:w-[260px] bg-white border-b lg:border-b-0 lg:border-r border-[#E6E4DE] flex flex-col justify-between shrink-0">
        <div>
          <div className="px-6 h-16 border-b border-[#E6E4DE] flex items-center justify-between">
            <span className="font-serif text-xl font-semibold text-[#18181B] truncate">
              {boutique.name}
            </span>
            <span className="text-[11px] font-medium text-[#71717A] shrink-0">
              Pro
            </span>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1B4332] text-white'
                      : 'text-[#52525B] hover:bg-[#FAF9F6] hover:text-[#18181B]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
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
        <header className="h-16 bg-white border-b border-[#E6E4DE] px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-[#71717A] hidden sm:inline">Espace Propriétaire</span>
            <span className="text-[#71717A] hidden sm:inline">/</span>
            <h1 className="font-semibold text-[#18181B] truncate">
              {SECTION_LABELS[section]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onReturnToStorefront}
              className="lg:hidden px-3 py-1.5 text-xs font-medium border border-[#E6E4DE] rounded-lg whitespace-nowrap"
            >
              Vitrine
            </button>
            <button
              type="button"
              onClick={openNewProductModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nouvel article
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-[1320px] w-full mx-auto space-y-6">
          {feedbackMsg && (
            <div className="bg-white border border-[#E6E4DE] rounded-lg px-4 py-3 flex items-center justify-between text-xs text-[#18181B]">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                {feedbackMsg}
              </span>
              <button
                type="button"
                onClick={() => setFeedbackMsg(null)}
                className="text-[#71717A] hover:text-[#18181B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* SECTION 1: OVERVIEW */}
          {section === 'overview' && (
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

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#E6E4DE] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Modules actifs de la boutique
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('modules')}
                      className="text-xs font-medium text-[#1B4332] hover:underline cursor-pointer"
                    >
                      Tout configurer
                    </button>
                  </div>

                  <div className="divide-y divide-[#E6E4DE]">
                    {moduleList.map((mod) => (
                      <div
                        key={mod.id}
                        className="py-3 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#18181B]">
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

                <div className="lg:col-span-5 bg-white border border-[#E6E4DE] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Articles à surveiller
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('inventory')}
                      className="text-xs font-medium text-[#1B4332] hover:underline cursor-pointer"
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
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#18181B] truncate">
                              {p.name}
                            </p>
                            <p className="text-xs font-mono text-[#71717A]">
                              {p.sku} · Seuil {p.lowStockThreshold}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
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

              <div className="bg-white border border-[#E6E4DE] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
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
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1 p-1 bg-[#EAE8E1] rounded-lg">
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
                      className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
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

              <div className="bg-white border border-[#E6E4DE] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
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

              <div className="flex items-center gap-1 p-1 bg-[#EAE8E1] rounded-lg w-fit overflow-x-auto">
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
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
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
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-12 text-center space-y-2">
                  <p className="text-sm font-medium text-[#18181B]">
                    Aucune commande dans cette vue
                  </p>
                  <p className="text-xs text-[#71717A]">
                    Passez une commande test depuis la vitrine publique lorsque le
                    module Commande en ligne est actif.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#E6E4DE] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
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
              <div className="bg-white border border-[#E6E4DE] rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Modèles de boutique par métier
                    </h2>
                    <p className="text-xs text-[#71717A]">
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
                    Importer aussi les articles démo manquants
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {SHOP_TYPE_LIST.map((preset) => {
                    const isCurrent = activeShopType === preset.id;
                    const busyKey = `preset-${preset.id}`;
                    return (
                      <div
                        key={preset.id}
                        className={`border rounded-xl p-4 flex flex-col justify-between gap-4 ${
                          isCurrent
                            ? 'border-[#1B4332] bg-[#FAF9F6]'
                            : 'border-[#E6E4DE] bg-white'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-[#71717A]">
                              {preset.products.length} articles démo
                            </span>
                            {isCurrent && (
                              <span className="font-semibold text-[#1B4332]">
                                Modèle actif
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-semibold text-[#18181B]">
                            {preset.label}
                          </h3>
                          <p className="text-xs text-[#52525B] leading-relaxed">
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
                <div className="pt-4 border-t border-[#E6E4DE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-[#52525B] space-y-0.5">
                    <p className="font-medium text-[#18181B]">
                      Protection des données & Migration non destructive
                    </p>
                    <p className="text-[#71717A]">
                      Articles réels : {products.filter((p) => !p.isDemo).length} · Articles démo : {products.filter((p) => p.isDemo).length} · Pages : {pages.length}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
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
                      <div className="inline-flex items-center gap-2 bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg px-3 py-1.5">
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

              {/* Boutique Identity Settings */}
              <div className="bg-white border border-[#E6E4DE] rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#18181B]">
                    Identité de la boutique vitrine
                  </h2>
                  <p className="text-xs text-[#71717A]">
                    Ces informations s’affichent en temps réel sur votre vitrine publique.
                  </p>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onUpdateBoutique({
                      name: sanitizeText(storeNameInput, 80),
                      tagline: sanitizeText(storeTaglineInput, 160),
                      city: sanitizeText(storeCityInput, 60),
                    });
                    setFeedbackMsg('Identité de la boutique enregistrée.');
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
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] h-[38px] cursor-pointer"
                  >
                    Enregistrer l’identité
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {moduleList.map((mod) => (
                    <div
                      key={mod.id}
                      className="bg-white border border-[#E6E4DE] rounded-xl p-6 flex flex-col justify-between gap-5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-[#71717A]">
                          <span className="capitalize">Module · {mod.category}</span>
                          <span
                            className={`font-medium ${
                              mod.enabled ? 'text-[#16A34A]' : 'text-[#71717A]'
                            }`}
                          >
                            {mod.enabled ? 'Actif' : 'Inactif'}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-[#18181B]">
                          {mod.name}
                        </h3>
                        <p className="text-xs text-[#52525B] leading-relaxed">
                          {mod.description}
                        </p>
                      </div>

                      {/* Module-specific configuration controls */}
                      {mod.key === 'promotions' && mod.enabled && (
                        <div className="pt-3 border-t border-[#E6E4DE] flex items-end gap-2">
                          <div className="flex-1 space-y-1">
                            <label className="text-[11px] text-[#71717A]">Code promo</label>
                            <input
                              type="text"
                              value={promoCodeDraft}
                              onChange={(e) => setPromoCodeDraft(e.target.value.toUpperCase())}
                              maxLength={32}
                              className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-md"
                            />
                          </div>
                          <div className="w-20 space-y-1">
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
                              });
                              setFeedbackMsg('Paramètres promotionnels mis à jour.');
                            }}
                            className="px-3 py-1.5 text-xs font-medium bg-[#18181B] text-white rounded-md cursor-pointer"
                          >
                            Appliquer
                          </button>
                        </div>
                      )}

                      {mod.key === 'click_collect' && mod.enabled && (
                        <div className="pt-3 border-t border-[#E6E4DE] flex items-end gap-2">
                          <div className="flex-1 space-y-1">
                            <label className="text-[11px] text-[#71717A]">
                              Délai de préparation (heures)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={72}
                              value={pickupHoursDraft}
                              onChange={(e) => setPickupHoursDraft(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-md"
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
                            className="px-3 py-1.5 text-xs font-medium bg-[#18181B] text-white rounded-md cursor-pointer"
                          >
                            Appliquer
                          </button>
                        </div>
                      )}

                      <div className="pt-3 border-t border-[#E6E4DE] flex items-center justify-between">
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

          {/* SECTION 7: PAGES & BLOCKS CMS BUILDER */}
          {section === 'pages' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E6E4DE] rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#18181B]">
                      Assembleur de Pages & Blocs CMS
                    </h2>
                    <p className="text-xs text-[#71717A]">
                      Créez vos pages en brouillon, configurez les blocs et prévisualisez le rendu exact avant publication.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPreviewOpen((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        isPreviewOpen
                          ? 'bg-[#1B4332] text-white border-[#1B4332]'
                          : 'bg-white text-[#18181B] border-[#E6E4DE] hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <Eye className="w-4 h-4" />
                      {isPreviewOpen ? 'Fermer l’aperçu' : 'Prévisualisation en direct'}
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => void handleCreateDraftPage()}
                      className="px-3 py-2 text-xs font-semibold bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] disabled:opacity-50 cursor-pointer"
                    >
                      + Nouvelle page (brouillon)
                    </button>
                  </div>
                </div>

                {/* Page Selector Tabs sorted by order */}
                <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#E6E4DE]">
                  {sortedPages.map((pg) => (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => setActivePageId(pg.id)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        activePageId === pg.id
                          ? 'bg-[#1B4332] text-white'
                          : 'bg-[#FAF9F6] text-[#52525B] border border-[#E6E4DE] hover:text-[#18181B]'
                      }`}
                    >
                      {pg.isHomepage && <Home className="w-3.5 h-3.5" />}
                      <span>{pg.title}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                          activePageId === pg.id
                            ? 'bg-white/20 text-white'
                            : pg.published
                              ? 'bg-[#16A34A]/10 text-[#16A34A]'
                              : 'bg-[#D97706]/10 text-[#D97706]'
                        }`}
                      >
                        {pg.published ? 'Publiée' : 'Brouillon'}
                      </span>
                    </button>
                  ))}
                </div>

                {pageErrorMsg && (
                  <div className="p-3 bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg text-xs text-[#DC2626] flex items-center justify-between gap-2">
                    <span>{pageErrorMsg}</span>
                    <button type="button" onClick={() => setPageErrorMsg(null)}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {activeEditablePage && (
                  <div className="space-y-6 pt-2">
                    {/* Page Metadata & Lifecycle Controls */}
                    <div className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl p-5 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                        <div className="sm:col-span-4 space-y-1">
                          <label className="text-xs font-medium text-[#52525B]">
                            Titre de la page
                          </label>
                          <input
                            type="text"
                            value={editingPageTitle}
                            onChange={(e) => setEditingPageTitle(e.target.value)}
                            maxLength={100}
                            className="w-full px-3 py-2 text-sm bg-white border border-[#E6E4DE] rounded-lg"
                          />
                        </div>
                        <div className="sm:col-span-4 space-y-1">
                          <label className="text-xs font-medium text-[#52525B]">
                            Slug URL (/{sanitizeSlug(editingPageSlug || 'page')})
                          </label>
                          <input
                            type="text"
                            value={editingPageSlug}
                            onChange={(e) => setEditingPageSlug(e.target.value)}
                            maxLength={60}
                            className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-lg ${
                              slugHasConflict ? 'border-[#DC2626]' : 'border-[#E6E4DE]'
                            }`}
                          />
                        </div>
                        <div className="sm:col-span-2 space-y-1">
                          <label className="text-xs font-medium text-[#52525B]">
                            Ordre menu
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={1000}
                            value={editingPageOrder}
                            onChange={(e) => setEditingPageOrder(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E6E4DE] rounded-lg"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-center h-[38px]">
                          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#18181B] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editingPagePublished}
                              onChange={(e) => setEditingPagePublished(e.target.checked)}
                              className="rounded border-[#E6E4DE]"
                            />
                            Page publiée
                          </label>
                        </div>
                      </div>

                      {slugHasConflict && (
                        <p className="text-xs text-[#DC2626]">
                          Ce slug est déjà attribué à une autre page. Veuillez choisir un slug unique.
                        </p>
                      )}

                      <div className="pt-3 border-t border-[#E6E4DE] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {!activeEditablePage.isHomepage ? (
                            <button
                              type="button"
                              disabled={actionBusy !== null}
                              onClick={async () => {
                                setActionBusy('set-home');
                                try {
                                  await onSetHomepage(activeEditablePage.id);
                                  setEditingPagePublished(true);
                                  setFeedbackMsg(`« ${activeEditablePage.title} » est désormais la page d’accueil publiée.`);
                                } finally {
                                  setActionBusy(null);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E4DE] rounded-lg hover:bg-[#F1F0EC] cursor-pointer"
                            >
                              <Home className="w-3.5 h-3.5" />
                              Définir comme accueil
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B4332]/10 text-[#1B4332] rounded-lg">
                              <Home className="w-3.5 h-3.5" />
                              Page d’accueil active
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={actionBusy !== null}
                            onClick={async () => {
                              setActionBusy('dup-page');
                              try {
                                const newId = await onDuplicatePage(activeEditablePage);
                                setActivePageId(newId);
                                setFeedbackMsg(`Copie brouillon créée à partir de « ${activeEditablePage.title} ».`);
                              } finally {
                                setActionBusy(null);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E4DE] rounded-lg hover:bg-[#F1F0EC] cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Dupliquer (brouillon)
                          </button>

                          {activeEditablePage.published && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPageInStorefront(
                                  buildPagePath(
                                    activeEditablePage.slug,
                                    activeEditablePage.isHomepage,
                                  ),
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E4DE] rounded-lg hover:bg-[#F1F0EC] cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Ouvrir l’URL
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={activeEditablePage.isHomepage || actionBusy !== null}
                            title={
                              activeEditablePage.isHomepage
                                ? 'Définissez d’abord une autre page d’accueil avant de supprimer celle-ci.'
                                : 'Supprimer cette page'
                            }
                            onClick={() => setConfirmDeletePageId(activeEditablePage.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#DC2626] bg-white border border-[#E6E4DE] rounded-lg hover:bg-[#DC2626]/5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Supprimer
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={slugHasConflict || actionBusy !== null}
                          onClick={() => void handleSaveCurrentPage()}
                          className="px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 cursor-pointer"
                        >
                          {actionBusy === 'save-page' ? 'Enregistrement...' : 'Enregistrer la page'}
                        </button>
                      </div>

                      {confirmDeletePageId === activeEditablePage.id && (
                        <div className="p-3 bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <span className="text-xs text-[#DC2626]">
                            Confirmer la suppression définitive de la page « {activeEditablePage.title} » ?
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                setActionBusy('delete-page');
                                try {
                                  const deletedTitle = activeEditablePage.title;
                                  await onDeletePage(activeEditablePage.id);
                                  setConfirmDeletePageId(null);
                                  setFeedbackMsg(`Page « ${deletedTitle} » supprimée.`);
                                } catch (err) {
                                  setPageErrorMsg(
                                    err instanceof Error ? err.message : 'Suppression impossible.',
                                  );
                                } finally {
                                  setActionBusy(null);
                                }
                              }}
                              className="px-3 py-1.5 text-xs font-semibold bg-[#DC2626] text-white rounded-md cursor-pointer"
                            >
                              Confirmer la suppression
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePageId(null)}
                              className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E4DE] rounded-md cursor-pointer"
                            >
                              Annuler
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Embedded Live Preview (works on drafts & unsaved blocks) */}
                    {isPreviewOpen && (
                      <div className="border border-[#E6E4DE] rounded-xl overflow-hidden bg-[#FAF9F6]">
                        <div className="px-4 py-3 bg-white border-b border-[#E6E4DE] flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[#18181B]">
                              Prévisualisation en direct
                            </span>
                            <span className="font-mono text-[#71717A]">
                              /{sanitizeSlug(editingPageSlug || 'page')}
                            </span>
                            {!editingPagePublished && (
                              <span className="px-2 py-0.5 rounded bg-[#D97706]/10 text-[#D97706] font-medium">
                                Brouillon (non visible au public)
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg">
                            {(
                              [
                                { id: 'desktop', icon: Monitor, label: 'Bureau' },
                                { id: 'tablet', icon: Tablet, label: 'Tablette' },
                                { id: 'mobile', icon: Smartphone, label: 'Mobile' },
                              ] as const
                            ).map((vp) => {
                              const Icon = vp.icon;
                              return (
                                <button
                                  key={vp.id}
                                  type="button"
                                  onClick={() => setPreviewViewport(vp.id)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md cursor-pointer ${
                                    previewViewport === vp.id
                                      ? 'bg-white text-[#18181B] shadow-sm font-medium'
                                      : 'text-[#52525B]'
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5" />
                                  <span>{vp.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div className="p-4 overflow-x-auto flex justify-center">
                          <div
                            className={`bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl transition-all ${
                              previewViewport === 'mobile'
                                ? 'w-[375px]'
                                : previewViewport === 'tablet'
                                  ? 'w-[768px]'
                                  : 'w-full'
                            }`}
                          >
                            <PageRenderer
                              blocks={editingPageBlocks}
                              boutique={boutique}
                              products={products}
                              reviews={reviews}
                              pageSlug={editingPageSlug}
                              onlineOrderingEnabled={modules.online_ordering?.enabled ?? true}
                              stockBadgesEnabled={modules.stock_badges?.enabled ?? true}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Blocks Assembler */}
                    <div className="space-y-4">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-[#18181B]">
                          Blocs composant cette page ({editingPageBlocks.length})
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              'hero',
                              'richtext',
                              'productgrid',
                              'featuredproducts',
                              'testimonials',
                              'faq',
                              'openinghours',
                              'imagegallery',
                              'categorygrid',
                              'blogfeed',
                              'contactform',
                              'cta',
                              'image',
                              'map',
                            ] as BlockType[]
                          ).map((bt) => (
                            <button
                              key={bt}
                              type="button"
                              onClick={() => handleAddBlock(bt)}
                              className="px-2.5 py-1 text-xs font-medium bg-[#FAF9F6] border border-[#E6E4DE] rounded-md hover:bg-[#F1F0EC] text-[#52525B] hover:text-[#18181B] cursor-pointer"
                            >
                              + {bt}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-3">
                        {editingPageBlocks.length === 0 ? (
                          <div className="p-8 text-center bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl text-xs text-[#71717A]">
                            Aucun bloc sur cette page. Cliquez sur les boutons ci-dessus pour ajouter des blocs.
                          </div>
                        ) : (
                          editingPageBlocks.map((blk, idx) => (
                            <div
                              key={blk.id}
                              className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 text-xs">
                                  <span className="font-mono px-2 py-0.5 bg-white border border-[#E6E4DE] rounded text-[#1B4332] font-semibold">
                                    {blk.type}
                                  </span>
                                  <span className="font-medium text-[#18181B] truncate">
                                    {blk.title || 'Bloc sans titre'}
                                  </span>
                                  {blk.items && blk.items.length > 0 && (
                                    <span className="text-[11px] text-[#71717A]">
                                      ({blk.items.length} élément{blk.items.length > 1 ? 's' : ''})
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[#71717A] truncate max-w-xl">
                                  {blk.content || blk.subtitle || 'Bloc configuré'}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveBlock(idx, 'up')}
                                  className="p-1.5 border border-[#E6E4DE] bg-white rounded hover:bg-[#F1F0EC] disabled:opacity-30 cursor-pointer text-xs"
                                >
                                  Monter
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === editingPageBlocks.length - 1}
                                  onClick={() => handleMoveBlock(idx, 'down')}
                                  className="p-1.5 border border-[#E6E4DE] bg-white rounded hover:bg-[#F1F0EC] disabled:opacity-30 cursor-pointer text-xs"
                                >
                                  Descendre
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingBlockIndex(idx);
                                    setBlockTypeDraft(blk.type);
                                    setBlockTitleDraft(blk.title || '');
                                    setBlockSubtitleDraft(blk.subtitle || '');
                                    setBlockContentDraft(blk.content || '');
                                    setBlockButtonTextDraft(blk.buttonText || '');
                                    setBlockButtonUrlDraft(blk.buttonUrl || '');
                                    setBlockImageUrlDraft(blk.imageUrl || '');
                                    setBlockItemsDraft(
                                      blk.items ? blk.items.map((it) => ({ ...it })) : [],
                                    );
                                    setBlockSettingsDraft(
                                      blk.settings ? { ...blk.settings } : {},
                                    );
                                    setBlockModalOpen(true);
                                  }}
                                  className="px-3 py-1.5 text-xs font-medium border border-[#E6E4DE] bg-white rounded hover:bg-[#F1F0EC] cursor-pointer"
                                >
                                  Éditer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveBlock(idx)}
                                  className="p-1.5 text-[#DC2626] border border-[#E6E4DE] bg-white rounded hover:bg-[#DC2626]/10 cursor-pointer"
                                  aria-label="Supprimer le bloc"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Product Modal */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#E6E4DE] rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#E6E4DE] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#18181B]">
                {editingProduct ? 'Modifier l’article' : 'Nouvel article en vitrine'}
              </h2>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="p-1 text-[#71717A] hover:text-[#18181B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProductFormSubmit} className="p-6 space-y-4">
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

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">SKU</label>
                  <input
                    type="text"
                    required
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                    maxLength={40}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Catégorie</label>
                  <input
                    type="text"
                    required
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    maxLength={60}
                    className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Prix (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Coût (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formCostPrice}
                    onChange={(e) => setFormCostPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Stock</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formStock}
                    onChange={(e) => setFormStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Seuil</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formThreshold}
                    onChange={(e) => setFormThreshold(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#52525B]">
                  Visuel studio ou URL image
                </label>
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

              <div className="flex items-center gap-6 text-xs text-[#18181B]">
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
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E4DE] rounded-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-[#E6E4DE] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#18181B]">
                Mouvement de stock · {stockTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setStockTarget(null)}
                className="p-1 text-[#71717A] hover:text-[#18181B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleStockModalSubmit} className="p-6 space-y-4">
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

      {/* Block Edit Modal (including nested items & productgrid/featuredproducts settings) */}
      {blockModalOpen && editingBlockIndex !== null && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#E6E4DE] rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E4DE] pb-3">
              <h3 className="text-base font-semibold text-[#18181B]">
                Éditer le bloc [{blockTypeDraft}]
              </h3>
              <button type="button" onClick={() => setBlockModalOpen(false)}>
                <X className="w-5 h-5 text-[#71717A]" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Titre du bloc</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={blockTitleDraft}
                    onChange={(e) => setBlockTitleDraft(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Sous-titre / Sur-titre</label>
                  <input
                    type="text"
                    maxLength={240}
                    value={blockSubtitleDraft}
                    onChange={(e) => setBlockSubtitleDraft(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">Contenu / Description</label>
                <textarea
                  rows={3}
                  maxLength={5000}
                  value={blockContentDraft}
                  onChange={(e) => setBlockContentDraft(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Texte du bouton</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={blockButtonTextDraft}
                    onChange={(e) => setBlockButtonTextDraft(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#52525B]">Lien / URL bouton</label>
                  <input
                    type="text"
                    maxLength={500}
                    value={blockButtonUrlDraft}
                    onChange={(e) => setBlockButtonUrlDraft(e.target.value)}
                    placeholder="#collection, /catalog ou https://..."
                    className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                  />
                  {blockButtonUrlDraft.trim() !== '' && !isSafeUrl(blockButtonUrlDraft) && (
                    <p className="text-[11px] text-[#DC2626]">
                      URL refusée (utilisez /, #, https://, mailto: ou tel:).
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#52525B]">URL de l’image</label>
                <div className="flex flex-wrap gap-1.5">
                  {SHOP_TYPE_PRESETS[activeShopType].studioImages.map((opt) => (
                    <button
                      key={opt.url}
                      type="button"
                      onClick={() => setBlockImageUrlDraft(opt.url)}
                      className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                        blockImageUrlDraft === opt.url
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
                  maxLength={500}
                  value={blockImageUrlDraft}
                  onChange={(e) => setBlockImageUrlDraft(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
                {blockImageUrlDraft.trim() !== '' && !isSafeUrl(blockImageUrlDraft) && (
                  <p className="text-[11px] text-[#DC2626]">
                    URL d’image invalide ou non sécurisée.
                  </p>
                )}
              </div>

              {/* Product Grid / Featured Products Settings */}
              {(blockTypeDraft === 'productgrid' || blockTypeDraft === 'featuredproducts') && (
                <div className="p-4 bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl space-y-3">
                  <p className="text-xs font-semibold text-[#18181B]">
                    Options d’affichage catalogue
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <label className="inline-flex items-center gap-2 text-xs text-[#18181B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          blockSettingsDraft.onlyFeatured ??
                          blockTypeDraft === 'featuredproducts'
                        }
                        onChange={(e) =>
                          setBlockSettingsDraft((s) => ({
                            ...s,
                            onlyFeatured: e.target.checked,
                          }))
                        }
                        className="rounded border-[#E6E4DE]"
                      />
                      Articles « Signature » uniquement
                    </label>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#71717A]">Filtrer catégorie</label>
                      <select
                        value={blockSettingsDraft.categoryFilter || 'Tous'}
                        onChange={(e) =>
                          setBlockSettingsDraft((s) => ({
                            ...s,
                            categoryFilter: e.target.value,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E6E4DE] rounded-lg"
                      >
                        <option value="Tous">Toutes les catégories</option>
                        {Array.from(new Set(products.map((p) => p.category))).map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#71717A]">Nombre max d’articles</label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        placeholder="Illimité"
                        value={blockSettingsDraft.maxItems ?? ''}
                        onChange={(e) =>
                          setBlockSettingsDraft((s) => ({
                            ...s,
                            maxItems: e.target.value ? Math.max(1, Number(e.target.value)) : undefined,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E6E4DE] rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Nested Items Editor (FAQ, Testimonials, Opening Hours, Gallery, Category Grid, Blog) */}
              {['faq', 'testimonials', 'openinghours', 'imagegallery', 'categorygrid', 'blogfeed'].includes(
                blockTypeDraft,
              ) && (
                <div className="p-4 bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#18181B]">
                      Éléments du bloc ({blockItemsDraft.length})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setBlockItemsDraft((prev) => [
                          ...prev,
                          createEmptyBlockItem(blockTypeDraft),
                        ])
                      }
                      className="px-2.5 py-1 text-xs font-medium bg-[#18181B] text-white rounded-md cursor-pointer"
                    >
                      + Ajouter un élément
                    </button>
                  </div>

                  {blockItemsDraft.length === 0 ? (
                    <p className="text-xs text-[#71717A] text-center py-3">
                      Aucun élément configuré.
                    </p>
                  ) : (
                    <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                      {blockItemsDraft.map((item, itemIdx) => (
                        <div
                          key={item.id}
                          className="p-3 bg-white border border-[#E6E4DE] rounded-lg space-y-2"
                        >
                          <div className="flex items-center justify-between text-[11px] text-[#71717A]">
                            <span>Élément #{itemIdx + 1}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setBlockItemsDraft((prev) =>
                                  prev.filter((_, i) => i !== itemIdx),
                                )
                              }
                              className="text-[#DC2626] hover:underline cursor-pointer"
                            >
                              Supprimer
                            </button>
                          </div>

                          {blockTypeDraft === 'faq' && (
                            <div className="space-y-2">
                              <input
                                type="text"
                                placeholder="Question"
                                value={item.question || ''}
                                onChange={(e) =>
                                  setBlockItemsDraft((prev) =>
                                    prev.map((it, i) =>
                                      i === itemIdx
                                        ? { ...it, question: e.target.value }
                                        : it,
                                    ),
                                  )
                                }
                                className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                              />
                              <textarea
                                rows={2}
                                placeholder="Réponse"
                                value={item.answer || ''}
                                onChange={(e) =>
                                  setBlockItemsDraft((prev) =>
                                    prev.map((it, i) =>
                                      i === itemIdx
                                        ? { ...it, answer: e.target.value }
                                        : it,
                                    ),
                                  )
                                }
                                className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded resize-none"
                              />
                            </div>
                          )}

                          {blockTypeDraft === 'testimonials' && (
                            <div className="space-y-2">
                              <div className="grid grid-cols-3 gap-2">
                                <input
                                  type="text"
                                  placeholder="Auteur"
                                  value={item.author || item.title || ''}
                                  onChange={(e) =>
                                    setBlockItemsDraft((prev) =>
                                      prev.map((it, i) =>
                                        i === itemIdx
                                          ? {
                                              ...it,
                                              author: e.target.value,
                                              title: e.target.value,
                                            }
                                          : it,
                                      ),
                                    )
                                  }
                                  className="col-span-2 px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                                />
                                <select
                                  value={item.rating || 5}
                                  onChange={(e) =>
                                    setBlockItemsDraft((prev) =>
                                      prev.map((it, i) =>
                                        i === itemIdx
                                          ? { ...it, rating: Number(e.target.value) }
                                          : it,
                                      ),
                                    )
                                  }
                                  className="px-2 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                                >
                                  {[5, 4, 3, 2, 1].map((n) => (
                                    <option key={n} value={n}>
                                      {n}/5 ★
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <textarea
                                rows={2}
                                placeholder="Commentaire"
                                value={item.description || ''}
                                onChange={(e) =>
                                  setBlockItemsDraft((prev) =>
                                    prev.map((it, i) =>
                                      i === itemIdx
                                        ? { ...it, description: e.target.value }
                                        : it,
                                    ),
                                  )
                                }
                                className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded resize-none"
                              />
                            </div>
                          )}

                          {blockTypeDraft === 'openinghours' && (
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                placeholder="Jour (ex. Mardi - Samedi)"
                                value={item.title || ''}
                                onChange={(e) =>
                                  setBlockItemsDraft((prev) =>
                                    prev.map((it, i) =>
                                      i === itemIdx
                                        ? { ...it, title: e.target.value }
                                        : it,
                                    ),
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                              />
                              <input
                                type="text"
                                placeholder="Plage horaire (ex. 09:00 - 19:00)"
                                value={item.description || ''}
                                onChange={(e) =>
                                  setBlockItemsDraft((prev) =>
                                    prev.map((it, i) =>
                                      i === itemIdx
                                        ? { ...it, description: e.target.value }
                                        : it,
                                    ),
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                              />
                            </div>
                          )}

                          {['imagegallery', 'categorygrid', 'blogfeed'].includes(
                            blockTypeDraft,
                          ) && (
                            <div className="space-y-2">
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  placeholder="Titre"
                                  value={item.title || ''}
                                  onChange={(e) =>
                                    setBlockItemsDraft((prev) =>
                                      prev.map((it, i) =>
                                        i === itemIdx
                                          ? { ...it, title: e.target.value }
                                          : it,
                                      ),
                                    )
                                  }
                                  className="px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                                />
                                <input
                                  type="text"
                                  placeholder={
                                    blockTypeDraft === 'imagegallery'
                                      ? 'URL image'
                                      : 'Sous-titre / Date'
                                  }
                                  value={
                                    blockTypeDraft === 'imagegallery'
                                      ? item.imageUrl || ''
                                      : item.subtitle || ''
                                  }
                                  onChange={(e) =>
                                    setBlockItemsDraft((prev) =>
                                      prev.map((it, i) =>
                                        i === itemIdx
                                          ? blockTypeDraft === 'imagegallery'
                                            ? { ...it, imageUrl: e.target.value }
                                            : { ...it, subtitle: e.target.value }
                                          : it,
                                      ),
                                    )
                                  }
                                  className="px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                                />
                              </div>
                              <input
                                type="text"
                                placeholder="Description"
                                value={item.description || ''}
                                onChange={(e) =>
                                  setBlockItemsDraft((prev) =>
                                    prev.map((it, i) =>
                                      i === itemIdx
                                        ? { ...it, description: e.target.value }
                                        : it,
                                    ),
                                  )
                                }
                                className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#E6E4DE] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBlockModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-[#E6E4DE] rounded-lg"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  const copy = [...editingPageBlocks];
                  copy[editingBlockIndex] = {
                    ...copy[editingBlockIndex],
                    title: blockTitleDraft,
                    subtitle: blockSubtitleDraft,
                    content: blockContentDraft,
                    buttonText: blockButtonTextDraft,
                    buttonUrl: blockButtonUrlDraft.trim()
                      ? sanitizeSafeUrl(blockButtonUrlDraft, '#collection')
                      : '',
                    imageUrl: blockImageUrlDraft.trim()
                      ? sanitizeSafeUrl(blockImageUrlDraft, '')
                      : '',
                    items: blockItemsDraft,
                    settings: blockSettingsDraft,
                  };
                  setEditingPageBlocks(copy);
                  setBlockModalOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] cursor-pointer"
              >
                Appliquer les modifications
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
