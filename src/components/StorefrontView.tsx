import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Store,
  Tag,
  X,
} from 'lucide-react';
import {
  BoutiqueConfig,
  CartItem,
  DeliveryMode,
  ModuleKey,
  Order,
  Page,
  ProductReview,
  ShopModule,
  ShopType,
  StorefrontProduct,
} from '../types';
import {
  formatCurrency,
  sanitizeText,
  SHOP_TYPE_LIST,
  SHOP_TYPE_PRESETS,
} from '../data/seedData';
import {
  buildPagePath,
  getMaxOrderableQty,
  getProductAvailability,
  getPublicProductStock,
  isProductOrderable,
  resolveStorefrontPage,
} from '../utils/cms';
import { ProductImage } from './ProductImage';
import { PageRenderer } from './PageRenderer';

interface StorefrontViewProps {
  boutique: BoutiqueConfig;
  shopType: ShopType;
  products: StorefrontProduct[];
  pages: Page[];
  routeSlug: string | null;
  modules: Record<ModuleKey, ShopModule>;
  reviews: ProductReview[];
  isPersistedStore: boolean;
  onSelectPreviewShopType?: (shopType: ShopType) => void;
  onNavigate: (path: string) => void;
  onOpenOwnerPortal: () => void;
  onPlaceOrder: (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    deliveryMode: DeliveryMode;
    shippingAddress: string;
    promoCodeApplied: string;
    discountAmount: number;
    subtotal: number;
    total: number;
    items: CartItem[];
  }) => Promise<Order>;
  onSubmitReview: (payload: {
    productId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
}

export function StorefrontView({
  boutique,
  shopType,
  products,
  pages,
  routeSlug,
  modules,
  reviews,
  isPersistedStore,
  onSelectPreviewShopType,
  onNavigate,
  onOpenOwnerPortal,
  onPlaceOrder,
  onSubmitReview,
}: StorefrontViewProps) {
  const preset = SHOP_TYPE_PRESETS[shopType];
  const pageResolution = useMemo(
    () => resolveStorefrontPage(pages, routeSlug),
    [pages, routeSlug],
  );
  const publishedPages = pageResolution.publishedPages;
  const activePage = pageResolution.page;
  const isNotFoundPage = Boolean(routeSlug) && pageResolution.isNotFound;
  const [selectedCategory, setSelectedCategory] = useState<string>('Tous');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<StorefrontProduct | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; pct: number } | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
  const [promoDismissed, setPromoDismissed] = useState(false);

  // Checkout state
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('delivery');
  const [shippingAddress, setShippingAddress] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  // Review state
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  const onlineOrderingEnabled = modules.online_ordering?.enabled ?? false;
  const stockBadgesEnabled = modules.stock_badges?.enabled ?? false;
  const promotionsEnabled = modules.promotions?.enabled ?? false;
  const clickCollectEnabled = modules.click_collect?.enabled ?? false;
  const reviewsEnabled = modules.reviews?.enabled ?? false;

  const activeProducts = useMemo(
    () => products.filter((p) => p.active),
    [products],
  );

  const categories = useMemo(() => {
    const set = new Set<string>(activeProducts.map((p) => p.category));
    return ['Tous', ...Array.from(set)];
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const matchesCat =
        selectedCategory === 'Tous' || p.category === selectedCategory;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [activeProducts, selectedCategory, searchQuery]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart],
  );

  const discountAmount = useMemo(() => {
    if (!promotionsEnabled || !appliedPromo) return 0;
    return Number(((subtotal * appliedPromo.pct) / 100).toFixed(2));
  }, [promotionsEnabled, appliedPromo, subtotal]);

  const finalTotal = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));

  const handleAddToCart = (product: StorefrontProduct) => {
    const maxQty = getMaxOrderableQty(product);
    if (!onlineOrderingEnabled || maxQty <= 0) return;
    setConfirmedOrder(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(maxQty, existing.quantity + 1);
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: nextQty } : i,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    setIsCartOpen(true);
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const maxQty = Math.max(1, getMaxOrderableQty(item.product));
          const nextQty = Math.min(maxQty, item.quantity + delta);
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0),
    );
  };

  const handleApplyPromo = () => {
    const configuredCode = (modules.promotions?.promoCode || '').trim().toUpperCase();
    const configuredPct = modules.promotions?.promoDiscountPct || 0;
    const entered = promoInput.trim().toUpperCase();
    if (!entered) {
      setPromoFeedback('Saisissez un code promotionnel.');
      return;
    }
    if (configuredCode && entered === configuredCode && configuredPct > 0) {
      setAppliedPromo({ code: configuredCode, pct: configuredPct });
      setPromoFeedback(`Remise de ${configuredPct}% appliquée (${configuredCode}).`);
    } else {
      setAppliedPromo(null);
      setPromoFeedback('Code promotionnel invalide ou expiré.');
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError(null);
    if (cart.length === 0) return;

    const cleanName = sanitizeText(customerName, 100);
    const cleanEmail = sanitizeText(customerEmail, 120);
    const cleanPhone = sanitizeText(customerPhone, 32);
    const cleanAddr =
      deliveryMode === 'click_collect'
        ? `Retrait boutique — ${boutique.city}`
        : sanitizeText(shippingAddress, 250);

    if (cleanName.length < 2 || cleanEmail.length < 5 || cleanPhone.length < 6) {
      setOrderError('Veuillez renseigner votre nom, e-mail et téléphone.');
      return;
    }
    if (deliveryMode === 'delivery' && cleanAddr.length < 5) {
      setOrderError('Veuillez indiquer une adresse de livraison complète.');
      return;
    }

    setIsSubmittingOrder(true);
    try {
      const created = await onPlaceOrder({
        customerName: cleanName,
        customerEmail: cleanEmail,
        customerPhone: cleanPhone,
        deliveryMode: clickCollectEnabled ? deliveryMode : 'delivery',
        shippingAddress: cleanAddr,
        promoCodeApplied: appliedPromo ? appliedPromo.code : '',
        discountAmount,
        subtotal,
        total: finalTotal,
        items: cart,
      });
      setConfirmedOrder(created);
      setCart([]);
      setAppliedPromo(null);
      setPromoInput('');
      setPromoFeedback(null);
    } catch (err) {
      setOrderError(
        err instanceof Error
          ? err.message
          : 'Impossible de valider la commande pour le moment.',
      );
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const productReviews = useMemo(() => {
    if (!selectedProduct) return [];
    return reviews.filter((r) => r.productId === selectedProduct.id);
  }, [reviews, selectedProduct]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    const author = sanitizeText(reviewAuthor, 80);
    const comment = sanitizeText(reviewComment, 500);
    if (author.length < 2 || comment.length < 3) {
      setReviewFeedback('Merci d’indiquer votre nom et un commentaire.');
      return;
    }
    setIsSubmittingReview(true);
    setReviewFeedback(null);
    try {
      await onSubmitReview({
        productId: selectedProduct.id,
        authorName: author,
        rating: reviewRating,
        comment,
      });
      setReviewAuthor('');
      setReviewComment('');
      setReviewRating(5);
      setReviewFeedback('Avis publié sur la fiche produit.');
    } catch (err) {
      setReviewFeedback(
        err instanceof Error ? err.message : 'Envoi de l’avis impossible.',
      );
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const renderStockLine = (product: StorefrontProduct) => {
    if (!stockBadgesEnabled) return null;
    const availability = getProductAvailability(product);
    const exactStock = getPublicProductStock(product);
    if (availability === 'out_of_stock') {
      return (
        <span className="text-xs font-medium text-[#DC2626]">
          Rupture de stock
        </span>
      );
    }
    if (availability === 'low_stock') {
      return (
        <span className="text-xs font-medium text-[#D97706] tabular-nums">
          {typeof exactStock === 'number'
            ? `Dernières pièces · ${exactStock} en stock`
            : 'Dernières pièces'}
        </span>
      );
    }
    return (
      <span className="text-xs font-medium text-[#16A34A] tabular-nums">
        {typeof exactStock === 'number'
          ? `En stock · ${exactStock} disponibles`
          : 'En stock'}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#18181B] flex flex-col">
      {/* Optional slim promotional bar controlled by the Promotions module */}
      {promotionsEnabled && !promoDismissed && modules.promotions?.promoCode && (
        <div className="h-9 bg-[#1B4332] text-[#FAF9F6] px-4 flex items-center justify-center relative text-xs">
          <p className="truncate">
            Offre privilège : -{modules.promotions.promoDiscountPct || 10}% sur la commande avec le code{' '}
            <span className="font-mono font-semibold tracking-wide">
              {modules.promotions.promoCode}
            </span>
          </p>
          <button
            type="button"
            onClick={() => setPromoDismissed(true)}
            aria-label="Fermer le bandeau promotionnel"
            className="absolute right-4 p-1 text-[#FAF9F6]/80 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E6E4DE]">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="font-serif text-2xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0"
          >
            {boutique.name}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52525B]">
            {publishedPages.map((pg) => {
              const targetPath = buildPagePath(pg.slug, pg.isHomepage);
              const isCurrent = !isNotFoundPage && activePage?.id === pg.id;
              return (
                <a
                  key={pg.id}
                  href={targetPath}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(targetPath);
                  }}
                  className={`hover:text-[#18181B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent ? 'text-[#18181B] font-semibold underline' : ''
                  }`}
                >
                  {pg.title}
                </a>
              );
            })}
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onOpenOwnerPortal();
              }}
              className="hover:text-[#18181B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Espace Propriétaire
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {onlineOrderingEnabled ? (
              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span className="tabular-nums">Panier ({cartCount})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenOwnerPortal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Store className="w-4 h-4" />
                <span>Gérer la boutique</span>
              </button>
            )}
          </div>
        </div>
        {publishedPages.length > 1 && (
          <div className="md:hidden border-t border-[#E6E4DE] px-6 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-[#52525B]">
            {publishedPages.map((pg) => {
              const targetPath = buildPagePath(pg.slug, pg.isHomepage);
              const isCurrent = !isNotFoundPage && activePage?.id === pg.id;
              return (
                <a
                  key={pg.id}
                  href={targetPath}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(targetPath);
                  }}
                  className={`whitespace-nowrap shrink-0 ${
                    isCurrent ? 'text-[#18181B] font-semibold underline underline-offset-4' : ''
                  }`}
                >
                  {pg.title}
                </a>
              );
            })}
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {isNotFoundPage ? (
          <section className="max-w-[720px] mx-auto px-6 py-20">
            <div className="bg-white border border-[#E6E4DE] rounded-xl p-10 text-center space-y-5">
              <p className="text-xs font-mono uppercase tracking-wider text-[#71717A]">
                404 · /{routeSlug}
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#18181B]">
                {pageResolution.requestedUnpublished
                  ? 'Cette page est en cours de préparation'
                  : 'Page introuvable'}
              </h1>
              <p className="text-sm text-[#52525B] leading-relaxed">
                {pageResolution.requestedUnpublished
                  ? 'Cette page est actuellement en brouillon et n’est pas encore publiée au public.'
                  : 'L’adresse demandée ne correspond à aucune page publiée sur ce site.'}
              </p>
              <div className="pt-2">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/');
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] transition-colors"
                >
                  Retourner à l’accueil
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </section>
        ) : activePage?.blocks && activePage.blocks.length > 0 ? (
          <div className="space-y-6">
            {!isPersistedStore && onSelectPreviewShopType && (
              <div className="max-w-[1280px] mx-auto px-6 pt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6E4DE]">
                  <span className="text-xs text-[#71717A]">
                    Explorer les modèles de boutique par métier :
                  </span>
                  <div className="flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg overflow-x-auto">
                    {SHOP_TYPE_LIST.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectPreviewShopType(item.id);
                          setSelectedCategory('Tous');
                          setSearchQuery('');
                          setCart([]);
                          setAppliedPromo(null);
                          setConfirmedOrder(null);
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          shopType === item.id
                            ? 'bg-white text-[#18181B] shadow-sm'
                            : 'text-[#52525B] hover:text-[#18181B]'
                        }`}
                      >
                        {item.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <PageRenderer
              blocks={activePage.blocks}
              boutique={boutique}
              products={activeProducts}
              reviews={reviews}
              pageSlug={activePage.slug}
              onlineOrderingEnabled={onlineOrderingEnabled}
              stockBadgesEnabled={stockBadgesEnabled}
              onNavigatePath={onNavigate}
              onAddToCart={handleAddToCart}
              onSelectProduct={setSelectedProduct}
            />
          </div>
        ) : (
          <>
            {!isPersistedStore && onSelectPreviewShopType && (
              <div className="max-w-[1280px] mx-auto px-6 pt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6E4DE]">
                  <span className="text-xs text-[#71717A]">
                    Explorer les modèles de boutique par métier :
                  </span>
                  <div className="flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg overflow-x-auto">
                    {SHOP_TYPE_LIST.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectPreviewShopType(item.id);
                          setSelectedCategory('Tous');
                          setSearchQuery('');
                          setCart([]);
                          setAppliedPromo(null);
                          setConfirmedOrder(null);
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          shopType === item.id
                            ? 'bg-white text-[#18181B] shadow-sm'
                            : 'text-[#52525B] hover:text-[#18181B]'
                        }`}
                      >
                        {item.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

          <section className="max-w-[1280px] mx-auto px-6 py-10 lg:py-14 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-10">
              <div className="space-y-5">
                <p className="text-xs font-medium text-[#71717A]">
                  {boutique.city} · {preset.label}
                </p>
                <h1 className="font-serif text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[#18181B] text-balance">
                  {preset.heroHeadline}
                </h1>
                <p className="text-[15px] leading-relaxed text-[#52525B] max-w-[46ch]">
                  {boutique.tagline}
                </p>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E6E4DE] flex flex-wrap items-center justify-between gap-4">
                <a
                  href="#collection"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] transition-colors whitespace-nowrap"
                >
                  Explorer la collection
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={onOpenOwnerPortal}
                  className="text-xs font-medium text-[#52525B] hover:text-[#18181B] underline underline-offset-4 whitespace-nowrap cursor-pointer"
                >
                  Accès propriétaire & modules
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 min-h-[320px] lg:min-h-[440px] rounded-xl overflow-hidden border border-[#E6E4DE] bg-[#F1F0EC]">
              <ProductImage
                src={preset.heroImageUrl}
                alt={`Vitrine de ${boutique.name}`}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* Featured Collection Grid */}
        <section id="collection" className="max-w-[1280px] mx-auto px-6 py-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E6E4DE]">
            <div>
              <p className="text-xs text-[#71717A] mb-1">
                Catalogue · {filteredProducts.length} référence
                {filteredProducts.length > 1 ? 's' : ''}
              </p>
              <h2 className="font-serif text-3xl font-semibold text-[#18181B]">
                Collection choisie
              </h2>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un article, SKU..."
                  className="pl-9 pr-4 py-2 text-sm bg-white border border-[#E6E4DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332] w-full sm:w-64"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg overflow-x-auto">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-white text-[#18181B] shadow-sm'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="py-16 text-center bg-white border border-[#E6E4DE] rounded-xl mt-8 p-8">
              <p className="text-base font-medium text-[#18181B]">
                Aucun article ne correspond à votre recherche.
              </p>
              <p className="text-sm text-[#71717A] mt-1">
                Réinitialisez les filtres pour consulter l’ensemble de la vitrine.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('Tous');
                  setSearchQuery('');
                }}
                className="mt-4 px-4 py-2 text-xs font-medium bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] transition-colors"
              >
                Tout afficher
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mt-8">
              {filteredProducts.map((product) => (
                <article
                  key={product.id}
                  className="group bg-white border border-[#E6E4DE] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(product)}
                    className="aspect-[4/3] w-full bg-[#F1F0EC] overflow-hidden text-left cursor-pointer"
                  >
                    <ProductImage
                      src={product.imageUrl}
                      alt={product.name}
                      category={product.category}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#71717A]">
                        <span>
                          {product.category} · <span className="font-mono">{product.sku}</span>
                        </span>
                        {product.featured && (
                          <span className="text-[#9A6B2F] font-medium">Pièce signature</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedProduct(product)}
                        className="mt-2 text-left block w-full cursor-pointer"
                      >
                        <h3 className="text-base font-semibold text-[#18181B] group-hover:text-[#1B4332] transition-colors">
                          {product.name}
                        </h3>
                      </button>

                      <p className="mt-1.5 text-sm text-[#52525B] line-clamp-2 leading-relaxed">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#E6E4DE] space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-[15px] font-semibold text-[#18181B] tabular-nums">
                          {formatCurrency(product.price)}
                        </span>
                        {renderStockLine(product)}
                      </div>

                      {onlineOrderingEnabled ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!isProductOrderable(product)}
                            onClick={() => handleAddToCart(product)}
                            className="flex-1 px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:bg-[#E4E4E7] disabled:text-[#71717A] disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {isProductOrderable(product) ? 'Ajouter au panier' : 'Indisponible'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedProduct(product)}
                            className="px-3 py-2 text-xs font-medium text-[#18181B] border border-[#E6E4DE] rounded-lg hover:bg-[#F1F0EC] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Détails
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(product)}
                          className="w-full px-4 py-2 text-xs font-medium text-[#18181B] border border-[#E6E4DE] rounded-lg hover:bg-[#F1F0EC] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Consulter la fiche vitrine
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Atelier & Modular Services Overview */}
        <section id="atelier" className="max-w-[1280px] mx-auto px-6 py-14">
          <div
            id="modules-actifs"
            className="bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs text-[#71717A]">Architecture modulaire</p>
              <h2 className="font-serif text-3xl font-semibold text-[#18181B]">
                Services activés sur cette vitrine
              </h2>
              <p className="text-sm text-[#52525B] leading-relaxed">
                Chaque fonctionnalité de la boutique est pilotée indépendamment depuis
                l’Espace Propriétaire : passez d’une vitrine pure à une boutique e-commerce
                complète en un clic.
              </p>
              <button
                type="button"
                onClick={onOpenOwnerPortal}
                className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-[#1B4332] hover:underline underline-offset-4 cursor-pointer"
              >
                Configurer les modules
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
              {[
                {
                  title: 'Commande en ligne',
                  active: onlineOrderingEnabled,
                  desc: onlineOrderingEnabled
                    ? 'Panier et tunnel de paiement actifs sur la vitrine.'
                    : 'Vitrine en mode présentation uniquement.',
                },
                {
                  title: 'Click & Collect',
                  active: clickCollectEnabled && onlineOrderingEnabled,
                  desc:
                    clickCollectEnabled && onlineOrderingEnabled
                      ? `Retrait gratuit sous ${modules.click_collect?.pickupDelayHours ?? 2}h à l’atelier.`
                      : 'Retrait en boutique désactivé.',
                },
                {
                  title: 'Disponibilité temps réel',
                  active: stockBadgesEnabled,
                  desc: stockBadgesEnabled
                    ? 'Quantités en stock visibles sur chaque article.'
                    : 'Niveaux de stock masqués aux visiteurs.',
                },
                {
                  title: 'Avis clients vérifiés',
                  active: reviewsEnabled,
                  desc: reviewsEnabled
                    ? 'Notes et commentaires publiés sur les fiches produits.'
                    : 'Section d’avis désactivée.',
                },
              ].map((svc) => (
                <div
                  key={svc.title}
                  className="pb-4 border-b border-[#E6E4DE] flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#18181B]">
                      {svc.title}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        svc.active ? 'text-[#16A34A]' : 'text-[#71717A]'
                      }`}
                    >
                      {svc.active ? 'Actif' : 'Inactif'}
                    </span>
                  </div>
                  <p className="text-xs text-[#52525B] leading-relaxed">{svc.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        </>
      )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-[#E6E4DE] bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#71717A]">
          <div className="flex items-center gap-3">
            <span className="font-serif text-base font-semibold text-[#18181B]">
              {boutique.name}
            </span>
            <span>·</span>
            <span>{boutique.city}</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            {publishedPages.map((pg) => {
              const targetPath = buildPagePath(pg.slug, pg.isHomepage);
              return (
                <a
                  key={pg.id}
                  href={targetPath}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(targetPath);
                  }}
                  className="hover:text-[#18181B]"
                >
                  {pg.title}
                </a>
              );
            })}
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onOpenOwnerPortal();
              }}
              className="hover:text-[#18181B]"
            >
              Espace Propriétaire
            </a>
          </div>
        </div>
      </footer>

      {/* Product Detail Modal (PDP) */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E6E4DE] rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E4DE]">
              <span className="text-xs text-[#71717A]">
                {selectedProduct.category} ·{' '}
                <span className="font-mono">{selectedProduct.sku}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedProduct(null);
                  setReviewFeedback(null);
                }}
                aria-label="Fermer la fiche produit"
                className="p-1.5 text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-[#F1F0EC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 p-6 lg:p-8">
              <div className="aspect-[4/3] bg-[#F1F0EC] rounded-lg overflow-hidden border border-[#E6E4DE]">
                <ProductImage
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.name}
                  category={selectedProduct.category}
                />
              </div>

              <div className="flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <h2 className="font-serif text-3xl font-semibold text-[#18181B]">
                    {selectedProduct.name}
                  </h2>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
                      {formatCurrency(selectedProduct.price)}
                    </span>
                    {renderStockLine(selectedProduct)}
                  </div>
                  <p className="text-sm text-[#52525B] leading-relaxed">
                    {selectedProduct.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#E6E4DE] space-y-3">
                  {onlineOrderingEnabled ? (
                    <button
                      type="button"
                      disabled={!isProductOrderable(selectedProduct)}
                      onClick={() => {
                        handleAddToCart(selectedProduct);
                        setSelectedProduct(null);
                      }}
                      className="w-full py-3 px-4 text-sm font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:bg-[#E4E4E7] disabled:text-[#71717A] transition-colors cursor-pointer"
                    >
                      {isProductOrderable(selectedProduct)
                        ? 'Ajouter au panier'
                        : 'Actuellement en rupture'}
                    </button>
                  ) : (
                    <div className="p-3 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg text-xs text-[#52525B] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#1B4332] shrink-0" />
                      <span>
                        Pièce exposée en vitrine — disponible {preset.pickupPlaceText} ({boutique.city}).
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Verified Reviews Section (when Reviews module enabled) */}
            {reviewsEnabled && (
              <div className="px-6 lg:px-8 pb-8 pt-6 border-t border-[#E6E4DE] space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-[#18181B]">
                    Avis clients ({productReviews.length})
                  </h3>
                  {productReviews.length > 0 && (
                    <span className="text-xs font-mono text-[#52525B] tabular-nums">
                      Note moyenne :{' '}
                      {(
                        productReviews.reduce((s, r) => s + r.rating, 0) /
                        productReviews.length
                      ).toFixed(1)}{' '}
                      / 5
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    {productReviews.length === 0 ? (
                      <p className="text-sm text-[#71717A]">
                        Soyez le premier client à partager votre avis sur cette pièce.
                      </p>
                    ) : (
                      productReviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="pb-3 border-b border-[#E6E4DE] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-[#18181B] flex items-center gap-2">
                              {rev.authorName}
                              {rev.isDemo && (
                                <span className="text-[10px] font-normal px-1.5 py-0.5 rounded bg-[#F1F0EC] text-[#71717A]">
                                  Démo
                                </span>
                              )}
                              {rev.verifiedPurchase && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#1B4332]/10 text-[#1B4332]">
                                  Achat vérifié
                                </span>
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-mono text-[#9A6B2F]">
                              <Star className="w-3.5 h-3.5 fill-[#9A6B2F]" />
                              {rev.rating}/5
                            </span>
                          </div>
                          <p className="text-xs text-[#52525B] leading-relaxed">
                            {rev.comment}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={handleReviewSubmit}
                    className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg p-4 space-y-3"
                  >
                    <p className="text-xs font-semibold text-[#18181B]">
                      Publier un avis
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={reviewAuthor}
                        onChange={(e) => setReviewAuthor(e.target.value)}
                        placeholder="Votre prénom"
                        maxLength={80}
                        className="px-3 py-2 text-xs bg-white border border-[#E6E4DE] rounded-lg"
                      />
                      <select
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="px-3 py-2 text-xs bg-white border border-[#E6E4DE] rounded-lg"
                      >
                        <option value={5}>5 / 5 — Excellent</option>
                        <option value={4}>4 / 5 — Très bien</option>
                        <option value={3}>3 / 5 — Satisfaisant</option>
                        <option value={2}>2 / 5 — Moyen</option>
                        <option value={1}>1 / 5 — Décevant</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Votre ressenti sur la matière, les finitions..."
                      maxLength={500}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E6E4DE] rounded-lg resize-none"
                    />
                    {reviewFeedback && (
                      <p className="text-xs text-[#1B4332]">{reviewFeedback}</p>
                    )}
                    <button
                      type="submit"
                      disabled={isSubmittingReview}
                      className="px-4 py-2 text-xs font-semibold bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmittingReview ? 'Envoi...' : 'Publier l’avis'}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Cart & Checkout Drawer */}
      {isCartOpen && onlineOrderingEnabled && (
        <div className="fixed inset-0 z-50 bg-black/45 flex justify-end">
          <div className="w-full max-w-md bg-white h-full border-l border-[#E6E4DE] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E6E4DE] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#18181B]">
                Panier & Commande en ligne
              </h2>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Fermer le panier"
                className="p-1.5 text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-[#F1F0EC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {confirmedOrder ? (
                <div className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2 text-[#16A34A]">
                    <Check className="w-5 h-5" />
                    <span className="text-sm font-semibold">
                      Commande {confirmedOrder.orderNumber} confirmée
                    </span>
                  </div>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    Merci {confirmedOrder.customerName}. Votre commande est enregistrée en
                    préparation.
                    {!isPersistedStore &&
                      ' (Mode aperçu local : connectez votre compte Google dans l’Espace Propriétaire pour synchroniser en base.)'}
                  </p>
                  <div className="pt-3 border-t border-[#E6E4DE] space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#71717A]">Articles</span>
                      <span className="text-[#18181B] text-right">
                        {confirmedOrder.itemsSummary}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#71717A]">Mode</span>
                      <span className="text-[#18181B]">
                        {confirmedOrder.deliveryMode === 'click_collect'
                          ? 'Click & Collect'
                          : 'Livraison'}
                      </span>
                    </div>
                    <div className="flex justify-between font-semibold pt-2 border-t border-[#E6E4DE]">
                      <span>Total réglé</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(confirmedOrder.total)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedOrder(null);
                      setIsCartOpen(false);
                    }}
                    className="w-full py-2.5 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326]"
                  >
                    Continuer la visite
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <ShoppingBag className="w-8 h-8 text-[#71717A] mx-auto stroke-[1.5]" />
                  <p className="text-sm font-medium text-[#18181B]">
                    Votre panier est vide
                  </p>
                  <p className="text-xs text-[#71717A]">
                    Ajoutez des articles depuis la collection pour passer commande.
                  </p>
                </div>
              ) : (
                <>
                  {/* Line items */}
                  <div className="space-y-4">
                    {cart.map((item) => (
                      <div
                        key={item.product.id}
                        className="flex items-center gap-4 pb-4 border-b border-[#E6E4DE]"
                      >
                        <div className="w-16 h-16 bg-[#F1F0EC] rounded-lg overflow-hidden shrink-0 border border-[#E6E4DE]">
                          <ProductImage
                            src={item.product.imageUrl}
                            alt={item.product.name}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-[#18181B] truncate">
                            {item.product.name}
                          </p>
                          <p className="text-xs font-mono text-[#71717A] tabular-nums">
                            {formatCurrency(item.product.price)}
                          </p>
                          <div className="mt-2 inline-flex items-center border border-[#E6E4DE] rounded-md">
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.product.id, -1)}
                              className="p-1.5 text-[#52525B] hover:text-[#18181B]"
                              aria-label="Diminuer la quantité"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2.5 text-xs font-mono tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= Math.max(1, getMaxOrderableQty(item.product))}
                              onClick={() => handleUpdateQty(item.product.id, 1)}
                              className="p-1.5 text-[#52525B] hover:text-[#18181B] disabled:opacity-40"
                              aria-label="Augmenter la quantité"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <span className="text-sm font-mono font-semibold tabular-nums">
                          {formatCurrency(item.product.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Promo Code (if Promotions module enabled) */}
                  {promotionsEnabled && (
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-[#52525B] flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5" />
                        Code promotionnel
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value)}
                          placeholder={modules.promotions?.promoCode || 'CODE'}
                          className="flex-1 px-3 py-2 text-xs font-mono uppercase bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={handleApplyPromo}
                          className="px-3 py-2 text-xs font-medium bg-[#18181B] text-white rounded-lg hover:bg-[#27272A]"
                        >
                          Appliquer
                        </button>
                      </div>
                      {promoFeedback && (
                        <p className="text-xs text-[#1B4332]">{promoFeedback}</p>
                      )}
                    </div>
                  )}

                  {/* Checkout form */}
                  <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
                    {clickCollectEnabled && (
                      <div className="space-y-2">
                        <span className="text-xs font-medium text-[#52525B] block">
                          Mode de remise
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setDeliveryMode('delivery')}
                            className={`px-3 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                              deliveryMode === 'delivery'
                                ? 'border-[#1B4332] bg-[#1B4332]/5 text-[#1B4332]'
                                : 'border-[#E6E4DE] text-[#52525B]'
                            }`}
                          >
                            Livraison domicile
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeliveryMode('click_collect')}
                            className={`px-3 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                              deliveryMode === 'click_collect'
                                ? 'border-[#1B4332] bg-[#1B4332]/5 text-[#1B4332]'
                                : 'border-[#E6E4DE] text-[#52525B]'
                            }`}
                          >
                            Click & Collect ({modules.click_collect?.pickupDelayHours ?? 2}h)
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-3">
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Nom complet"
                        maxLength={100}
                        className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                      />
                      <input
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="Adresse e-mail"
                        maxLength={120}
                        className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                      />
                      <input
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="Téléphone"
                        maxLength={32}
                        className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                      />
                      {(!clickCollectEnabled || deliveryMode === 'delivery') && (
                        <textarea
                          rows={2}
                          required
                          value={shippingAddress}
                          onChange={(e) => setShippingAddress(e.target.value)}
                          placeholder="Adresse complète de livraison"
                          maxLength={250}
                          className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg resize-none"
                        />
                      )}
                    </div>

                    {orderError && (
                      <p className="text-xs text-[#DC2626]">{orderError}</p>
                    )}
                  </form>
                </>
              )}
            </div>

            {cart.length > 0 && !confirmedOrder && (
              <div className="p-6 border-t border-[#E6E4DE] bg-[#FAF9F6] space-y-3">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-[#52525B]">
                    <span>Sous-total</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(subtotal)}
                    </span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-[#16A34A]">
                      <span>Remise ({appliedPromo?.code})</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(discountAmount)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-semibold text-[#18181B] pt-2 border-t border-[#E6E4DE]">
                    <span>Total TTC</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(finalTotal)}
                    </span>
                  </div>
                </div>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={isSubmittingOrder}
                  className="w-full py-3 px-4 text-sm font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSubmittingOrder
                    ? 'Validation en cours...'
                    : `Confirmer la commande (${formatCurrency(finalTotal)})`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
