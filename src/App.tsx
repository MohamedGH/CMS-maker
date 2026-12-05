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
  runTransaction,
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
  BoutiqueMember,
  CartItem,
  DeliveryMode,
  MediaAsset,
  NavMenuItem,
  Order,
  OrderStatus,
  Page,
  PageBlock,
  Product,
  ProductReview,
  PublicProduct,
  ReusableBlockTemplate,
  SaleRecord,
  ShopModule,
  ShopType,
  SiteRole,
  StockMovement,
  ThemePreset,
  ThemeTokens,
} from './types';
import {
  applyShopTypePresetToExistingStore,
  buildPreviewPagesForPreset,
  createNewBoutiqueStore,
  DEFAULT_SHOP_TYPE,
  getModuleMap,
  migrateExistingStoreData,
  moduleDocIdForSite,
  PresetSwitchResult,
  PREVIEW_MODULES,
  removeDemoDataFromStore,
  sanitizeId,
  sanitizeText,
  seedInitialWorkspaceData,
  SHOP_TYPE_PRESETS,
} from './data/seedData';
import {
  buildAdminPath,
  buildPagePath,
  buildSanitizedPagePayload,
  canRolePerform,
  computeStockAvailability,
  isSlugUnique,
  makeUniqueSlug,
  parseAppRoute,
  sanitizeNavMenuItems,
  sanitizePageBlocksForStorage,
  sanitizeSafeUrl,
  sanitizeSlug,
  sanitizeVariants,
  toPublicProduct,
} from './utils/cms';
import { sanitizeThemeTokens } from './utils/themes';
import { StorefrontView } from './components/StorefrontView';
import { OwnerDashboard } from './components/OwnerDashboard';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function isValidTransition(fromStatus: OrderStatus, toStatus: OrderStatus): boolean {
  if (fromStatus === 'pending') return toStatus === 'confirmed' || toStatus === 'cancelled';
  if (fromStatus === 'confirmed') return toStatus === 'shipped' || toStatus === 'cancelled';
  return false;
}

function matchesSite(docSiteId: string | undefined, activeSiteId: string): boolean {
  return (docSiteId || 'main') === activeSiteId;
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname || '/' : '/',
  );
  const [currentSearch, setCurrentSearch] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.search || '' : '',
  );
  const [previewShopType, setPreviewShopType] = useState<ShopType>(DEFAULT_SHOP_TYPE);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [allBoutiquesDoc, setAllBoutiquesDoc] = useState<BoutiqueConfig[]>([]);
  const [boutiqueDoc, setBoutiqueDoc] = useState<BoutiqueConfig | null>(null);
  const [publicProductsDoc, setPublicProductsDoc] = useState<PublicProduct[]>([]);
  const [publishedPagesDoc, setPublishedPagesDoc] = useState<Page[]>([]);
  const [modulesDoc, setModulesDoc] = useState<ShopModule[]>([]);
  const [reviewsDoc, setReviewsDoc] = useState<ProductReview[]>([]);
  const [localPreviewReviews, setLocalPreviewReviews] = useState<ProductReview[]>([]);

  // Multi-tenant RBAC state
  const [myMembershipsDoc, setMyMembershipsDoc] = useState<BoutiqueMember[]>([]);
  const [siteMembersDoc, setSiteMembersDoc] = useState<BoutiqueMember[]>([]);

  // Owner/Team protected state (never subscribed by anonymous visitors)
  const [ownerProductsDoc, setOwnerProductsDoc] = useState<Product[]>([]);
  const [ownerPagesDoc, setOwnerPagesDoc] = useState<Page[]>([]);
  const [ordersDoc, setOrdersDoc] = useState<Order[]>([]);
  const [stockMovementsDoc, setStockMovementsDoc] = useState<StockMovement[]>([]);
  const [salesRecordsDoc, setSalesRecordsDoc] = useState<SaleRecord[]>([]);
  const [customThemesDoc, setCustomThemesDoc] = useState<ThemePreset[]>([]);
  const [mediaAssetsDoc, setMediaAssetsDoc] = useState<MediaAsset[]>([]);
  const [reusableBlocksDoc, setReusableBlocksDoc] = useState<ReusableBlockTemplate[]>([]);

  const [ownerStreamsReady, setOwnerStreamsReady] = useState(false);
  const [publicProductsReady, setPublicProductsReady] = useState(false);
  const migratedForSiteRef = useRef<string | null>(null);

  // Real History API URL navigation (pathname + search)
  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname || '/');
      setCurrentSearch(window.location.search || '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((rawTarget: string) => {
    const normalized = rawTarget.startsWith('/') ? rawTarget : `/${rawTarget}`;
    const qIdx = normalized.indexOf('?');
    const nextPath = qIdx >= 0 ? normalized.slice(0, qIdx) || '/' : normalized;
    const nextSearch = qIdx >= 0 ? normalized.slice(qIdx) : '';

    if (
      typeof window !== 'undefined' &&
      (window.location.pathname !== nextPath || window.location.search !== nextSearch)
    ) {
      window.history.pushState({}, '', `${nextPath}${nextSearch}`);
    }
    setCurrentPath(nextPath);
    setCurrentSearch(nextSearch);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const parsedRoute = useMemo(
    () => parseAppRoute(currentPath, currentSearch),
    [currentPath, currentSearch],
  );
  const activeSiteId = parsedRoute.siteId;

  // 1. Auth State Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // 2. Public Storefront Listeners scoped to activeSiteId
  useEffect(() => {
    const unsubAllBoutiques = onSnapshot(
      collection(db, 'boutiques'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<BoutiqueConfig, 'id'>),
        }));
        setAllBoutiquesDoc(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'boutiques'),
    );

    const unsubBoutique = onSnapshot(
      doc(db, 'boutiques', activeSiteId),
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
      (error) =>
        handleFirestoreError(error, OperationType.GET, `boutiques/${activeSiteId}`),
    );

    const publicProductsQuery =
      activeSiteId === 'main'
        ? query(collection(db, 'public_products'), where('active', '==', true))
        : query(
            collection(db, 'public_products'),
            where('siteId', '==', activeSiteId),
            where('active', '==', true),
          );

    setPublicProductsReady(false);
    const unsubPublicProducts = onSnapshot(
      publicProductsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PublicProduct, 'id'>),
          }))
          .filter((p) => matchesSite(p.siteId, activeSiteId));
        setPublicProductsDoc(list);
        setPublicProductsReady(true);
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, 'public_products'),
    );

    const publishedPagesQuery =
      activeSiteId === 'main'
        ? query(collection(db, 'pages'), where('published', '==', true))
        : query(
            collection(db, 'pages'),
            where('siteId', '==', activeSiteId),
            where('published', '==', true),
          );

    const unsubPublishedPages = onSnapshot(
      publishedPagesQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Page, 'id'>),
          }))
          .filter((pg) => matchesSite(pg.siteId, activeSiteId));
        setPublishedPagesDoc(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'pages'),
    );

    const modulesQuery =
      activeSiteId === 'main'
        ? collection(db, 'modules')
        : query(collection(db, 'modules'), where('siteId', '==', activeSiteId));

    const unsubModules = onSnapshot(
      modulesQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ShopModule, 'id'>),
          }))
          .filter((m) => matchesSite(m.siteId, activeSiteId));
        setModulesDoc(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'modules'),
    );

    const reviewsQuery =
      activeSiteId === 'main'
        ? collection(db, 'reviews')
        : query(collection(db, 'reviews'), where('siteId', '==', activeSiteId));

    const unsubReviews = onSnapshot(
      reviewsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProductReview, 'id'>),
          }))
          .filter((r) => matchesSite(r.siteId, activeSiteId));
        setReviewsDoc(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'reviews'),
    );

    return () => {
      unsubAllBoutiques();
      unsubBoutique();
      unsubPublicProducts();
      unsubPublishedPages();
      unsubModules();
      unsubReviews();
    };
  }, [activeSiteId]);

  const isPersistedStore = boutiqueDoc !== null;
  const isAdminEmail =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  // 3. Authenticated User Memberships & Auto-Claim Invites
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !user.email) {
      setMyMembershipsDoc([]);
      return;
    }

    const emailLower = user.email.toLowerCase();
    const myEmailQuery = query(
      collection(db, 'boutique_members'),
      where('email', '==', emailLower),
    );

    const unsubMyMemberships = onSnapshot(
      myEmailQuery,
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<BoutiqueMember, 'id'>),
        }));
        setMyMembershipsDoc(docs);

        // Claim any pending invite doc (`inv_...`) into deterministic `${siteId}_${uid}`
        const pendingInvites = docs.filter(
          (m) => m.id !== `${m.siteId}_${user.uid}` && !m.uid,
        );
        if (pendingInvites.length > 0) {
          const batch = writeBatch(db);
          for (const inv of pendingInvites) {
            const targetId = `${inv.siteId}_${user.uid}`;
            batch.set(doc(db, 'boutique_members', targetId), {
              siteId: inv.siteId,
              uid: user.uid,
              email: emailLower,
              role: inv.role,
              displayName: sanitizeText(
                inv.displayName || user.displayName || emailLower.split('@')[0],
                80,
              ),
              invitedByUid: inv.invitedByUid,
              claimSourceId: inv.id,
              updatedAt: serverTimestamp(),
            });
            batch.delete(doc(db, 'boutique_members', inv.id));
          }
          void batch.commit().catch((err) => {
            console.warn('Unable to claim boutique invite:', err);
          });
        }
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, 'boutique_members'),
    );

    return () => unsubMyMemberships();
  }, [authReady, user]);

  // Compute current user's effective RBAC role for activeSiteId
  const currentUserRole: SiteRole | null = useMemo(() => {
    if (!user || !user.emailVerified) return null;
    if (isAdminEmail) return 'admin';
    if (!isPersistedStore) return 'owner'; // User can initialize an empty store slot
    if (boutiqueDoc?.ownerUid === user.uid) return 'owner';
    const claimed = myMembershipsDoc.find(
      (m) => m.siteId === activeSiteId && m.uid === user.uid,
    );
    return claimed ? claimed.role : null;
  }, [
    user,
    isAdminEmail,
    isPersistedStore,
    boutiqueDoc?.ownerUid,
    myMembershipsDoc,
    activeSiteId,
  ]);

  const accessibleBoutiques: BoutiqueConfig[] = useMemo(() => {
    if (!user || !user.emailVerified) return [];
    if (isAdminEmail) return allBoutiquesDoc;
    const memberSiteIds = new Set(
      myMembershipsDoc.filter((m) => m.uid === user.uid).map((m) => m.siteId),
    );
    return allBoutiquesDoc.filter(
      (b) => b.ownerUid === user.uid || memberSiteIds.has(b.id),
    );
  }, [user, isAdminEmail, allBoutiquesDoc, myMembershipsDoc]);

  // Team members list (only owner / super admin may list all site members)
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !user.emailVerified ||
      !isPersistedStore ||
      (currentUserRole !== 'owner' && currentUserRole !== 'admin')
    ) {
      setSiteMembersDoc([]);
      return;
    }

    const membersQuery = query(
      collection(db, 'boutique_members'),
      where('siteId', '==', activeSiteId),
    );
    const unsubMembers = onSnapshot(
      membersQuery,
      (snap) => {
        setSiteMembersDoc(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BoutiqueMember, 'id'>),
          })),
        );
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, 'boutique_members'),
    );

    return () => unsubMembers();
  }, [authReady, user, isPersistedStore, currentUserRole, activeSiteId]);

  // 4. Protected Back-Office Listeners gated strictly by RBAC permissions
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !user.emailVerified ||
      !isPersistedStore ||
      !currentUserRole
    ) {
      setOwnerProductsDoc([]);
      setOwnerPagesDoc([]);
      setOrdersDoc([]);
      setStockMovementsDoc([]);
      setSalesRecordsDoc([]);
      setCustomThemesDoc([]);
      setMediaAssetsDoc([]);
      setReusableBlocksDoc([]);
      setOwnerStreamsReady(false);
      migratedForSiteRef.current = null;
      return;
    }

    const canManageProducts = canRolePerform(currentUserRole, 'manage_products');
    const canManagePages = canRolePerform(currentUserRole, 'manage_pages');
    const canManageOrders = canRolePerform(currentUserRole, 'manage_orders');
    const canManageInventory = canRolePerform(currentUserRole, 'manage_inventory');
    const canViewAnalytics = canRolePerform(currentUserRole, 'view_analytics');
    const canManageThemes = canRolePerform(currentUserRole, 'manage_themes');
    const canManageMedia = canRolePerform(currentUserRole, 'manage_media');

    let productsLoaded = !canManageProducts;
    let pagesLoaded = !canManagePages;
    const markReady = () => {
      if (productsLoaded && pagesLoaded) {
        setOwnerStreamsReady(true);
      }
    };
    markReady();

    const unsubs: Array<() => void> = [];

    if (canManageProducts) {
      const productsQuery =
        activeSiteId === 'main'
          ? isAdminEmail
            ? collection(db, 'products')
            : currentUserRole === 'owner'
              ? query(collection(db, 'products'), where('ownerUid', '==', user.uid))
              : query(collection(db, 'products'), where('siteId', '==', 'main'))
          : query(collection(db, 'products'), where('siteId', '==', activeSiteId));

      unsubs.push(
        onSnapshot(
          productsQuery,
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
              .filter((p) => matchesSite(p.siteId, activeSiteId));
            setOwnerProductsDoc(list);
            productsLoaded = true;
            markReady();
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'products'),
        ),
      );
    } else {
      setOwnerProductsDoc([]);
    }

    if (canManagePages) {
      const pagesQuery =
        activeSiteId === 'main'
          ? isAdminEmail
            ? collection(db, 'pages')
            : currentUserRole === 'owner'
              ? query(collection(db, 'pages'), where('ownerUid', '==', user.uid))
              : query(collection(db, 'pages'), where('siteId', '==', 'main'))
          : query(collection(db, 'pages'), where('siteId', '==', activeSiteId));

      unsubs.push(
        onSnapshot(
          pagesQuery,
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Page, 'id'>) }))
              .filter((pg) => matchesSite(pg.siteId, activeSiteId));
            setOwnerPagesDoc(list);
            pagesLoaded = true;
            markReady();
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'pages'),
        ),
      );
    } else {
      setOwnerPagesDoc([]);
    }

    if (canManageOrders) {
      const ordersQuery =
        activeSiteId === 'main'
          ? isAdminEmail
            ? collection(db, 'orders')
            : currentUserRole === 'owner'
              ? query(collection(db, 'orders'), where('storeOwnerUid', '==', user.uid))
              : query(collection(db, 'orders'), where('siteId', '==', 'main'))
          : query(collection(db, 'orders'), where('siteId', '==', activeSiteId));

      unsubs.push(
        onSnapshot(
          ordersQuery,
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
              .filter((o) => matchesSite(o.siteId, activeSiteId));
            list.sort((a, b) => b.orderNumber.localeCompare(a.orderNumber));
            setOrdersDoc(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'orders'),
        ),
      );
    } else {
      setOrdersDoc([]);
    }

    if (canManageInventory) {
      const movementsQuery =
        activeSiteId === 'main'
          ? isAdminEmail
            ? collection(db, 'stock_movements')
            : currentUserRole === 'owner'
              ? query(collection(db, 'stock_movements'), where('ownerUid', '==', user.uid))
              : query(collection(db, 'stock_movements'), where('siteId', '==', 'main'))
          : query(collection(db, 'stock_movements'), where('siteId', '==', activeSiteId));

      unsubs.push(
        onSnapshot(
          movementsQuery,
          (snap) => {
            const list = snap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<StockMovement, 'id'>),
              }))
              .filter((m) => matchesSite(m.siteId, activeSiteId));
            list.sort((a, b) => b.id.localeCompare(a.id));
            setStockMovementsDoc(list);
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'stock_movements'),
        ),
      );
    } else {
      setStockMovementsDoc([]);
    }

    if (canViewAnalytics) {
      const salesQuery =
        activeSiteId === 'main'
          ? isAdminEmail
            ? collection(db, 'sales_records')
            : currentUserRole === 'owner'
              ? query(collection(db, 'sales_records'), where('ownerUid', '==', user.uid))
              : query(collection(db, 'sales_records'), where('siteId', '==', 'main'))
          : query(collection(db, 'sales_records'), where('siteId', '==', activeSiteId));

      unsubs.push(
        onSnapshot(
          salesQuery,
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<SaleRecord, 'id'>) }))
              .filter((s) => matchesSite(s.siteId, activeSiteId));
            setSalesRecordsDoc(list);
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'sales_records'),
        ),
      );
    } else {
      setSalesRecordsDoc([]);
    }

    if (canManageThemes) {
      const themesQuery = query(
        collection(db, 'themes'),
        where('siteId', '==', activeSiteId),
      );
      unsubs.push(
        onSnapshot(
          themesQuery,
          (snap) => {
            setCustomThemesDoc(
              snap.docs
                .map((d) => ({ id: d.id, ...(d.data() as Omit<ThemePreset, 'id'>) }))
                .filter((t) => matchesSite(t.siteId, activeSiteId)),
            );
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'themes'),
        ),
      );
    } else {
      setCustomThemesDoc([]);
    }

    if (canManageMedia) {
      const mediaQuery = query(
        collection(db, 'media_assets'),
        where('siteId', '==', activeSiteId),
      );
      unsubs.push(
        onSnapshot(
          mediaQuery,
          (snap) => {
            setMediaAssetsDoc(
              snap.docs
                .map((d) => ({ id: d.id, ...(d.data() as Omit<MediaAsset, 'id'>) }))
                .filter((a) => matchesSite(a.siteId, activeSiteId)),
            );
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'media_assets'),
        ),
      );
    } else {
      setMediaAssetsDoc([]);
    }

    if (canManagePages) {
      const reusableQuery = query(
        collection(db, 'reusable_blocks'),
        where('siteId', '==', activeSiteId),
      );
      unsubs.push(
        onSnapshot(
          reusableQuery,
          (snap) => {
            setReusableBlocksDoc(
              snap.docs
                .map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<ReusableBlockTemplate, 'id'>),
                }))
                .filter((r) => matchesSite(r.siteId, activeSiteId)),
            );
          },
          (error) =>
            handleFirestoreError(error, OperationType.LIST, 'reusable_blocks'),
        ),
      );
    } else {
      setReusableBlocksDoc([]);
    }

    return () => {
      for (const fn of unsubs) fn();
    };
  }, [authReady, user, isPersistedStore, currentUserRole, isAdminEmail, activeSiteId]);

  const activeShopType: ShopType =
    isPersistedStore && boutiqueDoc?.shopType
      ? boutiqueDoc.shopType
      : previewShopType;
  const activePreset = SHOP_TYPE_PRESETS[activeShopType];

  const activeBoutique: BoutiqueConfig = boutiqueDoc || {
    ...activePreset.boutique,
    id: activeSiteId,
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
      !publicProductsReady ||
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
    const key = `${activeSiteId}:${user.uid}`;
    if (migratedForSiteRef.current === key) return;
    migratedForSiteRef.current = key;

    const pubIds = new Set(publicProductsDoc.map((p) => p.id));
    void migrateExistingStoreData({
      siteId: activeSiteId,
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
    publicProductsReady,
    user,
    isPersistedStore,
    boutiqueDoc,
    isAdminEmail,
    activeSiteId,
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
    await seedInitialWorkspaceData(user.uid, shopType, activeSiteId);
  };

  const handleCreateStore = async (payload: {
    siteId: string;
    name: string;
    tagline: string;
    city: string;
    shopType: ShopType;
    includeDemoCatalog: boolean;
  }) => {
    if (!user) return;
    await createNewBoutiqueStore({
      ...payload,
      ownerUid: user.uid,
    });
    const cleanId = sanitizeId(payload.siteId, 48).toLowerCase();
    navigateTo(buildAdminPath(cleanId));
  };

  const handleSwitchSite = (nextSiteId: string) => {
    if (parsedRoute.mode === 'owner') {
      navigateTo(buildAdminPath(nextSiteId));
    } else {
      navigateTo(buildPagePath(null, true, nextSiteId));
    }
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
      siteId: activeSiteId,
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
      siteId: activeSiteId,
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
    const pageId = existingId || makeDocId('page');
    const existingPage = existingId
      ? ownerPagesDoc.find((p) => p.id === existingId)
      : undefined;
    const fallbackOwnerUid = boutiqueDoc?.ownerUid || user.uid;
    const ownerUid =
      existingPage?.ownerUid && /^[a-zA-Z0-9_-]{1,128}$/.test(existingPage.ownerUid)
        ? existingPage.ownerUid
        : fallbackOwnerUid;
    const targetSiteId =
      existingPage?.siteId && /^[a-zA-Z0-9_-]{1,128}$/.test(existingPage.siteId)
        ? existingPage.siteId
        : payload.siteId || activeSiteId;
    const cleanSlug = sanitizeSlug(payload.slug || payload.title, 60);

    if (!isSlugUnique(ownerPagesDoc, cleanSlug, existingId, targetSiteId)) {
      throw new Error(
        `Le slug URL « /${cleanSlug} » est déjà utilisé par une autre page.`,
      );
    }

    const batch = writeBatch(db);

    if (payload.isHomepage) {
      for (const other of ownerPagesDoc) {
        if (other.id !== pageId && other.isHomepage) {
          const otherPayload = buildSanitizedPagePayload({
            ownerUid:
              other.ownerUid && /^[a-zA-Z0-9_-]{1,128}$/.test(other.ownerUid)
                ? other.ownerUid
                : ownerUid,
            siteId:
              other.siteId && /^[a-zA-Z0-9_-]{1,128}$/.test(other.siteId)
                ? other.siteId
                : targetSiteId,
            title: other.title,
            slug: other.slug,
            isHomepage: false,
            published: other.published,
            order: other.order,
            blocks: other.blocks,
            seoTitle: other.seoTitle,
            seoDescription: other.seoDescription,
            ogImageUrl: other.ogImageUrl,
            noIndex: other.noIndex,
            isDemo: other.isDemo,
            createdAt: other.createdAt,
          });
          batch.set(doc(db, 'pages', other.id), {
            ...otherPayload,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    const cleanPagePayload = buildSanitizedPagePayload({
      ownerUid,
      siteId: targetSiteId,
      title: sanitizeText(payload.title, 100) || payload.title,
      slug: cleanSlug,
      isHomepage: Boolean(payload.isHomepage),
      published: Boolean(payload.published),
      order: payload.order,
      blocks: payload.blocks || [],
      seoTitle: payload.seoTitle ? sanitizeText(payload.seoTitle, 160) : undefined,
      seoDescription: payload.seoDescription
        ? sanitizeText(payload.seoDescription, 320)
        : undefined,
      ogImageUrl: payload.ogImageUrl,
      noIndex: payload.noIndex,
      isDemo: payload.isDemo,
      createdAt: existingPage?.createdAt,
    });

    batch.set(doc(db, 'pages', pageId), {
      ...cleanPagePayload,
      updatedAt: serverTimestamp(),
    });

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

    const fallbackOwnerUid = boutiqueDoc?.ownerUid || user.uid;
    const batch = writeBatch(db);
    for (const pg of ownerPagesDoc) {
      if (pg.id === pageId || pg.isHomepage) {
        const pgPayload = buildSanitizedPagePayload({
          ownerUid:
            pg.ownerUid && /^[a-zA-Z0-9_-]{1,128}$/.test(pg.ownerUid)
              ? pg.ownerUid
              : fallbackOwnerUid,
          siteId:
            pg.siteId && /^[a-zA-Z0-9_-]{1,128}$/.test(pg.siteId)
              ? pg.siteId
              : activeSiteId,
          title: pg.title,
          slug: pg.slug,
          isHomepage: pg.id === pageId,
          published: pg.id === pageId ? true : pg.published,
          order: pg.order,
          blocks: pg.blocks,
          seoTitle: pg.seoTitle,
          seoDescription: pg.seoDescription,
          ogImageUrl: pg.ogImageUrl,
          noIndex: pg.noIndex,
          isDemo: pg.isDemo,
          createdAt: pg.createdAt,
        });
        batch.set(doc(db, 'pages', pg.id), {
          ...pgPayload,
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
    const targetSiteId = sourcePage.siteId || activeSiteId;
    const newPageId = makeDocId('page');
    const uniqueSlug = makeUniqueSlug(
      ownerPagesDoc,
      `${sourcePage.slug}-copie`,
      undefined,
      targetSiteId,
    );
    const maxOrder = ownerPagesDoc.reduce(
      (max, p) => Math.max(max, Number(p.order) || 0),
      0,
    );

    const clonedBlocks = sanitizePageBlocksForStorage(
      (sourcePage.blocks || []).map((blk, bIdx) => ({
        ...blk,
        id: `blk_${Date.now()}_${bIdx}_${Math.random().toString(36).slice(2, 5)}`,
        items: blk.items
          ? blk.items.map((it, iIdx) => ({
              ...it,
              id: `it_${Date.now()}_${bIdx}_${iIdx}`,
            }))
          : undefined,
      })),
    );

    try {
      await setDoc(doc(db, 'pages', newPageId), {
        ownerUid,
        siteId: targetSiteId,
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

  const handleSaveMenus = async (
    headerMenu: NavMenuItem[],
    footerMenu: NavMenuItem[],
  ) => {
    if (!isPersistedStore) return;
    try {
      await updateDoc(doc(db, 'boutiques', activeSiteId), {
        headerMenu: sanitizeNavMenuItems(headerMenu),
        footerMenu: sanitizeNavMenuItems(footerMenu),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `boutiques/${activeSiteId}`,
      );
    }
  };

  const handleSaveReusableBlock = async (payload: {
    name: string;
    category: string;
    block: PageBlock;
  }) => {
    if (!user || !isPersistedStore) return;
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    const tplId = makeDocId('rblk');
    const [cleanBlock] = sanitizePageBlocksForStorage([payload.block]);
    try {
      await setDoc(doc(db, 'reusable_blocks', tplId), {
        siteId: activeSiteId,
        ownerUid,
        name: sanitizeText(payload.name, 80) || 'Section réutilisable',
        category: sanitizeText(payload.category, 60) || 'Personnalisé',
        block: cleanBlock,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `reusable_blocks/${tplId}`,
      );
    }
  };

  const handleDeleteReusableBlock = async (templateId: string) => {
    try {
      await deleteDoc(doc(db, 'reusable_blocks', templateId));
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `reusable_blocks/${templateId}`,
      );
    }
  };

  const handleUpdateBoutique = async (data: {
    name: string;
    tagline: string;
    city: string;
    seoTitle?: string;
    seoDescription?: string;
    ogImageUrl?: string;
  }) => {
    try {
      const safeSeoTitle = data.seoTitle !== undefined ? sanitizeText(data.seoTitle, 160) : undefined;
      const safeSeoDesc =
        data.seoDescription !== undefined ? sanitizeText(data.seoDescription, 320) : undefined;
      const safeOg =
        data.ogImageUrl !== undefined ? sanitizeSafeUrl(data.ogImageUrl, '') : undefined;

      await updateDoc(doc(db, 'boutiques', activeSiteId), {
        name: sanitizeText(data.name, 80),
        tagline: sanitizeText(data.tagline, 160),
        city: sanitizeText(data.city, 60),
        ...(safeSeoTitle !== undefined ? { seoTitle: safeSeoTitle } : {}),
        ...(safeSeoDesc !== undefined ? { seoDescription: safeSeoDesc } : {}),
        ...(safeOg !== undefined ? { ogImageUrl: safeOg } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `boutiques/${activeSiteId}`,
      );
    }
  };

  const handleApplyTheme = async (themeId: string, tokens: ThemeTokens) => {
    if (!isPersistedStore) return;
    try {
      await updateDoc(doc(db, 'boutiques', activeSiteId), {
        themeId: sanitizeId(themeId, 128),
        themeTokens: sanitizeThemeTokens(tokens),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `boutiques/${activeSiteId}`,
      );
    }
  };

  const handleSaveCustomTheme = async (payload: {
    name: string;
    description: string;
    tokens: ThemeTokens;
  }) => {
    if (!user || !isPersistedStore) return;
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    const themeId = makeDocId('thm');
    try {
      await setDoc(doc(db, 'themes', themeId), {
        siteId: activeSiteId,
        ownerUid,
        name: sanitizeText(payload.name, 80),
        description: sanitizeText(payload.description, 240),
        isBuiltIn: false,
        tokens: sanitizeThemeTokens(payload.tokens),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `themes/${themeId}`);
    }
  };

  const handleDeleteCustomTheme = async (themeId: string) => {
    try {
      await deleteDoc(doc(db, 'themes', themeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `themes/${themeId}`);
    }
  };

  const handleInviteMember = async (payload: {
    email: string;
    role: Exclude<SiteRole, 'admin'>;
    displayName: string;
  }) => {
    if (!user || !isPersistedStore) return;
    const emailLower = payload.email.trim().toLowerCase().slice(0, 120);
    if (!emailLower || !emailLower.includes('@')) {
      throw new Error('Adresse e-mail invalide.');
    }
    const memberId = makeDocId(`inv_${activeSiteId}`);
    try {
      await setDoc(doc(db, 'boutique_members', memberId), {
        siteId: activeSiteId,
        uid: '',
        email: emailLower,
        role: payload.role,
        displayName: sanitizeText(
          payload.displayName || emailLower.split('@')[0],
          80,
        ),
        invitedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `boutique_members/${memberId}`,
      );
    }
  };

  const handleUpdateMemberRole = async (
    memberId: string,
    role: Exclude<SiteRole, 'admin'>,
  ) => {
    const existing = siteMembersDoc.find((m) => m.id === memberId);
    if (!existing) return;
    try {
      await updateDoc(doc(db, 'boutique_members', memberId), {
        role,
        displayName: existing.displayName || '',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `boutique_members/${memberId}`,
      );
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    try {
      await deleteDoc(doc(db, 'boutique_members', memberId));
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `boutique_members/${memberId}`,
      );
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
    const targetSiteId = payload.siteId || activeSiteId;
    const safeImageUrl = sanitizeSafeUrl(payload.imageUrl, '');
    const productId = existingId || makeDocId('prod');
    const batch = writeBatch(db);

    const existingProd = existingId
      ? ownerProductsDoc.find((p) => p.id === existingId)
      : undefined;
    const cleanVariants = sanitizeVariants(payload.variants);

    const fullProd: Product = {
      id: productId,
      siteId: targetSiteId,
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
      ...(cleanVariants ? { variants: cleanVariants } : {}),
      isDemo: payload.isDemo ?? false,
    };

    if (existingId) {
      batch.update(doc(db, 'products', existingId), {
        siteId: targetSiteId,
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
        ...(cleanVariants ? { variants: cleanVariants } : {}),
        isDemo: fullProd.isDemo,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'products', productId), {
        siteId: targetSiteId,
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
        ...(cleanVariants ? { variants: cleanVariants } : {}),
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const pub = toPublicProduct(fullProd, stockBadgesEnabled);
    batch.set(doc(db, 'public_products', productId), {
      siteId: targetSiteId,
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
      ...(pub.variants ? { variants: pub.variants } : {}),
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
    const targetSiteId = product.siteId || activeSiteId;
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

    const pub = toPublicProduct(
      { ...product, siteId: targetSiteId, stock: nextStock },
      stockBadgesEnabled,
    );
    batch.set(
      doc(db, 'public_products', product.id),
      {
        siteId: targetSiteId,
        ownerUid: product.ownerUid || ownerUid,
        name: pub.name,
        sku: pub.sku,
        category: pub.category,
        description: pub.description,
        price: pub.price,
        availability: computeStockAvailability(nextStock, product.lowStockThreshold),
        publicStock: stockBadgesEnabled ? nextStock : null,
        imageUrl: pub.imageUrl,
        active: pub.active,
        featured: pub.featured,
        ...(pub.variants ? { variants: pub.variants } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    const movId = makeDocId('mov');
    batch.set(doc(db, 'stock_movements', movId), {
      siteId: targetSiteId,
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
        siteId: targetSiteId,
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
    paymentProvider?: 'manual' | 'stripe';
    paymentStatus?: 'unpaid' | 'pending_checkout' | 'paid';
    stripeSessionId?: string;
    quoteSignature?: string;
  }): Promise<Order> => {
    const orderId = makeDocId('ord');
    const orderNumber = sanitizeId(
      `CMD-${String(Date.now()).slice(-6)}`,
      32,
    );

    const previewItems = payload.items.slice(0, 20).map((ci) => {
      const variant =
        ci.variantId && ci.product.variants
          ? ci.product.variants.find((v) => v.id === ci.variantId)
          : undefined;
      const unitPrice = variant
        ? Math.max(0, Number((ci.product.price + variant.priceDelta).toFixed(2)))
        : ci.product.price;
      return {
        productId: ci.product.id,
        productName: sanitizeText(ci.product.name, 120),
        sku: sanitizeId(
          variant ? `${ci.product.sku}-${variant.skuSuffix}` : ci.product.sku,
          40,
        ),
        category: sanitizeText(ci.product.category, 60),
        ...(variant ? { variantId: variant.id, variantLabel: variant.label } : {}),
        quantity: ci.quantity,
        unitPrice,
        unitCost: 0,
      };
    });

    if (!isPersistedStore) {
      const itemCount = previewItems.reduce((s, i) => s + i.quantity, 0);
      return {
        id: orderId,
        siteId: activeSiteId,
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
        itemsSummary: sanitizeText(
          previewItems
            .map(
              (i) =>
                `${i.quantity}x ${i.productName}${i.variantLabel ? ` (${i.variantLabel})` : ''}`,
            )
            .join(', '),
          500,
        ),
        items: previewItems,
        status: 'pending',
      };
    }

    let committedOrder: Order | null = null;
    try {
      committedOrder = await runTransaction(db, async (tx) => {
        const boutiqueSnap = await tx.get(doc(db, 'boutiques', activeSiteId));
        if (!boutiqueSnap.exists()) {
          throw new Error('Boutique introuvable.');
        }
        const bData = boutiqueSnap.data() as BoutiqueConfig;

        const orderingModSnap = await tx.get(
          doc(db, 'modules', moduleDocIdForSite(activeSiteId, 'online_ordering')),
        );
        if (
          orderingModSnap.exists() &&
          orderingModSnap.data().enabled === false
        ) {
          throw new Error('La commande en ligne est actuellement désactivée.');
        }

        const promoModSnap = await tx.get(
          doc(db, 'modules', moduleDocIdForSite(activeSiteId, 'promotions')),
        );
        const promoMod = promoModSnap.exists()
          ? (promoModSnap.data() as ShopModule)
          : undefined;

        const uniqueProductIds = Array.from(
          new Set(payload.items.slice(0, 20).map((ci) => ci.product.id)),
        );
        const pubMap = new Map<string, PublicProduct>();
        for (const pid of uniqueProductIds) {
          const snap = await tx.get(doc(db, 'public_products', pid));
          if (!snap.exists()) {
            throw new Error(`Article introuvable (${pid}).`);
          }
          pubMap.set(pid, {
            id: snap.id,
            ...(snap.data() as Omit<PublicProduct, 'id'>),
          });
        }

        const verifiedItems: Order['items'] = [];
        let verifiedSubtotal = 0;

        for (const ci of payload.items.slice(0, 20)) {
          const pub = pubMap.get(ci.product.id);
          if (!pub || !pub.active) {
            throw new Error(`L’article « ${ci.product.name} » n’est plus disponible.`);
          }
          if (pub.availability === 'out_of_stock') {
            throw new Error(`Rupture de stock pour « ${pub.name} ».`);
          }

          let unitPrice = pub.price;
          let sku = pub.sku;
          let variantLabel: string | undefined;
          let availStock = typeof pub.publicStock === 'number' ? pub.publicStock : null;

          if (ci.variantId && pub.variants) {
            const v = pub.variants.find((item) => item.id === ci.variantId);
            if (!v) {
              throw new Error(`Variante indisponible pour « ${pub.name} ».`);
            }
            unitPrice = Math.max(0, Number((pub.price + v.priceDelta).toFixed(2)));
            sku = sanitizeId(`${pub.sku}-${v.skuSuffix}`, 40);
            variantLabel = v.label;
            availStock =
              typeof pub.publicStock === 'number'
                ? v.stock
                : v.stock <= 0
                  ? 0
                  : null;
          }

          if (availStock !== null && ci.quantity > availStock) {
            throw new Error(
              `Stock insuffisant pour « ${pub.name} » (${availStock} disponible(s)).`,
            );
          }

          verifiedSubtotal = Number(
            (verifiedSubtotal + unitPrice * ci.quantity).toFixed(2),
          );
          verifiedItems.push({
            productId: pub.id,
            productName: sanitizeText(pub.name, 120),
            sku,
            category: sanitizeText(pub.category, 60),
            ...(ci.variantId ? { variantId: ci.variantId, variantLabel } : {}),
            quantity: ci.quantity,
            unitPrice,
            unitCost: 0,
          });
        }

        let appliedCode = '';
        let discountPct = 0;
        const normalizedCode = (payload.promoCodeApplied || '').trim().toUpperCase();
        if (normalizedCode && promoMod?.enabled) {
          const activeCoupons = (promoMod.coupons || []).filter((c) => c.active);
          const matched = activeCoupons.find(
            (c) => c.code.trim().toUpperCase() === normalizedCode,
          );
          if (matched && verifiedSubtotal >= (matched.minSubtotal ?? 0)) {
            appliedCode = matched.code.trim().toUpperCase();
            discountPct = Math.min(90, Math.max(0, matched.discountPct));
          } else if (
            promoMod.promoCode &&
            promoMod.promoCode.trim().toUpperCase() === normalizedCode &&
            (promoMod.promoDiscountPct ?? 0) > 0
          ) {
            appliedCode = promoMod.promoCode.trim().toUpperCase();
            discountPct = Math.min(90, Math.max(0, promoMod.promoDiscountPct || 0));
          }
        }

        const verifiedDiscount =
          discountPct > 0
            ? Number(((verifiedSubtotal * discountPct) / 100).toFixed(2))
            : 0;
        const verifiedTotal = Math.max(
          0,
          Number((verifiedSubtotal - verifiedDiscount).toFixed(2)),
        );
        const itemCount = verifiedItems.reduce((s, i) => s + i.quantity, 0);
        const itemsSummary = sanitizeText(
          verifiedItems
            .map(
              (i) =>
                `${i.quantity}x ${i.productName}${i.variantLabel ? ` (${i.variantLabel})` : ''}`,
            )
            .join(', '),
          500,
        );

        const orderData: Record<string, unknown> = {
          siteId: activeSiteId,
          orderNumber,
          storeOwnerUid: bData.ownerUid,
          customerName: sanitizeText(payload.customerName, 100),
          customerEmail: sanitizeText(payload.customerEmail, 120),
          customerPhone: sanitizeText(payload.customerPhone, 32),
          deliveryMode: payload.deliveryMode,
          shippingAddress: sanitizeText(payload.shippingAddress, 250),
          promoCodeApplied: appliedCode,
          discountAmount: verifiedDiscount,
          subtotal: verifiedSubtotal,
          total: verifiedTotal,
          itemCount,
          itemsSummary,
          items: verifiedItems,
          status: 'pending',
          ...(payload.paymentProvider
            ? { paymentProvider: payload.paymentProvider }
            : {}),
          ...(payload.paymentStatus ? { paymentStatus: payload.paymentStatus } : {}),
          ...(payload.stripeSessionId
            ? { stripeSessionId: payload.stripeSessionId }
            : {}),
          ...(payload.quoteSignature
            ? { quoteSignature: payload.quoteSignature }
            : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        tx.set(doc(db, 'orders', orderId), orderData);

        return {
          id: orderId,
          siteId: activeSiteId,
          orderNumber,
          storeOwnerUid: bData.ownerUid,
          customerName: orderData.customerName as string,
          customerEmail: orderData.customerEmail as string,
          customerPhone: orderData.customerPhone as string,
          deliveryMode: payload.deliveryMode,
          shippingAddress: orderData.shippingAddress as string,
          promoCodeApplied: appliedCode,
          discountAmount: verifiedDiscount,
          subtotal: verifiedSubtotal,
          total: verifiedTotal,
          itemCount,
          itemsSummary,
          items: verifiedItems,
          status: 'pending',
        } satisfies Order;
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('Stock insuffisant') ||
          error.message.includes('Rupture de stock') ||
          error.message.includes('indisponible') ||
          error.message.includes('désactivée'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
    }

    return committedOrder!;
  };

  const handleUpdateOrderStatus = async (
    order: Order,
    nextStatus: OrderStatus,
  ) => {
    if (!user) return;
    if (!isValidTransition(order.status, nextStatus) && !isAdminEmail) {
      throw new Error(
        `Transition de statut non autorisée (${order.status} → ${nextStatus}).`,
      );
    }

    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    const targetSiteId = order.siteId || activeSiteId;

    if (order.status === 'pending' && nextStatus === 'confirmed') {
      try {
        await runTransaction(db, async (tx) => {
          const orderRef = doc(db, 'orders', order.id);
          const orderSnap = await tx.get(orderRef);
          if (!orderSnap.exists()) {
            throw new Error('Commande introuvable.');
          }
          const currentOrderData = orderSnap.data() as Order;
          if (currentOrderData.status !== 'pending' && !isAdminEmail) {
            throw new Error('Cette commande a déjà été traitée.');
          }

          const uniqueProdIds = Array.from(
            new Set(order.items.map((it) => it.productId)),
          );
          const prodStateMap = new Map<
            string,
            {
              prod: Product;
              nextStock: number;
              nextSalesCount: number;
              nextVariants?: Product['variants'];
              totalDeducted: number;
            }
          >();

          for (const pid of uniqueProdIds) {
            const pSnap = await tx.get(doc(db, 'products', pid));
            if (pSnap.exists()) {
              const p = { id: pSnap.id, ...(pSnap.data() as Omit<Product, 'id'>) };
              prodStateMap.set(pid, {
                prod: p,
                nextStock: p.stock,
                nextSalesCount: p.salesCount,
                nextVariants: p.variants ? p.variants.map((v) => ({ ...v })) : undefined,
                totalDeducted: 0,
              });
            }
          }

          // Validate & compute deductions strictly before writing (no negative clamp!)
          for (const item of order.items) {
            const st = prodStateMap.get(item.productId);
            if (!st) continue;
            if (st.nextStock < item.quantity) {
              throw new Error(
                `Stock insuffisant pour « ${st.prod.name} » (${st.nextStock} disponible(s), ${item.quantity} demandé(s)).`,
              );
            }
            if (item.variantId && st.nextVariants) {
              const targetVar = st.nextVariants.find((v) => v.id === item.variantId);
              if (!targetVar || targetVar.stock < item.quantity) {
                throw new Error(
                  `Stock variante insuffisant pour « ${st.prod.name} (${item.variantLabel || item.variantId}) ».`,
                );
              }
              targetVar.stock -= item.quantity;
            }
            st.nextStock -= item.quantity;
            st.nextSalesCount += item.quantity;
            st.totalDeducted += item.quantity;
          }

          // Commit order status update
          tx.update(orderRef, {
            status: 'confirmed',
            updatedAt: serverTimestamp(),
          });

          // Update product stocks & public projections
          for (const st of prodStateMap.values()) {
            tx.update(doc(db, 'products', st.prod.id), {
              stock: st.nextStock,
              salesCount: st.nextSalesCount,
              ...(st.nextVariants ? { variants: st.nextVariants } : {}),
              updatedAt: serverTimestamp(),
            });

            const updatedFull: Product = {
              ...st.prod,
              siteId: st.prod.siteId || targetSiteId,
              stock: st.nextStock,
              variants: st.nextVariants,
            };
            const pub = toPublicProduct(updatedFull, stockBadgesEnabled);
            tx.set(
              doc(db, 'public_products', st.prod.id),
              {
                siteId: updatedFull.siteId,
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
                ...(pub.variants ? { variants: pub.variants } : {}),
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );

            if (st.totalDeducted > 0) {
              const movId = makeDocId('mov');
              tx.set(doc(db, 'stock_movements', movId), {
                siteId: targetSiteId,
                ownerUid,
                productId: st.prod.id,
                productName: sanitizeText(st.prod.name, 120),
                delta: -st.totalDeducted,
                previousStock: st.prod.stock,
                newStock: st.nextStock,
                reason: sanitizeText(`Commande ${order.orderNumber}`, 120),
                isDemo: false,
                createdAt: serverTimestamp(),
              });
            }
          }

          // Create sales records
          const dateKey = new Date().toISOString().slice(0, 10);
          const discountRatio =
            order.subtotal > 0 ? order.total / order.subtotal : 1;
          for (const item of order.items) {
            const st = prodStateMap.get(item.productId);
            const resolvedUnitCost = st?.prod.costPrice ?? item.unitCost ?? 0;
            const saleId = makeDocId('sale');
            const revenue = Number(
              (item.unitPrice * item.quantity * discountRatio).toFixed(2),
            );
            const margin = Number(
              (revenue - resolvedUnitCost * item.quantity).toFixed(2),
            );
            tx.set(doc(db, 'sales_records', saleId), {
              siteId: targetSiteId,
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
        });
      } catch (error) {
        if (
          error instanceof Error &&
          (error.message.includes('Stock') || error.message.includes('déjà été traitée'))
        ) {
          throw error;
        }
        handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
      }
      return;
    }

    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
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
            siteId: prod.siteId || activeSiteId,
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
            ...(pub.variants ? { variants: pub.variants } : {}),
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
        | 'coupons'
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
        {
          id: revId,
          siteId: activeSiteId,
          ...payload,
          verifiedPurchase: false,
          isDemo: false,
        },
        ...prev,
      ]);
      return;
    }

    try {
      await setDoc(doc(db, 'reviews', revId), {
        siteId: activeSiteId,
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
        activeSiteId={activeSiteId}
        currentUserRole={currentUserRole}
        accessibleBoutiques={accessibleBoutiques}
        members={siteMembersDoc}
        activeShopType={activeShopType}
        boutique={activeBoutique}
        products={activeOwnerProducts}
        pages={activeOwnerPages}
        customThemes={customThemesDoc}
        mediaAssets={mediaAssetsDoc}
        reusableBlocks={reusableBlocksDoc}
        modules={moduleMap}
        moduleList={activeModuleList}
        orders={ordersDoc}
        stockMovements={stockMovementsDoc}
        salesRecords={salesRecordsDoc}
        reviews={activeReviews}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onSwitchSite={handleSwitchSite}
        onCreateStore={handleCreateStore}
        onInitializeStore={handleInitializeStore}
        onApplyShopTypePreset={handleApplyShopTypePreset}
        onRemoveDemoData={handleRemoveDemoData}
        onRunMigration={handleRunMigration}
        onReturnToStorefront={() =>
          navigateTo(buildPagePath(null, true, activeSiteId))
        }
        onOpenPageInStorefront={(path) => navigateTo(path)}
        onUpdateBoutique={handleUpdateBoutique}
        onApplyTheme={handleApplyTheme}
        onSaveCustomTheme={handleSaveCustomTheme}
        onDeleteCustomTheme={handleDeleteCustomTheme}
        onSaveMenus={handleSaveMenus}
        onSaveReusableBlock={handleSaveReusableBlock}
        onDeleteReusableBlock={handleDeleteReusableBlock}
        onInviteMember={handleInviteMember}
        onUpdateMemberRole={handleUpdateMemberRole}
        onRemoveMember={handleRemoveMember}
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
      siteId={activeSiteId}
      boutique={activeBoutique}
      accessibleBoutiques={accessibleBoutiques}
      shopType={activeShopType}
      products={activeStorefrontProducts}
      pages={activeStorefrontPages}
      routeSlug={parsedRoute.pageSlug}
      modules={moduleMap}
      reviews={activeReviews}
      isPersistedStore={isPersistedStore}
      onSelectPreviewShopType={setPreviewShopType}
      onNavigate={navigateTo}
      onOpenOwnerPortal={() => navigateTo(buildAdminPath(activeSiteId))}
      onPlaceOrder={handlePlaceOrder}
      onSubmitReview={handleSubmitReview}
    />
  );
}
