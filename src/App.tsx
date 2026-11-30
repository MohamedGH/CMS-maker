import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  BoutiqueConfig,
  CartItem,
  DeliveryMode,
  Order,
  OrderStatus,
  Page,
  Product,
  ProductReview,
  PublicProduct,
  SaleRecord,
  ShopModule,
  ShopType,
  StockMovement,
} from './types';
import {
  applyShopTypePresetToExistingStore,
  buildPreviewPagesForPreset,
  DEFAULT_SHOP_TYPE,
  getModuleMap,
  migrateExistingStoreData,
  PresetSwitchResult,
  PREVIEW_MODULES,
  removeDemoDataFromStore,
  sanitizeId,
  sanitizeText,
  seedInitialWorkspaceData,
  SHOP_TYPE_PRESETS,
} from './data/seedData';
import {
  computeStockAvailability,
  isSlugUnique,
  makeUniqueSlug,
  parseAppRoute,
  sanitizeSafeUrl,
  sanitizeSlug,
  toPublicProduct,
} from './utils/cms';
import { StorefrontView } from './components/StorefrontView';
import { OwnerDashboard } from './components/OwnerDashboard';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname || '/' : '/',
  );
  const [previewShopType, setPreviewShopType] = useState<ShopType>(DEFAULT_SHOP_TYPE);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [boutiqueDoc, setBoutiqueDoc] = useState<BoutiqueConfig | null>(null);
  const [publicProductsDoc, setPublicProductsDoc] = useState<PublicProduct[]>([]);
  const [publishedPagesDoc, setPublishedPagesDoc] = useState<Page[]>([]);
  const [modulesDoc, setModulesDoc] = useState<ShopModule[]>([]);
  const [reviewsDoc, setReviewsDoc] = useState<ProductReview[]>([]);
  const [localPreviewReviews, setLocalPreviewReviews] = useState<ProductReview[]>([]);

  // Owner-only state (never subscribed by anonymous visitors)
  const [ownerProductsDoc, setOwnerProductsDoc] = useState<Product[]>([]);
  const [ownerPagesDoc, setOwnerPagesDoc] = useState<Page[]>([]);
  const [ordersDoc, setOrdersDoc] = useState<Order[]>([]);
  const [stockMovementsDoc, setStockMovementsDoc] = useState<StockMovement[]>([]);
  const [salesRecordsDoc, setSalesRecordsDoc] = useState<SaleRecord[]>([]);

  const [ownerStreamsReady, setOwnerStreamsReady] = useState(false);
  const migratedForUidRef = useRef<string | null>(null);

  // Real History API URL navigation
  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((path: string) => {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    if (typeof window !== 'undefined' && window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setCurrentPath(normalized);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const parsedRoute = useMemo(() => parseAppRoute(currentPath), [currentPath]);

  // 1. Auth State Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // 2. Public Storefront Listeners (Strict public projections only: published pages & active public_products)
  useEffect(() => {
    const unsubBoutique = onSnapshot(
      doc(db, 'boutiques', 'main'),
      (snap) => {
        if (snap.exists()) {
          setBoutiqueDoc({
            id: snap.id,
            ...(snap.data() as Omit<BoutiqueConfig, 'id'>),
          });
        } else {
          setBoutiqueDoc(null);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'boutiques/main'),
    );

    const publicProductsQuery = query(
      collection(db, 'public_products'),
      where('active', '==', true),
    );
    const unsubPublicProducts = onSnapshot(
      publicProductsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PublicProduct, 'id'>),
        }));
        setPublicProductsDoc(list);
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, 'public_products'),
    );

    const publishedPagesQuery = query(
      collection(db, 'pages'),
      where('published', '==', true),
    );
    const unsubPublishedPages = onSnapshot(
      publishedPagesQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Page, 'id'>),
        }));
        setPublishedPagesDoc(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'pages'),
    );

    const unsubModules = onSnapshot(
      collection(db, 'modules'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ShopModule, 'id'>),
        }));
        setModulesDoc(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'modules'),
    );

    const unsubReviews = onSnapshot(
      collection(db, 'reviews'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductReview, 'id'>),
        }));
        setReviewsDoc(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'reviews'),
    );

    return () => {
      unsubBoutique();
      unsubPublicProducts();
      unsubPublishedPages();
      unsubModules();
      unsubReviews();
    };
  }, []);

  const isPersistedStore = boutiqueDoc !== null;
  const isAdminEmail =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  // 3. Owner-Only Protected Listeners (Private Products, All Pages incl. Drafts, Orders PII, Stock Movements, Sales Records)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !isPersistedStore) {
      setOwnerProductsDoc([]);
      setOwnerPagesDoc([]);
      setOrdersDoc([]);
      setStockMovementsDoc([]);
      setSalesRecordsDoc([]);
      setOwnerStreamsReady(false);
      migratedForUidRef.current = null;
      return;
    }

    let productsLoaded = false;
    let pagesLoaded = false;
    const markReady = () => {
      if (productsLoaded && pagesLoaded) {
        setOwnerStreamsReady(true);
      }
    };

    const productsQuery = isAdminEmail
      ? collection(db, 'products')
      : query(collection(db, 'products'), where('ownerUid', '==', user.uid));

    const pagesQuery = isAdminEmail
      ? collection(db, 'pages')
      : query(collection(db, 'pages'), where('ownerUid', '==', user.uid));

    const ordersQuery = isAdminEmail
      ? collection(db, 'orders')
      : query(collection(db, 'orders'), where('storeOwnerUid', '==', user.uid));

    const movementsQuery = isAdminEmail
      ? collection(db, 'stock_movements')
      : query(collection(db, 'stock_movements'), where('ownerUid', '==', user.uid));

    const salesQuery = isAdminEmail
      ? collection(db, 'sales_records')
      : query(collection(db, 'sales_records'), where('ownerUid', '==', user.uid));

    const unsubOwnerProducts = onSnapshot(
      productsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }));
        setOwnerProductsDoc(list);
        productsLoaded = true;
        markReady();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'products'),
    );

    const unsubOwnerPages = onSnapshot(
      pagesQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Page, 'id'>),
        }));
        setOwnerPagesDoc(list);
        pagesLoaded = true;
        markReady();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'pages'),
    );

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Order, 'id'>),
        }));
        list.sort((a, b) => b.orderNumber.localeCompare(a.orderNumber));
        setOrdersDoc(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'orders'),
    );

    const unsubMovements = onSnapshot(
      movementsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StockMovement, 'id'>),
        }));
        list.sort((a, b) => b.id.localeCompare(a.id));
        setStockMovementsDoc(list);
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, 'stock_movements'),
    );

    const unsubSales = onSnapshot(
      salesQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SaleRecord, 'id'>),
        }));
        setSalesRecordsDoc(list);
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, 'sales_records'),
    );

    return () => {
      unsubOwnerProducts();
      unsubOwnerPages();
      unsubOrders();
      unsubMovements();
      unsubSales();
    };
  }, [authReady, user, isPersistedStore, isAdminEmail]);

  const activeShopType: ShopType =
    isPersistedStore && boutiqueDoc?.shopType
      ? boutiqueDoc.shopType
      : previewShopType;
  const activePreset = SHOP_TYPE_PRESETS[activeShopType];

  const activeBoutique: BoutiqueConfig = boutiqueDoc || {
    ...activePreset.boutique,
    ownerUid: 'preview-owner',
  };

  const activeModuleList = isPersistedStore
    ? modulesDoc.length > 0
      ? modulesDoc
      : PREVIEW_MODULES
    : PREVIEW_MODULES.map((m) =>
        m.key === 'promotions'
          ? {
              ...m,
              promoCode: activePreset.promoCode,
              promoDiscountPct: activePreset.promoDiscountPct,
            }
          : m.key === 'click_collect'
            ? { ...m, pickupDelayHours: activePreset.pickupDelayHours }
            : m,
      );
  const moduleMap = useMemo(
    () => getModuleMap(activeModuleList),
    [activeModuleList],
  );
  const stockBadgesEnabled = moduleMap.stock_badges?.enabled ?? true;

  // Idempotent non-destructive migration when owner opens an existing persisted store
  useEffect(() => {
    if (
      !ownerStreamsReady ||
      !user ||
      !user.emailVerified ||
      !isPersistedStore ||
      !boutiqueDoc
    ) {
      return;
    }
    const isAuthorizedOwner =
      boutiqueDoc.ownerUid === user.uid || isAdminEmail;
    if (!isAuthorizedOwner) return;
    if (migratedForUidRef.current === user.uid) return;
    migratedForUidRef.current = user.uid;

    const pubIds = new Set(publicProductsDoc.map((p) => p.id));
    void migrateExistingStoreData({
      ownerUid: boutiqueDoc.ownerUid,
      shopType: activeShopType,
      products: ownerProductsDoc,
      publicProductIds: pubIds,
      pages: ownerPagesDoc,
      exposeExactStock: stockBadgesEnabled,
    }).catch((err) => {
      console.warn('Non-destructive migration skipped or failed:', err);
    });
  }, [
    ownerStreamsReady,
    user,
    isPersistedStore,
    boutiqueDoc,
    isAdminEmail,
    publicProductsDoc,
    ownerProductsDoc,
    ownerPagesDoc,
    activeShopType,
    stockBadgesEnabled,
  ]);

  const previewPages = useMemo(
    () => buildPreviewPagesForPreset(activeShopType),
    [activeShopType],
  );

  const activeStorefrontProducts: PublicProduct[] = useMemo(() => {
    if (isPersistedStore) {
      return publicProductsDoc;
    }
    return activePreset.products.map((p) =>
      toPublicProduct(p, stockBadgesEnabled),
    );
  }, [isPersistedStore, publicProductsDoc, activePreset.products, stockBadgesEnabled]);

  const activeOwnerProducts: Product[] = isPersistedStore
    ? ownerProductsDoc
    : activePreset.products;

  const activeStorefrontPages: Page[] = isPersistedStore
    ? publishedPagesDoc
    : previewPages;

  const activeOwnerPages: Page[] = isPersistedStore
    ? ownerPagesDoc
    : previewPages;

  const activeReviews = isPersistedStore
    ? reviewsDoc
    : [
        {
          ...activePreset.previewReview,
          isDemo: true,
          verifiedPurchase: false,
        },
        ...localPreviewReviews,
      ];

  const handleSignInGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleInitializeStore = async (shopType: ShopType) => {
    if (!user) return;
    await seedInitialWorkspaceData(user.uid, shopType);
  };

  const handleApplyShopTypePreset = async (
    shopType: ShopType,
    options?: { importDemoCatalog?: boolean },
  ): Promise<PresetSwitchResult> => {
    if (!user) {
      return {
        importedProductsCount: 0,
        preservedPagesCount: 0,
        preservedProductsCount: 0,
      };
    }
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    return applyShopTypePresetToExistingStore({
      ownerUid,
      shopType,
      existingProducts: ownerProductsDoc,
      existingPages: ownerPagesDoc,
      existingModules: modulesDoc,
      importDemoCatalog: options?.importDemoCatalog ?? false,
      exposeExactStock: stockBadgesEnabled,
    });
  };

  const handleRemoveDemoData = async () => {
    if (!user) {
      return { removedProducts: 0, removedSales: 0, removedMovements: 0 };
    }
    return removeDemoDataFromStore({
      existingProducts: ownerProductsDoc,
      existingSales: salesRecordsDoc,
      existingMovements: stockMovementsDoc,
    });
  };

  const handleRunMigration = async () => {
    if (!user || !boutiqueDoc) {
      return { syncedPublicProducts: 0, updatedPages: 0, createdHomepage: false };
    }
    const pubIds = new Set(publicProductsDoc.map((p) => p.id));
    return migrateExistingStoreData({
      ownerUid: boutiqueDoc.ownerUid,
      shopType: activeShopType,
      products: ownerProductsDoc,
      publicProductIds: pubIds,
      pages: ownerPagesDoc,
      exposeExactStock: stockBadgesEnabled,
    });
  };

  const handleSavePage = async (
    payload: Omit<Page, 'id' | 'ownerUid' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!user) return;
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    const pageId = existingId || makeDocId('page');
    const cleanSlug = sanitizeSlug(payload.slug || payload.title, 60);

    if (!isSlugUnique(ownerPagesDoc, cleanSlug, existingId)) {
      throw new Error(
        `Le slug URL « /${cleanSlug} » est déjà utilisé par une autre page.`,
      );
    }

    const sanitizedBlocks = (payload.blocks || []).map((b) => ({
      ...b,
      ...(b.imageUrl !== undefined
        ? { imageUrl: sanitizeSafeUrl(b.imageUrl, '') }
        : {}),
      ...(b.secondaryImageUrl !== undefined
        ? { secondaryImageUrl: sanitizeSafeUrl(b.secondaryImageUrl, '') }
        : {}),
      ...(b.buttonUrl !== undefined
        ? { buttonUrl: sanitizeSafeUrl(b.buttonUrl, '#collection') }
        : {}),
    }));

    const batch = writeBatch(db);

    if (payload.isHomepage) {
      for (const other of ownerPagesDoc) {
        if (other.id !== pageId && other.isHomepage) {
          batch.update(doc(db, 'pages', other.id), {
            isHomepage: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    batch.set(
      doc(db, 'pages', pageId),
      {
        ownerUid,
        siteId: payload.siteId || 'main',
        title: sanitizeText(payload.title, 100) || 'Nouvelle Page',
        slug: cleanSlug,
        isHomepage: Boolean(payload.isHomepage),
        published: Boolean(payload.published),
        order: Math.max(0, Math.min(1000, Math.round(Number(payload.order) || 0))),
        blocks: sanitizedBlocks,
        ...(payload.isDemo !== undefined ? { isDemo: payload.isDemo } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `pages/${pageId}`);
    }
  };

  const handleSetHomepage = async (pageId: string) => {
    if (!user) return;
    const target = ownerPagesDoc.find((p) => p.id === pageId);
    if (!target) return;

    const batch = writeBatch(db);
    for (const pg of ownerPagesDoc) {
      if (pg.id === pageId) {
        batch.update(doc(db, 'pages', pg.id), {
          isHomepage: true,
          published: true,
          updatedAt: serverTimestamp(),
        });
      } else if (pg.isHomepage) {
        batch.update(doc(db, 'pages', pg.id), {
          isHomepage: false,
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `pages/${pageId}`);
    }
  };

  const handleDuplicatePage = async (sourcePage: Page): Promise<string> => {
    if (!user) return sourcePage.id;
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    const newPageId = makeDocId('page');
    const uniqueSlug = makeUniqueSlug(ownerPagesDoc, `${sourcePage.slug}-copie`);
    const maxOrder = ownerPagesDoc.reduce(
      (max, p) => Math.max(max, Number(p.order) || 0),
      0,
    );

    const clonedBlocks = (sourcePage.blocks || []).map((blk, bIdx) => ({
      ...blk,
      id: `blk_${Date.now()}_${bIdx}_${Math.random().toString(36).slice(2, 5)}`,
      items: blk.items
        ? blk.items.map((it, iIdx) => ({
            ...it,
            id: `it_${Date.now()}_${bIdx}_${iIdx}`,
          }))
        : undefined,
    }));

    try {
      await setDoc(doc(db, 'pages', newPageId), {
        ownerUid,
        siteId: sourcePage.siteId || 'main',
        title: sanitizeText(`${sourcePage.title} (Copie)`, 100),
        slug: uniqueSlug,
        isHomepage: false,
        published: false,
        order: Math.min(1000, maxOrder + 1),
        blocks: clonedBlocks,
        isDemo: false,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `pages/${newPageId}`);
    }
    return newPageId;
  };

  const handleDeletePage = async (pageId: string) => {
    const target = ownerPagesDoc.find((p) => p.id === pageId);
    if (target?.isHomepage) {
      throw new Error(
        'Impossible de supprimer la page d’accueil active. Définissez d’abord une autre page comme accueil.',
      );
    }
    try {
      await deleteDoc(doc(db, 'pages', pageId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `pages/${pageId}`);
    }
  };

  const handleUpdateBoutique = async (data: {
    name: string;
    tagline: string;
    city: string;
  }) => {
    try {
      await updateDoc(doc(db, 'boutiques', 'main'), {
        name: sanitizeText(data.name, 80),
        tagline: sanitizeText(data.tagline, 160),
        city: sanitizeText(data.city, 60),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'boutiques/main');
    }
  };

  const handleSaveProduct = async (
    payload: Omit<
      Product,
      'id' | 'ownerUid' | 'salesCount' | 'createdAt' | 'updatedAt'
    >,
    existingId?: string,
  ) => {
    if (!user) return;
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    const safeImageUrl = sanitizeSafeUrl(payload.imageUrl, '');
    const productId = existingId || makeDocId('prod');
    const batch = writeBatch(db);

    const existingProd = existingId
      ? ownerProductsDoc.find((p) => p.id === existingId)
      : undefined;

    const fullProd: Product = {
      id: productId,
      ownerUid,
      name: payload.name,
      sku: payload.sku,
      category: payload.category,
      description: payload.description,
      price: payload.price,
      costPrice: payload.costPrice,
      stock: payload.stock,
      lowStockThreshold: payload.lowStockThreshold,
      imageUrl: safeImageUrl,
      active: payload.active,
      featured: payload.featured,
      salesCount: existingProd?.salesCount ?? 0,
      isDemo: payload.isDemo ?? false,
    };

    if (existingId) {
      batch.update(doc(db, 'products', existingId), {
        name: fullProd.name,
        sku: fullProd.sku,
        category: fullProd.category,
        description: fullProd.description,
        price: fullProd.price,
        costPrice: fullProd.costPrice,
        stock: fullProd.stock,
        lowStockThreshold: fullProd.lowStockThreshold,
        imageUrl: fullProd.imageUrl,
        active: fullProd.active,
        featured: fullProd.featured,
        isDemo: fullProd.isDemo,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'products', productId), {
        ownerUid,
        name: fullProd.name,
        sku: fullProd.sku,
        category: fullProd.category,
        description: fullProd.description,
        price: fullProd.price,
        costPrice: fullProd.costPrice,
        stock: fullProd.stock,
        lowStockThreshold: fullProd.lowStockThreshold,
        imageUrl: fullProd.imageUrl,
        active: fullProd.active,
        featured: fullProd.featured,
        salesCount: 0,
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const pub = toPublicProduct(fullProd, stockBadgesEnabled);
    batch.set(doc(db, 'public_products', productId), {
      ownerUid: pub.ownerUid,
      name: pub.name,
      sku: pub.sku,
      category: pub.category,
      description: pub.description,
      price: pub.price,
      availability: pub.availability,
      publicStock: pub.publicStock,
      imageUrl: pub.imageUrl,
      active: pub.active,
      featured: pub.featured,
      isDemo: fullProd.isDemo,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        existingId ? OperationType.UPDATE : OperationType.CREATE,
        `products/${productId}`,
      );
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', productId));
    batch.delete(doc(db, 'public_products', productId));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `products/${productId}`,
      );
    }
  };

  const handleAdjustStock = async ({
    product,
    delta,
    reason,
    recordCounterSale,
  }: {
    product: Product;
    delta: number;
    reason: string;
    recordCounterSale?: boolean;
  }) => {
    if (!user) return;
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    const nextStock = Math.max(0, product.stock + delta);
    const actualDelta = nextStock - product.stock;
    if (actualDelta === 0) return;

    const batch = writeBatch(db);
    const soldQty = recordCounterSale && actualDelta < 0 ? Math.abs(actualDelta) : 0;

    batch.update(doc(db, 'products', product.id), {
      stock: nextStock,
      ...(soldQty > 0 ? { salesCount: product.salesCount + soldQty } : {}),
      updatedAt: serverTimestamp(),
    });

    batch.set(
      doc(db, 'public_products', product.id),
      {
        ownerUid: product.ownerUid || ownerUid,
        name: product.name,
        sku: product.sku,
        category: product.category,
        description: product.description,
        price: product.price,
        availability: computeStockAvailability(nextStock, product.lowStockThreshold),
        publicStock: stockBadgesEnabled ? nextStock : null,
        imageUrl: product.imageUrl,
        active: product.active,
        featured: product.featured,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    const movId = makeDocId('mov');
    batch.set(doc(db, 'stock_movements', movId), {
      ownerUid,
      productId: product.id,
      productName: sanitizeText(product.name, 120),
      delta: actualDelta,
      previousStock: product.stock,
      newStock: nextStock,
      reason: sanitizeText(reason, 120),
      isDemo: false,
      createdAt: serverTimestamp(),
    });

    if (soldQty > 0) {
      const saleId = makeDocId('sale');
      const revenue = Number((product.price * soldQty).toFixed(2));
      const margin = Number(
        ((product.price - product.costPrice) * soldQty).toFixed(2),
      );
      batch.set(doc(db, 'sales_records', saleId), {
        ownerUid,
        orderId: `COMPTOIR-${Date.now()}`,
        productId: product.id,
        productName: sanitizeText(product.name, 120),
        category: sanitizeText(product.category, 60),
        quantity: soldQty,
        unitPrice: product.price,
        unitCost: product.costPrice,
        revenue,
        margin,
        channel: 'in_store',
        dateKey: new Date().toISOString().slice(0, 10),
        isDemo: false,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `products/${product.id}`,
      );
    }
  };

  const handlePlaceOrder = async (payload: {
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
  }): Promise<Order> => {
    const orderId = makeDocId('ord');
    const orderNumber = sanitizeId(
      `CMD-${String(Date.now()).slice(-6)}`,
      32,
    );
    const items = payload.items.slice(0, 20).map((ci) => ({
      productId: ci.product.id,
      productName: sanitizeText(ci.product.name, 120),
      sku: sanitizeId(ci.product.sku, 40),
      category: sanitizeText(ci.product.category, 60),
      quantity: ci.quantity,
      unitPrice: ci.product.price,
      unitCost: 0,
    }));
    const itemCount = items.reduce((s, i) => s + i.quantity, 0);
    const itemsSummary = sanitizeText(
      items.map((i) => `${i.quantity}x ${i.productName}`).join(', '),
      500,
    );

    const orderObject: Order = {
      id: orderId,
      orderNumber,
      storeOwnerUid: activeBoutique.ownerUid,
      customerName: payload.customerName,
      customerEmail: payload.customerEmail,
      customerPhone: payload.customerPhone,
      deliveryMode: payload.deliveryMode,
      shippingAddress: payload.shippingAddress,
      promoCodeApplied: payload.promoCodeApplied,
      discountAmount: payload.discountAmount,
      subtotal: payload.subtotal,
      total: payload.total,
      itemCount,
      itemsSummary,
      items,
      status: 'pending',
    };

    if (!isPersistedStore) {
      return orderObject;
    }

    try {
      await setDoc(doc(db, 'orders', orderId), {
        orderNumber: orderObject.orderNumber,
        storeOwnerUid: orderObject.storeOwnerUid,
        customerName: orderObject.customerName,
        customerEmail: orderObject.customerEmail,
        customerPhone: orderObject.customerPhone,
        deliveryMode: orderObject.deliveryMode,
        shippingAddress: orderObject.shippingAddress,
        promoCodeApplied: orderObject.promoCodeApplied,
        discountAmount: orderObject.discountAmount,
        subtotal: orderObject.subtotal,
        total: orderObject.total,
        itemCount: orderObject.itemCount,
        itemsSummary: orderObject.itemsSummary,
        items: orderObject.items,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
    }

    return orderObject;
  };

  const handleUpdateOrderStatus = async (
    order: Order,
    nextStatus: OrderStatus,
  ) => {
    if (!user) return;
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    const batch = writeBatch(db);

    batch.update(doc(db, 'orders', order.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    if (order.status === 'pending' && nextStatus === 'confirmed') {
      const dateKey = new Date().toISOString().slice(0, 10);
      const discountRatio =
        order.subtotal > 0 ? order.total / order.subtotal : 1;

      for (const item of order.items) {
        const prod = ownerProductsDoc.find((p) => p.id === item.productId);
        const resolvedUnitCost = prod?.costPrice ?? item.unitCost ?? 0;

        if (prod) {
          const nextStock = Math.max(0, prod.stock - item.quantity);
          batch.update(doc(db, 'products', prod.id), {
            stock: nextStock,
            salesCount: prod.salesCount + item.quantity,
            updatedAt: serverTimestamp(),
          });

          batch.set(
            doc(db, 'public_products', prod.id),
            {
              ownerUid: prod.ownerUid || ownerUid,
              name: prod.name,
              sku: prod.sku,
              category: prod.category,
              description: prod.description,
              price: prod.price,
              availability: computeStockAvailability(
                nextStock,
                prod.lowStockThreshold,
              ),
              publicStock: stockBadgesEnabled ? nextStock : null,
              imageUrl: prod.imageUrl,
              active: prod.active,
              featured: prod.featured,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );

          const movId = makeDocId('mov');
          batch.set(doc(db, 'stock_movements', movId), {
            ownerUid,
            productId: prod.id,
            productName: sanitizeText(prod.name, 120),
            delta: nextStock - prod.stock,
            previousStock: prod.stock,
            newStock: nextStock,
            reason: sanitizeText(`Commande ${order.orderNumber}`, 120),
            isDemo: false,
            createdAt: serverTimestamp(),
          });
        }

        const saleId = makeDocId('sale');
        const revenue = Number(
          (item.unitPrice * item.quantity * discountRatio).toFixed(2),
        );
        const margin = Number(
          (revenue - resolvedUnitCost * item.quantity).toFixed(2),
        );
        batch.set(doc(db, 'sales_records', saleId), {
          ownerUid,
          orderId: sanitizeId(order.orderNumber, 128),
          productId: sanitizeId(item.productId, 128),
          productName: sanitizeText(item.productName, 120),
          category: sanitizeText(item.category, 60),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          unitCost: resolvedUnitCost,
          revenue,
          margin,
          channel:
            order.deliveryMode === 'click_collect' ? 'click_collect' : 'online',
          dateKey,
          isDemo: false,
          createdAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleToggleModule = async (mod: ShopModule, enabled: boolean) => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'modules', mod.id), {
      enabled,
      updatedAt: serverTimestamp(),
    });

    if (mod.key === 'stock_badges' && isPersistedStore) {
      for (const prod of ownerProductsDoc) {
        const pub = toPublicProduct(prod, enabled);
        batch.set(
          doc(db, 'public_products', prod.id),
          {
            ownerUid: pub.ownerUid,
            name: pub.name,
            sku: pub.sku,
            category: pub.category,
            description: pub.description,
            price: pub.price,
            availability: pub.availability,
            publicStock: pub.publicStock,
            imageUrl: pub.imageUrl,
            active: pub.active,
            featured: pub.featured,
            ...(prod.isDemo !== undefined ? { isDemo: prod.isDemo } : {}),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `modules/${mod.id}`);
    }
  };

  const handleUpdateModuleConfig = async (
    mod: ShopModule,
    patch: Partial<
      Pick<
        ShopModule,
        | 'promoCode'
        | 'promoDiscountPct'
        | 'pickupDelayHours'
        | 'defaultLowStockThreshold'
      >
    >,
  ) => {
    try {
      await updateDoc(doc(db, 'modules', mod.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `modules/${mod.id}`);
    }
  };

  const handleSubmitReview = async (payload: {
    productId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => {
    const revId = makeDocId('rev');
    if (!isPersistedStore) {
      setLocalPreviewReviews((prev) => [
        { id: revId, ...payload, verifiedPurchase: false, isDemo: false },
        ...prev,
      ]);
      return;
    }

    try {
      await setDoc(doc(db, 'reviews', revId), {
        productId: sanitizeId(payload.productId, 128),
        authorName: sanitizeText(payload.authorName, 80),
        rating: Math.min(5, Math.max(1, Math.round(payload.rating))),
        comment: sanitizeText(payload.comment, 500),
        verifiedPurchase: false,
        isDemo: false,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `reviews/${revId}`);
    }
  };

  if (parsedRoute.mode === 'owner') {
    return (
      <OwnerDashboard
        user={user}
        authReady={authReady}
        isPersistedStore={isPersistedStore}
        activeShopType={activeShopType}
        boutique={activeBoutique}
        products={activeOwnerProducts}
        pages={activeOwnerPages}
        modules={moduleMap}
        moduleList={activeModuleList}
        orders={ordersDoc}
        stockMovements={stockMovementsDoc}
        salesRecords={salesRecordsDoc}
        reviews={activeReviews}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onInitializeStore={handleInitializeStore}
        onApplyShopTypePreset={handleApplyShopTypePreset}
        onRemoveDemoData={handleRemoveDemoData}
        onRunMigration={handleRunMigration}
        onReturnToStorefront={() => navigateTo('/')}
        onOpenPageInStorefront={(path) => navigateTo(path)}
        onUpdateBoutique={handleUpdateBoutique}
        onSaveProduct={handleSaveProduct}
        onDeleteProduct={handleDeleteProduct}
        onSavePage={handleSavePage}
        onSetHomepage={handleSetHomepage}
        onDuplicatePage={handleDuplicatePage}
        onDeletePage={handleDeletePage}
        onAdjustStock={handleAdjustStock}
        onUpdateOrderStatus={handleUpdateOrderStatus}
        onToggleModule={handleToggleModule}
        onUpdateModuleConfig={handleUpdateModuleConfig}
      />
    );
  }

  return (
    <StorefrontView
      boutique={activeBoutique}
      shopType={activeShopType}
      products={activeStorefrontProducts}
      pages={activeStorefrontPages}
      routeSlug={parsedRoute.pageSlug}
      modules={moduleMap}
      reviews={activeReviews}
      isPersistedStore={isPersistedStore}
      onSelectPreviewShopType={setPreviewShopType}
      onNavigate={navigateTo}
      onOpenOwnerPortal={() => navigateTo('/admin')}
      onPlaceOrder={handlePlaceOrder}
      onSubmitReview={handleSubmitReview}
    />
  );
}
