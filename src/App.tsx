import { useEffect, useMemo, useState } from 'react';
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
  SaleRecord,
  ShopModule,
  ShopType,
  StockMovement,
} from './types';
import {
  applyShopTypePresetToExistingStore,
  DEFAULT_SHOP_TYPE,
  getModuleMap,
  PREVIEW_MODULES,
  sanitizeId,
  sanitizeText,
  seedInitialWorkspaceData,
  SHOP_TYPE_PRESETS,
} from './data/seedData';
import { StorefrontView } from './components/StorefrontView';
import { OwnerDashboard } from './components/OwnerDashboard';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export default function App() {
  const [view, setView] = useState<'storefront' | 'owner'>('storefront');
  const [previewShopType, setPreviewShopType] = useState<ShopType>(DEFAULT_SHOP_TYPE);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [boutiqueDoc, setBoutiqueDoc] = useState<BoutiqueConfig | null>(null);
  const [productsDoc, setProductsDoc] = useState<Product[]>([]);
  const [pagesDoc, setPagesDoc] = useState<Page[]>([]);
  const [modulesDoc, setModulesDoc] = useState<ShopModule[]>([]);
  const [reviewsDoc, setReviewsDoc] = useState<ProductReview[]>([]);
  const [localPreviewReviews, setLocalPreviewReviews] = useState<ProductReview[]>([]);

  const [ordersDoc, setOrdersDoc] = useState<Order[]>([]);
  const [stockMovementsDoc, setStockMovementsDoc] = useState<StockMovement[]>([]);
  const [salesRecordsDoc, setSalesRecordsDoc] = useState<SaleRecord[]>([]);

  // 1. Auth State Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // 2. Public Storefront Listeners (Boutique, Products, Pages, Modules, Reviews)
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

    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }));
        setProductsDoc(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'products'),
    );

    const unsubPages = onSnapshot(
      collection(db, 'pages'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Page, 'id'>),
        }));
        setPagesDoc(list);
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
      unsubProducts();
      unsubPages();
      unsubModules();
      unsubReviews();
    };
  }, []);

  const isPersistedStore = boutiqueDoc !== null;
  const isAdminEmail =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  // 3. Owner-Only Protected Listeners (Orders PII, Stock Movements, Sales Records)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !isPersistedStore) {
      setOrdersDoc([]);
      setStockMovementsDoc([]);
      setSalesRecordsDoc([]);
      return;
    }

    const ordersQuery = isAdminEmail
      ? collection(db, 'orders')
      : query(collection(db, 'orders'), where('storeOwnerUid', '==', user.uid));

    const movementsQuery = isAdminEmail
      ? collection(db, 'stock_movements')
      : query(collection(db, 'stock_movements'), where('ownerUid', '==', user.uid));

    const salesQuery = isAdminEmail
      ? collection(db, 'sales_records')
      : query(collection(db, 'sales_records'), where('ownerUid', '==', user.uid));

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
  const activeProducts = isPersistedStore ? productsDoc : activePreset.products;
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
  const activeReviews = isPersistedStore
    ? reviewsDoc
    : [activePreset.previewReview, ...localPreviewReviews];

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

  const handleApplyShopTypePreset = async (shopType: ShopType) => {
    if (!user) return;
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    await applyShopTypePresetToExistingStore({
      ownerUid,
      shopType,
      existingProducts: productsDoc,
      existingPages: pagesDoc,
      existingSales: salesRecordsDoc,
      existingMovements: stockMovementsDoc,
      isAdmin: isAdminEmail,
    });
  };

  const handleSavePage = async (
    payload: Omit<Page, 'id' | 'ownerUid' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!user) return;
    const ownerUid = boutiqueDoc?.ownerUid || user.uid;
    const pageId = existingId || makeDocId('page');
    try {
      await setDoc(
        doc(db, 'pages', pageId),
        {
          ownerUid,
          title: sanitizeText(payload.title, 80),
          slug: sanitizeId(payload.slug, 60),
          isHomepage: Boolean(payload.isHomepage),
          published: Boolean(payload.published),
          order: Number(payload.order) || 0,
          blocks: payload.blocks || [],
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `pages/${pageId}`);
    }
  };

  const handleDeletePage = async (pageId: string) => {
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
    if (existingId) {
      try {
        await updateDoc(doc(db, 'products', existingId), {
          name: payload.name,
          sku: payload.sku,
          category: payload.category,
          description: payload.description,
          price: payload.price,
          costPrice: payload.costPrice,
          stock: payload.stock,
          lowStockThreshold: payload.lowStockThreshold,
          imageUrl: payload.imageUrl,
          active: payload.active,
          featured: payload.featured,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `products/${existingId}`,
        );
      }
      return;
    }

    const newId = makeDocId('prod');
    try {
      await setDoc(doc(db, 'products', newId), {
        ownerUid,
        name: payload.name,
        sku: payload.sku,
        category: payload.category,
        description: payload.description,
        price: payload.price,
        costPrice: payload.costPrice,
        stock: payload.stock,
        lowStockThreshold: payload.lowStockThreshold,
        imageUrl: payload.imageUrl,
        active: payload.active,
        featured: payload.featured,
        salesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `products/${newId}`);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await deleteDoc(doc(db, 'products', productId));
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

    const movId = makeDocId('mov');
    batch.set(doc(db, 'stock_movements', movId), {
      ownerUid,
      productId: product.id,
      productName: sanitizeText(product.name, 120),
      delta: actualDelta,
      previousStock: product.stock,
      newStock: nextStock,
      reason: sanitizeText(reason, 120),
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
      unitCost: ci.product.costPrice,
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
        const prod = productsDoc.find((p) => p.id === item.productId);
        if (prod) {
          const nextStock = Math.max(0, prod.stock - item.quantity);
          batch.update(doc(db, 'products', prod.id), {
            stock: nextStock,
            salesCount: prod.salesCount + item.quantity,
            updatedAt: serverTimestamp(),
          });

          const movId = makeDocId('mov');
          batch.set(doc(db, 'stock_movements', movId), {
            ownerUid,
            productId: prod.id,
            productName: sanitizeText(prod.name, 120),
            delta: nextStock - prod.stock,
            previousStock: prod.stock,
            newStock: nextStock,
            reason: sanitizeText(`Commande ${order.orderNumber}`, 120),
            createdAt: serverTimestamp(),
          });
        }

        const saleId = makeDocId('sale');
        const revenue = Number(
          (item.unitPrice * item.quantity * discountRatio).toFixed(2),
        );
        const margin = Number(
          (revenue - item.unitCost * item.quantity).toFixed(2),
        );
        batch.set(doc(db, 'sales_records', saleId), {
          ownerUid,
          orderId: sanitizeId(order.orderNumber, 128),
          productId: sanitizeId(item.productId, 128),
          productName: sanitizeText(item.productName, 120),
          category: sanitizeText(item.category, 60),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          unitCost: item.unitCost,
          revenue,
          margin,
          channel:
            order.deliveryMode === 'click_collect' ? 'click_collect' : 'online',
          dateKey,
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
    try {
      await updateDoc(doc(db, 'modules', mod.id), {
        enabled,
        updatedAt: serverTimestamp(),
      });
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
      setLocalPreviewReviews((prev) => [{ id: revId, ...payload }, ...prev]);
      return;
    }

    try {
      await setDoc(doc(db, 'reviews', revId), {
        productId: sanitizeId(payload.productId, 128),
        authorName: sanitizeText(payload.authorName, 80),
        rating: Math.min(5, Math.max(1, Math.round(payload.rating))),
        comment: sanitizeText(payload.comment, 500),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `reviews/${revId}`);
    }
  };

  if (view === 'owner') {
    return (
      <OwnerDashboard
        user={user}
        authReady={authReady}
        isPersistedStore={isPersistedStore}
        activeShopType={activeShopType}
        boutique={activeBoutique}
        products={activeProducts}
        pages={pagesDoc}
        modules={moduleMap}
        moduleList={activeModuleList}
        orders={ordersDoc}
        stockMovements={stockMovementsDoc}
        salesRecords={salesRecordsDoc}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onInitializeStore={handleInitializeStore}
        onApplyShopTypePreset={handleApplyShopTypePreset}
        onReturnToStorefront={() => setView('storefront')}
        onUpdateBoutique={handleUpdateBoutique}
        onSaveProduct={handleSaveProduct}
        onDeleteProduct={handleDeleteProduct}
        onSavePage={handleSavePage}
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
      products={activeProducts}
      pages={pagesDoc}
      modules={moduleMap}
      reviews={activeReviews}
      isPersistedStore={isPersistedStore}
      onSelectPreviewShopType={setPreviewShopType}
      onOpenOwnerPortal={() => setView('owner')}
      onPlaceOrder={handlePlaceOrder}
      onSubmitReview={handleSubmitReview}
    />
  );
}
