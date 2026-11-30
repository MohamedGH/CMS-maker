import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CreditCard,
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
  CheckoutSessionResult,
  DeliveryMode,
  ModuleKey,
  Order,
  OrderQuoteResult,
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
  buildAdminPath,
  buildPagePath,
  getMaxOrderableQty,
  getProductAvailability,
  getPublicProductStock,
  isProductOrderable,
  resolveStorefrontPage,
  sanitizeSafeUrl,
} from '../utils/cms';
import {
  DEFAULT_THEME_TOKENS,
  sanitizeThemeTokens,
  themeToCssVars,
} from '../utils/themes';
import { applyDocumentSeo } from '../utils/seo';
import { ProductImage } from './ProductImage';
import { PageRenderer } from './PageRenderer';

interface StorefrontViewProps {
  siteId: string;
  boutique: BoutiqueConfig;
  accessibleBoutiques?: BoutiqueConfig[];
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
    paymentProvider?: 'manual' | 'stripe';
    paymentStatus?: 'unpaid' | 'pending_checkout' | 'paid';
    stripeSessionId?: string;
    quoteSignature?: string;
  }) => Promise<Order>;
  onSubmitReview: (payload: {
    productId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
}

function cartLineKey(productId: string, variantId?: string): string {
  return variantId ? `${productId}::${variantId}` : productId;
}

export function StorefrontView({
  siteId,
  boutique,
  accessibleBoutiques = [],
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
  const themeTokens = useMemo(
    () => sanitizeThemeTokens(boutique.themeTokens || DEFAULT_THEME_TOKENS),
    [boutique.themeTokens],
  );
  const themeCssVars = useMemo(() => themeToCssVars(themeTokens), [themeTokens]);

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
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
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
  const [stripeBanner, setStripeBanner] = useState<'success' | 'cancelled' | null>(null);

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

  // Apply dynamic SEO title, meta, OG tags, canonical & Schema.org JSON-LD
  useEffect(() => {
    applyDocumentSeo({
      boutique: { ...boutique, id: siteId },
      page: activePage,
      products: activeProducts,
    });
  }, [boutique, siteId, activePage, activeProducts]);

  // Handle Stripe checkout redirect return status
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const status = params.get('checkout');
    if (status === 'success') setStripeBanner('success');
    else if (status === 'cancelled') setStripeBanner('cancelled');
  }, [routeSlug, siteId]);

  // Select default variant whenever modal product changes
  useEffect(() => {
    if (selectedProduct?.variants?.length) {
      const firstInStock =
        selectedProduct.variants.find((v) => v.stock > 0) ||
        selectedProduct.variants[0];
      setSelectedVariantId(firstInStock.id);
    } else {
      setSelectedVariantId('');
    }
  }, [selectedProduct]);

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

  const resolveMenuPath = (rawUrl: string): string => {
    const safe = sanitizeSafeUrl(rawUrl, '/');
    if (siteId !== 'main' && safe.startsWith('/') && !safe.startsWith('/s/') && !safe.startsWith('/admin')) {
      return safe === '/' ? `/s/${siteId}` : `/s/${siteId}${safe}`;
    }
    return safe;
  };

  const headerNavLinks = useMemo(() => {
    const configured = (boutique.headerMenu || []).filter((m) => m.visible);
    if (configured.length > 0) {
      return configured.map((m) => ({
        id: m.id,
        label: m.label,
        path: resolveMenuPath(m.url),
      }));
    }
    return publishedPages.map((pg) => ({
      id: pg.id,
      label: pg.title,
      path: buildPagePath(pg.slug, pg.isHomepage, siteId),
    }));
  }, [boutique.headerMenu, publishedPages, siteId]);

  const footerNavLinks = useMemo(() => {
    const configured = (boutique.footerMenu || []).filter((m) => m.visible);
    if (configured.length > 0) {
      return configured.map((m) => ({
        id: m.id,
        label: m.label,
        path: resolveMenuPath(m.url),
      }));
    }
    return publishedPages.map((pg) => ({
      id: pg.id,
      label: pg.title,
      path: buildPagePath(pg.slug, pg.isHomepage, siteId),
    }));
  }, [boutique.footerMenu, publishedPages, siteId]);

  const homePath = buildPagePath(null, true, siteId);
  const adminPath = buildAdminPath(siteId);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const subtotal = useMemo(
    () =>
      Number(
        cart
          .reduce(
            (sum, item) => sum + (item.unitPrice ?? item.product.price) * item.quantity,
            0,
          )
          .toFixed(2),
      ),
    [cart],
  );

  const discountAmount = useMemo(() => {
    if (!promotionsEnabled || !appliedPromo) return 0;
    return Number(((subtotal * appliedPromo.pct) / 100).toFixed(2));
  }, [promotionsEnabled, appliedPromo, subtotal]);

  const finalTotal = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));

  const activeVariant = useMemo(() => {
    if (!selectedProduct?.variants?.length) return null;
    return (
      selectedProduct.variants.find((v) => v.id === selectedVariantId) ||
      selectedProduct.variants[0]
    );
  }, [selectedProduct, selectedVariantId]);

  const handleAddToCart = (
    product: StorefrontProduct,
    variantId?: string,
  ) => {
    const chosenVariant =
      variantId && product.variants?.length
        ? product.variants.find((v) => v.id === variantId)
        : product.variants?.length
          ? product.variants.find((v) => v.stock > 0) || product.variants[0]
          : undefined;
    const maxQty = getMaxOrderableQty(product, chosenVariant?.id);
    if (!onlineOrderingEnabled || maxQty <= 0) return;

    const effectiveUnitPrice = Math.max(
      0,
      Number((product.price + (chosenVariant?.priceDelta || 0)).toFixed(2)),
    );

    setConfirmedOrder(null);
    setCart((prev) => {
      const targetKey = cartLineKey(product.id, chosenVariant?.id);
      const existing = prev.find(
        (i) => cartLineKey(i.product.id, i.variantId) === targetKey,
      );
      if (existing) {
        const nextQty = Math.min(maxQty, existing.quantity + 1);
        return prev.map((i) =>
          cartLineKey(i.product.id, i.variantId) === targetKey
            ? { ...i, quantity: nextQty }
            : i,
        );
      }
      return [
        ...prev,
        {
          product,
          variantId: chosenVariant?.id,
          variantLabel: chosenVariant?.label,
          unitPrice: effectiveUnitPrice,
          quantity: 1,
        },
      ];
    });
    setIsCartOpen(true);
  };

  const handleUpdateQty = (
    productId: string,
    variantId: string | undefined,
    delta: number,
  ) => {
    const targetKey = cartLineKey(productId, variantId);
    setCart((prev) =>
      prev
        .map((item) => {
          if (cartLineKey(item.product.id, item.variantId) !== targetKey) {
            return item;
          }
          const maxQty = Math.max(
            1,
            getMaxOrderableQty(item.product, item.variantId),
          );
          const nextQty = Math.min(maxQty, item.quantity + delta);
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0),
    );
  };

  const handleApplyPromo = () => {
    const entered = promoInput.trim().toUpperCase();
    if (!entered) {
      setPromoFeedback('Saisissez un code promotionnel.');
      return;
    }

    const activeCoupons = (modules.promotions?.coupons || []).filter(
      (c) => c.active,
    );
    const matchedCoupon = activeCoupons.find(
      (c) => c.code.trim().toUpperCase() === entered,
    );

    if (matchedCoupon) {
      const minSub = matchedCoupon.minSubtotal ?? 0;
      if (subtotal < minSub) {
        setAppliedPromo(null);
        setPromoFeedback(
          `Minimum de commande requis : ${formatCurrency(minSub)} pour ${matchedCoupon.code}.`,
        );
        return;
      }
      setAppliedPromo({
        code: matchedCoupon.code.trim().toUpperCase(),
        pct: matchedCoupon.discountPct,
      });
      setPromoFeedback(
        `Remise de ${matchedCoupon.discountPct}% appliquée (${matchedCoupon.code}).`,
      );
      return;
    }

    const configuredCode = (modules.promotions?.promoCode || '')
      .trim()
      .toUpperCase();
    const configuredPct = modules.promotions?.promoDiscountPct || 0;
    if (configuredCode && entered === configuredCode && configuredPct > 0) {
      setAppliedPromo({ code: configuredCode, pct: configuredPct });
      setPromoFeedback(`Remise de ${configuredPct}% appliquée (${configuredCode}).`);
    } else {
      setAppliedPromo(null);
      setPromoFeedback('Code promotionnel invalide ou expiré.');
    }
  };

  const validateCustomerFields = () => {
    const cleanName = sanitizeText(customerName, 100);
    const cleanEmail = sanitizeText(customerEmail, 120);
    const cleanPhone = sanitizeText(customerPhone, 32);
    const cleanAddr =
      deliveryMode === 'click_collect'
        ? `Retrait boutique — ${boutique.city}`
        : sanitizeText(shippingAddress, 250);

    if (cleanName.length < 2 || cleanEmail.length < 5 || cleanPhone.length < 6) {
      setOrderError('Veuillez renseigner votre nom, e-mail et téléphone.');
      return null;
    }
    if (deliveryMode === 'delivery' && cleanAddr.length < 5) {
      setOrderError('Veuillez indiquer une adresse de livraison complète.');
      return null;
    }
    return { cleanName, cleanEmail, cleanPhone, cleanAddr };
  };

  const handleCheckoutSubmit = async (
    e: React.FormEvent,
    paymentIntent: 'manual' | 'stripe' = 'manual',
  ) => {
    e.preventDefault();
    setOrderError(null);
    if (cart.length === 0) return;

    const fields = validateCustomerFields();
    if (!fields) return;

    setIsSubmittingOrder(true);
    try {
      let authoritativeSubtotal = subtotal;
      let authoritativeDiscount = discountAmount;
      let authoritativeTotal = finalTotal;
      let authoritativePromo = appliedPromo ? appliedPromo.code : '';
      let quoteSignature: string | undefined;
      let paymentProvider: 'manual' | 'stripe' = 'manual';
      let paymentStatus: 'unpaid' | 'pending_checkout' = 'unpaid';
      let stripeSessionId: string | undefined;

      const quoteItems = cart.map((ci) => ({
        productId: ci.product.id,
        variantId: ci.variantId,
        quantity: ci.quantity,
      }));

      if (isPersistedStore) {
        if (paymentIntent === 'stripe') {
          const stripeRes = await fetch('/api/checkout/create-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              siteId,
              items: quoteItems,
              promoCode: appliedPromo?.code || '',
              customerEmail: fields.cleanEmail,
            }),
          });
          const stripeData = (await stripeRes.json()) as CheckoutSessionResult;

          if (!stripeData.configured) {
            setOrderError(
              'Le paiement par carte Stripe n’est pas configuré sur ce serveur. Validez votre commande en règlement boutique/livraison.',
            );
            return;
          }
          if (!stripeRes.ok || !stripeData.ok || !stripeData.checkoutUrl || !stripeData.quote) {
            setOrderError(
              stripeData.error || 'Impossible d’ouvrir la session Stripe.',
            );
            return;
          }

          authoritativeSubtotal = stripeData.quote.subtotal;
          authoritativeDiscount = stripeData.quote.discountAmount;
          authoritativeTotal = stripeData.quote.total;
          authoritativePromo = stripeData.quote.promoCodeApplied;
          quoteSignature = stripeData.quote.signature;
          paymentProvider = 'stripe';
          paymentStatus = 'pending_checkout';
          stripeSessionId = stripeData.sessionId;

          await onPlaceOrder({
            customerName: fields.cleanName,
            customerEmail: fields.cleanEmail,
            customerPhone: fields.cleanPhone,
            deliveryMode: clickCollectEnabled ? deliveryMode : 'delivery',
            shippingAddress: fields.cleanAddr,
            promoCodeApplied: authoritativePromo,
            discountAmount: authoritativeDiscount,
            subtotal: authoritativeSubtotal,
            total: authoritativeTotal,
            items: cart,
            paymentProvider,
            paymentStatus,
            stripeSessionId,
            quoteSignature,
          });
          window.location.assign(stripeData.checkoutUrl);
          return;
        }

        // Standard authoritative quote check before order creation
        try {
          const quoteRes = await fetch('/api/checkout/quote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              siteId,
              items: quoteItems,
              promoCode: appliedPromo?.code || '',
            }),
          });
          const quote = (await quoteRes.json()) as OrderQuoteResult;
          if (!quoteRes.ok || !quote.ok) {
            setOrderError(quote.error || 'Vérification tarifaire refusée.');
            return;
          }
          authoritativeSubtotal = quote.subtotal;
          authoritativeDiscount = quote.discountAmount;
          authoritativeTotal = quote.total;
          authoritativePromo = quote.promoCodeApplied;
          quoteSignature = quote.signature;
        } catch {
          // If offline/server quote unreachable, runTransaction inside handlePlaceOrder still enforces authoritative Firestore prices & stock.
        }
      }

      const created = await onPlaceOrder({
        customerName: fields.cleanName,
        customerEmail: fields.cleanEmail,
        customerPhone: fields.cleanPhone,
        deliveryMode: clickCollectEnabled ? deliveryMode : 'delivery',
        shippingAddress: fields.cleanAddr,
        promoCodeApplied: authoritativePromo,
        discountAmount: authoritativeDiscount,
        subtotal: authoritativeSubtotal,
        total: authoritativeTotal,
        items: cart,
        paymentProvider,
        paymentStatus,
        quoteSignature,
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
    <div
      style={{
        ...themeCssVars,
        backgroundColor: themeTokens.canvasBg,
        color: themeTokens.textPrimary,
        fontFamily: themeTokens.bodyFont,
      }}
      className="min-h-screen flex flex-col overflow-x-clip min-w-0"
    >
      {/* Optional slim promotional bar controlled by Promotions module */}
      {promotionsEnabled && !promoDismissed && modules.promotions?.promoCode && (
        <div
          style={{
            backgroundColor: themeTokens.accent,
            color: themeTokens.accentText,
          }}
          className="min-h-9 py-1.5 px-4 flex items-center justify-center relative text-xs"
        >
          <p className="truncate pr-7 text-center">
            Offre privilège : -{modules.promotions.promoDiscountPct || 10}% sur la commande avec le code{' '}
            <span className="font-mono font-semibold tracking-wide">
              {modules.promotions.promoCode}
            </span>
          </p>
          <button
            type="button"
            onClick={() => setPromoDismissed(true)}
            aria-label="Fermer le bandeau promotionnel"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 opacity-80 hover:opacity-100 transition-opacity"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {stripeBanner && (
        <div
          className={`px-4 py-2.5 text-xs flex items-center justify-center gap-3 border-b min-w-0 ${
            stripeBanner === 'success'
              ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/20'
              : 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/20'
          }`}
        >
          <span className="min-w-0 break-words text-center">
            {stripeBanner === 'success'
              ? 'Paiement Stripe reçu ! Merci pour votre commande.'
              : 'Paiement Stripe annulé. Votre panier reste disponible si besoin.'}
          </span>
          <button
            type="button"
            onClick={() => setStripeBanner(null)}
            aria-label="Fermer la notification"
            className="shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3-Zone Top Bar Contract */}
      <header
        style={{
          backgroundColor: themeTokens.canvasBg,
          borderColor: themeTokens.border,
        }}
        className="sticky top-0 z-30 backdrop-blur-sm border-b"
      >
        <div
          style={{ maxWidth: 'var(--cms-container, 1280px)' }}
          className="mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-6 min-w-0"
        >
          <a
            href={homePath}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(homePath);
            }}
            style={{ fontFamily: themeTokens.displayFont, color: themeTokens.textPrimary }}
            className="text-lg sm:text-2xl font-semibold tracking-tight truncate min-w-0 max-w-[52vw] sm:max-w-[240px] lg:max-w-none"
          >
            {boutique.name}
          </a>

          {themeTokens.headerStyle !== 'minimal' && (
            <nav
              style={{ color: themeTokens.textMuted }}
              className="hidden md:flex items-center gap-4 lg:gap-7 text-sm font-medium min-w-0 overflow-x-auto"
            >
              {headerNavLinks.map((link) => {
                const isCurrent =
                  !isNotFoundPage &&
                  (link.path === buildPagePath(activePage?.slug, activePage?.isHomepage, siteId));
                return (
                  <a
                    key={link.id}
                    href={link.path}
                    onClick={(e) => {
                      if (link.path.startsWith('/')) {
                        e.preventDefault();
                        onNavigate(link.path);
                      }
                    }}
                    className={`hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                      isCurrent ? 'font-semibold underline' : ''
                    }`}
                    style={isCurrent ? { color: themeTokens.textPrimary } : undefined}
                  >
                    {link.label}
                  </a>
                );
              })}
              <a
                href={adminPath}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenOwnerPortal();
                }}
                className="hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Espace Propriétaire
              </a>
            </nav>
          )}

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isPersistedStore && accessibleBoutiques.length > 1 && (
              <select
                aria-label="Changer de boutique"
                value={siteId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  onNavigate(buildPagePath(null, true, nextId));
                }}
                style={{
                  borderColor: themeTokens.border,
                  backgroundColor: themeTokens.surfaceBg,
                  color: themeTokens.textPrimary,
                }}
                className="hidden sm:block px-2.5 py-1.5 text-xs border rounded-lg max-w-[160px] truncate"
              >
                {accessibleBoutiques.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            {onlineOrderingEnabled ? (
              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                style={{
                  backgroundColor: themeTokens.accent,
                  color: themeTokens.accentText,
                }}
                className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">Panier ({cartCount})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenOwnerPortal}
                style={{
                  backgroundColor: themeTokens.accent,
                  color: themeTokens.accentText,
                }}
                className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Store className="w-4 h-4 shrink-0" />
                <span className="hidden xs:inline">Gérer la boutique</span>
                <span className="xs:hidden">Gérer</span>
              </button>
            )}
          </div>
        </div>

        {headerNavLinks.length > 1 && (
          <div
            style={{ borderColor: themeTokens.border, color: themeTokens.textMuted }}
            className="md:hidden border-t px-4 sm:px-6 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium w-full max-w-full"
          >
            {headerNavLinks.map((link) => (
              <a
                key={link.id}
                href={link.path}
                onClick={(e) => {
                  if (link.path.startsWith('/')) {
                    e.preventDefault();
                    onNavigate(link.path);
                  }
                }}
                className="whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </div>
        )}
      </header>

      <main id="top" className="flex-1 min-w-0">
        {isNotFoundPage ? (
          <section className="max-w-[720px] mx-auto px-4 sm:px-6 py-12 sm:py-20">
            <div
              style={{
                backgroundColor: themeTokens.surfaceBg,
                borderColor: themeTokens.border,
                borderRadius: 'var(--cms-radius, 0.75rem)',
              }}
              className="border p-6 sm:p-10 text-center space-y-5"
            >
              <p
                className="text-xs font-mono uppercase tracking-wider"
                style={{ color: themeTokens.textMuted }}
              >
                404 · /{routeSlug}
              </p>
              <h1
                style={{ fontFamily: themeTokens.displayFont }}
                className="text-3xl sm:text-4xl font-semibold"
              >
                {pageResolution.requestedUnpublished
                  ? 'Cette page est en cours de préparation'
                  : 'Page introuvable'}
              </h1>
              <p className="text-sm leading-relaxed" style={{ color: themeTokens.textMuted }}>
                {pageResolution.requestedUnpublished
                  ? 'Cette page est actuellement en brouillon et n’est pas encore publiée au public.'
                  : 'L’adresse demandée ne correspond à aucune page publiée sur ce site.'}
              </p>
              <div className="pt-2">
                <a
                  href={homePath}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(homePath);
                  }}
                  style={{
                    backgroundColor: themeTokens.accent,
                    color: themeTokens.accentText,
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity"
                >
                  Retourner à l’accueil
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </section>
        ) : activePage?.blocks && activePage.blocks.length > 0 ? (
          <div className="space-y-6 min-w-0">
            {!isPersistedStore && onSelectPreviewShopType && (
              <div
                style={{ maxWidth: 'var(--cms-container, 1280px)' }}
                className="mx-auto px-4 sm:px-6 pt-4 sm:pt-6 min-w-0"
              >
                <div
                  style={{ borderColor: themeTokens.border }}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b min-w-0"
                >
                  <span className="text-xs shrink-0" style={{ color: themeTokens.textMuted }}>
                    Explorer les modèles de boutique par métier :
                  </span>
                  <div className="flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg overflow-x-auto max-w-full min-w-0">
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
              boutique={{ ...boutique, id: siteId }}
              products={activeProducts}
              reviews={reviews}
              pageSlug={activePage.slug}
              onlineOrderingEnabled={onlineOrderingEnabled}
              stockBadgesEnabled={stockBadgesEnabled}
              onNavigatePath={onNavigate}
              onAddToCart={(prod) => handleAddToCart(prod)}
              onSelectProduct={setSelectedProduct}
            />
          </div>
        ) : (
          <section
            style={{ maxWidth: 'var(--cms-container, 1280px)' }}
            className="mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6 min-w-0"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E6E4DE] min-w-0">
              <div className="min-w-0">
                <h1
                  style={{ fontFamily: themeTokens.displayFont }}
                  className="text-2xl sm:text-3xl font-semibold break-words"
                >
                  {boutique.name}
                </h1>
                <p className="text-sm mt-1 break-words" style={{ color: themeTokens.textMuted }}>
                  {boutique.tagline}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 min-w-0 max-w-full">
                <div className="relative min-w-0 sm:w-64 shrink-0">
                  <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher un article, SKU..."
                    className="pl-9 pr-4 py-2 text-sm bg-white text-[#18181B] border border-[#E6E4DE] rounded-lg w-full"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg overflow-x-auto max-w-full min-w-0">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedCategory === cat
                          ? 'bg-white text-[#18181B] shadow-sm'
                          : 'text-[#52525B]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div
                style={{
                  backgroundColor: themeTokens.surfaceBg,
                  borderColor: themeTokens.border,
                }}
                className="py-12 text-center border rounded-xl p-6 sm:p-8"
              >
                <p className="text-sm font-medium">
                  Aucun article disponible dans le catalogue pour le moment.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-8 min-w-0">
                {filteredProducts.map((product) => (
                  <article
                    key={product.id}
                    style={{
                      backgroundColor: themeTokens.surfaceBg,
                      borderColor: themeTokens.border,
                      borderRadius: 'var(--cms-radius, 0.75rem)',
                    }}
                    className="border overflow-hidden flex flex-col min-w-0"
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
                      />
                    </button>
                    <div className="p-4 sm:p-6 flex-1 flex flex-col justify-between gap-4 min-w-0">
                      <div className="min-w-0">
                        <p className="text-xs break-words" style={{ color: themeTokens.textMuted }}>
                          {product.category} · <span className="font-mono">{product.sku}</span>
                        </p>
                        <h3 className="mt-2 text-base font-semibold break-words">{product.name}</h3>
                        <p className="mt-1.5 text-sm line-clamp-2 break-words" style={{ color: themeTokens.textMuted }}>
                          {product.description}
                        </p>
                      </div>
                      <div className="pt-4 border-t flex flex-wrap items-center justify-between gap-2" style={{ borderColor: themeTokens.border }}>
                        <span className="font-mono text-sm font-semibold tabular-nums">
                          {formatCurrency(product.price)}
                        </span>
                        {renderStockLine(product)}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer
        style={{
          backgroundColor: themeTokens.surfaceBg,
          borderColor: themeTokens.border,
          color: themeTokens.textMuted,
        }}
        className="border-t"
      >
        <div
          style={{ maxWidth: 'var(--cms-container, 1280px)' }}
          className="mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs min-w-0 text-center sm:text-left"
        >
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-3 min-w-0">
            <span
              style={{ fontFamily: themeTokens.displayFont, color: themeTokens.textPrimary }}
              className="text-base font-semibold break-words"
            >
              {boutique.name}
            </span>
            <span>·</span>
            <span className="break-words">{boutique.city}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-4 sm:gap-6 min-w-0">
            {footerNavLinks.map((link) => (
              <a
                key={link.id}
                href={link.path}
                onClick={(e) => {
                  if (link.path.startsWith('/')) {
                    e.preventDefault();
                    onNavigate(link.path);
                  }
                }}
                className="hover:underline"
              >
                {link.label}
              </a>
            ))}
            <a
              href={adminPath}
              onClick={(e) => {
                e.preventDefault();
                onOpenOwnerPortal();
              }}
              className="hover:underline"
            >
              Espace Propriétaire
            </a>
          </div>
        </div>
      </footer>

      {/* Product Detail Modal (PDP with Variants & Reviews) */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white text-[#18181B] border border-[#E6E4DE] rounded-xl max-w-4xl w-full max-h-[92vh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E6E4DE]">
              <span className="text-xs text-[#71717A] min-w-0 truncate">
                {selectedProduct.category} ·{' '}
                <span className="font-mono">
                  {activeVariant
                    ? `${selectedProduct.sku}-${activeVariant.skuSuffix}`
                    : selectedProduct.sku}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedProduct(null);
                  setReviewFeedback(null);
                }}
                aria-label="Fermer la fiche produit"
                className="p-1.5 text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-[#F1F0EC] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-8 p-4 sm:p-6 lg:p-8">
              <div className="aspect-[4/3] bg-[#F1F0EC] rounded-lg overflow-hidden border border-[#E6E4DE] min-w-0">
                <ProductImage
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.name}
                  category={selectedProduct.category}
                />
              </div>

              <div className="flex flex-col justify-between gap-6 min-w-0">
                <div className="space-y-4 min-w-0">
                  <h2
                    style={{ fontFamily: themeTokens.displayFont }}
                    className="text-2xl sm:text-3xl font-semibold text-[#18181B] break-words"
                  >
                    {selectedProduct.name}
                  </h2>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
                      {formatCurrency(
                        Math.max(
                          0,
                          selectedProduct.price + (activeVariant?.priceDelta || 0),
                        ),
                      )}
                    </span>
                    {renderStockLine(selectedProduct)}
                  </div>
                  <p className="text-sm text-[#52525B] leading-relaxed break-words">
                    {selectedProduct.description}
                  </p>

                  {/* Product Variants Picker */}
                  {selectedProduct.variants && selectedProduct.variants.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <p className="text-xs font-medium text-[#52525B]">
                        Choisir une option / déclinaison
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {selectedProduct.variants.map((variant) => {
                          const isSelected = activeVariant?.id === variant.id;
                          const isOut = variant.stock <= 0;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              disabled={isOut}
                              onClick={() => setSelectedVariantId(variant.id)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                isSelected
                                  ? 'border-[#1B4332] bg-[#1B4332] text-white'
                                  : 'border-[#E6E4DE] bg-[#FAF9F6] text-[#18181B] hover:border-[#1B4332]'
                              }`}
                            >
                              {variant.label}
                              {variant.priceDelta !== 0 && (
                                <span className="ml-1 font-mono opacity-80">
                                  ({variant.priceDelta > 0 ? '+' : ''}
                                  {formatCurrency(variant.priceDelta)})
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-[#E6E4DE] space-y-3">
                  {onlineOrderingEnabled ? (
                    <button
                      type="button"
                      disabled={
                        getMaxOrderableQty(selectedProduct, activeVariant?.id) <= 0
                      }
                      onClick={() => {
                        handleAddToCart(selectedProduct, activeVariant?.id);
                        setSelectedProduct(null);
                      }}
                      style={{
                        backgroundColor: themeTokens.accent,
                        color: themeTokens.accentText,
                      }}
                      className="w-full py-3 px-4 text-sm font-semibold rounded-lg hover:opacity-90 disabled:bg-[#E4E4E7] disabled:text-[#71717A] transition-opacity cursor-pointer"
                    >
                      {getMaxOrderableQty(selectedProduct, activeVariant?.id) > 0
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

            {reviewsEnabled && (
              <div className="px-4 sm:px-6 lg:px-8 pb-6 sm:pb-8 pt-5 sm:pt-6 border-t border-[#E6E4DE] space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 min-w-0">
                  <div className="space-y-3 min-w-0">
                    {productReviews.length === 0 ? (
                      <p className="text-sm text-[#71717A]">
                        Soyez le premier client à partager votre avis sur cette pièce.
                      </p>
                    ) : (
                      productReviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="pb-3 border-b border-[#E6E4DE] space-y-1 min-w-0"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-medium text-[#18181B] flex flex-wrap items-center gap-2 min-w-0">
                              <span className="break-words">{rev.authorName}</span>
                              {rev.verifiedPurchase && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#1B4332]/10 text-[#1B4332] shrink-0">
                                  Achat vérifié
                                </span>
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-mono text-[#9A6B2F] shrink-0">
                              <Star className="w-3.5 h-3.5 fill-[#9A6B2F]" />
                              {rev.rating}/5
                            </span>
                          </div>
                          <p className="text-xs text-[#52525B] leading-relaxed break-words">
                            {rev.comment}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={handleReviewSubmit}
                    className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg p-4 space-y-3 min-w-0"
                  >
                    <p className="text-xs font-semibold text-[#18181B]">
                      Publier un avis
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={reviewAuthor}
                        onChange={(e) => setReviewAuthor(e.target.value)}
                        placeholder="Votre prénom"
                        maxLength={80}
                        className="w-full min-w-0 px-3 py-2 text-xs bg-white border border-[#E6E4DE] rounded-lg"
                      />
                      <select
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="w-full min-w-0 px-3 py-2 text-xs bg-white border border-[#E6E4DE] rounded-lg"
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
                      placeholder="Votre ressenti..."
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
          <div className="w-full max-w-md bg-white text-[#18181B] h-full border-l border-[#E6E4DE] flex flex-col min-w-0 overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[#E6E4DE] flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#18181B] truncate">
                Panier & Commande en ligne
              </h2>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Fermer le panier"
                className="p-1.5 text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-[#F1F0EC] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {confirmedOrder ? (
                <div className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2 text-[#16A34A]">
                    <Check className="w-5 h-5" />
                    <span className="text-sm font-semibold">
                      Commande {confirmedOrder.orderNumber} enregistrée
                    </span>
                  </div>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    Merci {confirmedOrder.customerName}. Votre commande est enregistrée en attente de validation par la boutique.
                  </p>
                  <div className="pt-3 border-t border-[#E6E4DE] space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#71717A]">Articles</span>
                      <span className="text-[#18181B] text-right">
                        {confirmedOrder.itemsSummary}
                      </span>
                    </div>
                    <div className="flex justify-between font-semibold pt-2 border-t border-[#E6E4DE]">
                      <span>Total vérifié</span>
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
                  <div className="space-y-4">
                    {cart.map((item) => {
                      const lineUnitPrice = item.unitPrice ?? item.product.price;
                      const key = cartLineKey(item.product.id, item.variantId);
                      return (
                        <div
                          key={key}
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
                            {item.variantLabel && (
                              <p className="text-[11px] text-[#71717A]">
                                Option : {item.variantLabel}
                              </p>
                            )}
                            <p className="text-xs font-mono text-[#71717A] tabular-nums">
                              {formatCurrency(lineUnitPrice)}
                            </p>
                            <div className="mt-2 inline-flex items-center border border-[#E6E4DE] rounded-md">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateQty(item.product.id, item.variantId, -1)
                                }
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
                                disabled={
                                  item.quantity >=
                                  Math.max(
                                    1,
                                    getMaxOrderableQty(item.product, item.variantId),
                                  )
                                }
                                onClick={() =>
                                  handleUpdateQty(item.product.id, item.variantId, 1)
                                }
                                className="p-1.5 text-[#52525B] hover:text-[#18181B] disabled:opacity-40"
                                aria-label="Augmenter la quantité"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <span className="text-sm font-mono font-semibold tabular-nums">
                            {formatCurrency(lineUnitPrice * item.quantity)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {promotionsEnabled && (
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-[#52525B] flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5" />
                        Code promotionnel
                      </label>
                      <div className="flex gap-2 min-w-0">
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value)}
                          placeholder={modules.promotions?.promoCode || 'CODE'}
                          className="flex-1 min-w-0 px-3 py-2 text-xs font-mono uppercase bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={handleApplyPromo}
                          className="px-3 py-2 text-xs font-medium bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] shrink-0"
                        >
                          Appliquer
                        </button>
                      </div>
                      {promoFeedback && (
                        <p className="text-xs text-[#1B4332]">{promoFeedback}</p>
                      )}
                    </div>
                  )}

                  <form
                    id="checkout-form"
                    onSubmit={(e) => void handleCheckoutSubmit(e, 'manual')}
                    className="space-y-4"
                  >
                    {clickCollectEnabled && (
                      <div className="space-y-2">
                        <span className="text-xs font-medium text-[#52525B] block">
                          Mode de remise
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
              <div className="p-4 sm:p-6 border-t border-[#E6E4DE] bg-[#FAF9F6] space-y-2.5">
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
                  style={{
                    backgroundColor: themeTokens.accent,
                    color: themeTokens.accentText,
                  }}
                  className="w-full py-3 px-4 text-sm font-semibold rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                >
                  {isSubmittingOrder
                    ? 'Vérification & enregistrement...'
                    : `Commander (${formatCurrency(finalTotal)})`}
                </button>
                {isPersistedStore && (
                  <button
                    type="button"
                    disabled={isSubmittingOrder}
                    onClick={(e) => void handleCheckoutSubmit(e, 'stripe')}
                    className="w-full py-2.5 px-4 text-xs font-medium bg-white border border-[#E6E4DE] text-[#18181B] rounded-lg hover:bg-[#F1F0EC] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Payer par carte (Stripe)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
