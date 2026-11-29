import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BoutiqueConfig,
  ModuleKey,
  Product,
  SaleRecord,
  ShopModule,
  StockMovement,
} from '../types';

export const HERO_IMAGE_URL =
  '/src/assets/images/hero_boucherie_atelier_1795944254934.jpg';

export const STUDIO_IMAGE_OPTIONS = [
  {
    label: 'Côte de Bœuf maturée',
    url: '/src/assets/images/product_cote_boeuf_1795944255819.jpg',
    category: 'Bœuf maturé',
  },
  {
    label: 'Magret de Canard',
    url: '/src/assets/images/product_magret_canard_1795944255785.jpg',
    category: 'Volaille fermière',
  },
  {
    label: 'Terrine & Charcuterie',
    url: '/src/assets/images/product_terrine_charcuterie_1795944255994.jpg',
    category: 'Charcuterie maison',
  },
];

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeId(value: string, maxLength = 40): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, maxLength);
  return cleaned || 'ITEM-01';
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

export const PREVIEW_BOUTIQUE: BoutiqueConfig = {
  id: 'main',
  name: 'Boucherie Valmont',
  tagline:
    'Viandes maturées sur l’os en cave, volailles fermières Label Rouge et charcuterie artisanale préparées chaque matin.',
  city: 'Lyon · Halles & Rue Mercière',
  ownerUid: 'preview-owner',
  currency: 'EUR',
};

export const DEFAULT_MODULES_TEMPLATE: Omit<ShopModule, 'ownerUid' | 'updatedAt'>[] = [
  {
    id: 'online_ordering',
    key: 'online_ordering',
    name: 'Commande en ligne & Panier',
    category: 'ventes',
    description:
      'Transforme la vitrine en boucherie en ligne avec panier latéral, tunnel de commande et suivi client.',
    enabled: true,
  },
  {
    id: 'stock_badges',
    key: 'stock_badges',
    name: 'Indicateurs de stock vitrine',
    category: 'vitrine',
    description:
      'Affiche la disponibilité et les dernières pièces restantes directement sur les découpes exposées.',
    enabled: true,
  },
  {
    id: 'promotions',
    key: 'promotions',
    name: 'Codes promo & Remises',
    category: 'ventes',
    description:
      'Active un bandeau promotionnel en haut de la vitrine et le champ de réduction lors du passage en caisse.',
    enabled: true,
    promoCode: 'BOUCHERIE10',
    promoDiscountPct: 10,
  },
  {
    id: 'click_collect',
    key: 'click_collect',
    name: 'Click & Collect au comptoir',
    category: 'logistique',
    description:
      'Propose aux clients le retrait coupe-file à la boucherie sous délai configurable lors de la commande.',
    enabled: true,
    pickupDelayHours: 1,
  },
  {
    id: 'reviews',
    key: 'reviews',
    name: 'Avis clients vérifiés',
    category: 'vitrine',
    description:
      'Ajoute les notes et retours de dégustation des clients sur chaque fiche produit.',
    enabled: true,
  },
  {
    id: 'detailed_analytics',
    key: 'detailed_analytics',
    name: 'Analytics détaillées & Export CSV',
    category: 'analytics',
    description:
      'Débloque les graphiques de marge brute par rayon, canaux de vente et export comptable CSV.',
    enabled: true,
  },
  {
    id: 'low_stock_alerts',
    key: 'low_stock_alerts',
    name: 'Alertes stock & Journal d’audit',
    category: 'logistique',
    description:
      'Surveille les seuils critiques de réapprovisionnement et trace chaque entrée ou vente au comptoir.',
    enabled: true,
    defaultLowStockThreshold: 5,
  },
];

export const PREVIEW_MODULES: ShopModule[] = DEFAULT_MODULES_TEMPLATE.map((m) => ({
  ...m,
  ownerUid: 'preview-owner',
}));

export const PREVIEW_PRODUCTS: Product[] = [
  {
    id: 'bch_cote_boeuf',
    ownerUid: 'preview-owner',
    name: 'Côte de Bœuf Maturée 45 Jours (1,2 kg)',
    sku: 'BV-BOV-001',
    category: 'Bœuf maturé',
    description:
      'Pièce persillée issue d’élevages de plein air du Charolais, affinée 45 jours en cave de maturation pour une tendreté exceptionnelle.',
    price: 68,
    costPrice: 34,
    stock: 9,
    lowStockThreshold: 4,
    imageUrl: '/src/assets/images/product_cote_boeuf_1795944255819.jpg',
    active: true,
    featured: true,
    salesCount: 42,
  },
  {
    id: 'bch_magret_fermier',
    ownerUid: 'preview-owner',
    name: 'Magrets de Canard Fermiers (Lot de 2)',
    sku: 'BV-VOL-004',
    category: 'Volaille fermière',
    description:
      'Canards élevés en liberté dans le Sud-Ouest, peau quadrillée prête à saisir à la poêle ou à la plancha.',
    price: 29,
    costPrice: 13,
    stock: 4,
    lowStockThreshold: 6,
    imageUrl: '/src/assets/images/product_magret_canard_1795944255785.jpg',
    active: true,
    featured: true,
    salesCount: 64,
  },
  {
    id: 'bch_terrine_charcuterie',
    ownerUid: 'preview-owner',
    name: 'Terrine Maison & Saucisson d’Auvergne',
    sku: 'BV-CHA-011',
    category: 'Charcuterie maison',
    description:
      'Terrine de campagne aux pistaches et herbes fraîches accompagnée d’un saucisson pur porc affiné en montagne.',
    price: 24,
    costPrice: 9,
    stock: 22,
    lowStockThreshold: 8,
    imageUrl: '/src/assets/images/product_terrine_charcuterie_1795944255994.jpg',
    active: true,
    featured: true,
    salesCount: 89,
  },
  {
    id: 'bch_entrecote_aubrac',
    ownerUid: 'preview-owner',
    name: 'Entrecôte Persillée d’Aubrac (350 g)',
    sku: 'BV-BOV-003',
    category: 'Bœuf maturé',
    description:
      'Découpe épaisse au couteau dans le train de côtes, goût franc et beurre noisette naturel à la cuisson.',
    price: 26,
    costPrice: 12,
    stock: 16,
    lowStockThreshold: 5,
    imageUrl: '/src/assets/images/product_cote_boeuf_1795944255819.jpg',
    active: true,
    featured: false,
    salesCount: 53,
  },
  {
    id: 'bch_supreme_volaille',
    ownerUid: 'preview-owner',
    name: 'Suprêmes de Volaille Fermière aux Herbes',
    sku: 'BV-VOL-009',
    category: 'Volaille fermière',
    description:
      'Blancs avec manchon levés sur carcasse, marinés légèrement au romarin et fleur de sel.',
    price: 21,
    costPrice: 9,
    stock: 0,
    lowStockThreshold: 4,
    imageUrl: '/src/assets/images/product_magret_canard_1795944255785.jpg',
    active: true,
    featured: false,
    salesCount: 31,
  },
  {
    id: 'bch_plateau_aperitif',
    ownerUid: 'preview-owner',
    name: 'Plateau Dégustation Charcuteries Fines (600 g)',
    sku: 'BV-CHA-018',
    category: 'Charcuterie maison',
    description:
      'Assortiment tranché minute : jambon sec 18 mois, saucisson artisanal, terrine forestière et condiments.',
    price: 38,
    costPrice: 15,
    stock: 5,
    lowStockThreshold: 6,
    imageUrl: '/src/assets/images/product_terrine_charcuterie_1795944255994.jpg',
    active: true,
    featured: false,
    salesCount: 47,
  },
];

export function getModuleMap(modules: ShopModule[]): Record<ModuleKey, ShopModule> {
  const map = {} as Record<ModuleKey, ShopModule>;
  for (const mod of PREVIEW_MODULES) {
    map[mod.key] = mod;
  }
  for (const mod of modules) {
    map[mod.key] = mod;
  }
  return map;
}

function getPastDateKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

async function writeCatalogAndLedgers(
  ownerUid: string,
  idSuffix = 'bch',
): Promise<void> {
  const catalogBatch = writeBatch(db);

  for (const mod of DEFAULT_MODULES_TEMPLATE) {
    const payload: Record<string, unknown> = {
      key: mod.key,
      ownerUid,
      name: mod.name,
      category: mod.category,
      description: mod.description,
      enabled: mod.enabled,
      updatedAt: serverTimestamp(),
    };
    if (mod.promoCode !== undefined) payload.promoCode = mod.promoCode;
    if (mod.promoDiscountPct !== undefined) payload.promoDiscountPct = mod.promoDiscountPct;
    if (mod.pickupDelayHours !== undefined) payload.pickupDelayHours = mod.pickupDelayHours;
    if (mod.defaultLowStockThreshold !== undefined) {
      payload.defaultLowStockThreshold = mod.defaultLowStockThreshold;
    }
    catalogBatch.set(doc(db, 'modules', mod.id), payload);
  }

  for (const prod of PREVIEW_PRODUCTS) {
    catalogBatch.set(doc(db, 'products', prod.id), {
      ownerUid,
      name: prod.name,
      sku: prod.sku,
      category: prod.category,
      description: prod.description,
      price: prod.price,
      costPrice: prod.costPrice,
      stock: prod.stock,
      lowStockThreshold: prod.lowStockThreshold,
      imageUrl: prod.imageUrl,
      active: prod.active,
      featured: prod.featured,
      salesCount: prod.salesCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await catalogBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }

  const ledgerBatch = writeBatch(db);

  const sampleSales = [
    { id: `${idSuffix}_sale_01`, daysAgo: 13, prod: PREVIEW_PRODUCTS[0], qty: 3, channel: 'click_collect' },
    { id: `${idSuffix}_sale_02`, daysAgo: 12, prod: PREVIEW_PRODUCTS[2], qty: 6, channel: 'in_store' },
    { id: `${idSuffix}_sale_03`, daysAgo: 10, prod: PREVIEW_PRODUCTS[1], qty: 4, channel: 'online' },
    { id: `${idSuffix}_sale_04`, daysAgo: 9, prod: PREVIEW_PRODUCTS[5], qty: 5, channel: 'click_collect' },
    { id: `${idSuffix}_sale_05`, daysAgo: 8, prod: PREVIEW_PRODUCTS[3], qty: 6, channel: 'in_store' },
    { id: `${idSuffix}_sale_06`, daysAgo: 6, prod: PREVIEW_PRODUCTS[2], qty: 7, channel: 'online' },
    { id: `${idSuffix}_sale_07`, daysAgo: 5, prod: PREVIEW_PRODUCTS[0], qty: 2, channel: 'click_collect' },
    { id: `${idSuffix}_sale_08`, daysAgo: 4, prod: PREVIEW_PRODUCTS[3], qty: 5, channel: 'online' },
    { id: `${idSuffix}_sale_09`, daysAgo: 3, prod: PREVIEW_PRODUCTS[4], qty: 4, channel: 'in_store' },
    { id: `${idSuffix}_sale_10`, daysAgo: 2, prod: PREVIEW_PRODUCTS[1], qty: 5, channel: 'click_collect' },
    { id: `${idSuffix}_sale_11`, daysAgo: 1, prod: PREVIEW_PRODUCTS[0], qty: 4, channel: 'online' },
    { id: `${idSuffix}_sale_12`, daysAgo: 0, prod: PREVIEW_PRODUCTS[5], qty: 3, channel: 'click_collect' },
  ] as const;

  for (const s of sampleSales) {
    const revenue = Number((s.prod.price * s.qty).toFixed(2));
    const margin = Number(((s.prod.price - s.prod.costPrice) * s.qty).toFixed(2));
    ledgerBatch.set(doc(db, 'sales_records', s.id), {
      ownerUid,
      orderId: `ORD-BCH-${s.id.toUpperCase()}`,
      productId: s.prod.id,
      productName: s.prod.name,
      category: s.prod.category,
      quantity: s.qty,
      unitPrice: s.prod.price,
      unitCost: s.prod.costPrice,
      revenue,
      margin,
      channel: s.channel,
      dateKey: getPastDateKey(s.daysAgo),
      createdAt: serverTimestamp(),
    });
  }

  const initialMovements = [
    {
      id: `${idSuffix}_mov_01`,
      product: PREVIEW_PRODUCTS[0],
      delta: 12,
      prev: 0,
      next: 12,
      reason: 'Sortie cave de maturation 45j',
    },
    {
      id: `${idSuffix}_mov_02`,
      product: PREVIEW_PRODUCTS[0],
      delta: -3,
      prev: 12,
      next: 9,
      reason: 'Click & Collect #CMD-4812',
    },
    {
      id: `${idSuffix}_mov_03`,
      product: PREVIEW_PRODUCTS[1],
      delta: -4,
      prev: 8,
      next: 4,
      reason: 'Commandes en ligne du week-end',
    },
    {
      id: `${idSuffix}_mov_04`,
      product: PREVIEW_PRODUCTS[2],
      delta: 25,
      prev: 0,
      next: 25,
      reason: 'Fabrication charcuterie du matin',
    },
  ];

  for (const m of initialMovements) {
    ledgerBatch.set(doc(db, 'stock_movements', m.id), {
      ownerUid,
      productId: m.product.id,
      productName: m.product.name,
      delta: m.delta,
      previousStock: m.prev,
      newStock: m.next,
      reason: m.reason,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await ledgerBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'stock_movements');
  }
}

export async function seedInitialWorkspaceData(ownerUid: string): Promise<void> {
  try {
    await setDoc(doc(db, 'boutiques', 'main'), {
      name: PREVIEW_BOUTIQUE.name,
      tagline: PREVIEW_BOUTIQUE.tagline,
      city: PREVIEW_BOUTIQUE.city,
      ownerUid,
      currency: 'EUR',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'boutiques/main');
  }

  await writeCatalogAndLedgers(ownerUid, 'bch');
}

export async function applyBoucheriePresetToExistingStore(params: {
  ownerUid: string;
  existingProducts: Product[];
  existingSales: SaleRecord[];
  existingMovements: StockMovement[];
  isAdmin: boolean;
}): Promise<void> {
  const {
    ownerUid,
    existingProducts,
    existingSales,
    existingMovements,
    isAdmin,
  } = params;

  try {
    await updateDoc(doc(db, 'boutiques', 'main'), {
      name: PREVIEW_BOUTIQUE.name,
      tagline: PREVIEW_BOUTIQUE.tagline,
      city: PREVIEW_BOUTIQUE.city,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'boutiques/main');
  }

  for (const prod of existingProducts) {
    try {
      await deleteDoc(doc(db, 'products', prod.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${prod.id}`);
    }
  }

  if (isAdmin) {
    for (const s of existingSales) {
      try {
        await deleteDoc(doc(db, 'sales_records', s.id));
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `sales_records/${s.id}`,
        );
      }
    }
    for (const m of existingMovements) {
      try {
        await deleteDoc(doc(db, 'stock_movements', m.id));
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `stock_movements/${m.id}`,
        );
      }
    }
  }

  const suffix = isAdmin ? 'bch' : `bch_${Date.now().toString(36)}`;
  await writeCatalogAndLedgers(ownerUid, suffix);
}
