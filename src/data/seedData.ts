import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BoutiqueConfig,
  ModuleKey,
  Product,
  ShopModule,
} from '../types';

export const HERO_IMAGE_URL =
  '/src/assets/images/hero_boutique_atelier_1795774275381.jpg';

export const STUDIO_IMAGE_OPTIONS = [
  {
    label: 'Vase grès ivoire',
    url: '/src/assets/images/product_ceramic_vase_1795774275390.jpg',
    category: 'Céramique',
  },
  {
    label: 'Lampe laiton & opaline',
    url: '/src/assets/images/product_brass_lamp_1795774275658.jpg',
    category: 'Luminaire',
  },
  {
    label: 'Bougie ambrée santal',
    url: '/src/assets/images/product_amber_candle_1795774277123.jpg',
    category: 'Parfum d’intérieur',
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
  name: 'Maison Valmont',
  tagline:
    'Objets façonnés en petites séries : céramique de grès, luminaires en laiton brossé et parfums botaniques.',
  city: 'Lyon · Quartier Ainay',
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
      'Transforme la vitrine en boutique transactionnelle avec panier latéral, tunnel de commande et suivi client.',
    enabled: true,
  },
  {
    id: 'stock_badges',
    key: 'stock_badges',
    name: 'Indicateurs de stock vitrine',
    category: 'vitrine',
    description:
      'Affiche la disponibilité et les dernières pièces restantes directement sur les fiches produits publiques.',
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
    promoCode: 'ATELIER15',
    promoDiscountPct: 15,
  },
  {
    id: 'click_collect',
    key: 'click_collect',
    name: 'Click & Collect en boutique',
    category: 'logistique',
    description:
      'Propose aux clients le retrait gratuit à l’atelier sous délai configurable lors de la commande en ligne.',
    enabled: true,
    pickupDelayHours: 2,
  },
  {
    id: 'reviews',
    key: 'reviews',
    name: 'Avis clients vérifiés',
    category: 'vitrine',
    description:
      'Ajoute les notes et commentaires des acheteurs sur chaque page article avec formulaire de publication.',
    enabled: true,
  },
  {
    id: 'detailed_analytics',
    key: 'detailed_analytics',
    name: 'Analytics détaillées & Export CSV',
    category: 'analytics',
    description:
      'Débloque les graphiques de marge brute, performance par catégorie, canaux de vente et export comptable CSV.',
    enabled: true,
  },
  {
    id: 'low_stock_alerts',
    key: 'low_stock_alerts',
    name: 'Alertes stock & Journal d’audit',
    category: 'logistique',
    description:
      'Surveille les seuils critiques de réapprovisionnement et enregistre l’historique complet des mouvements.',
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
    id: 'prod_vase_albe',
    ownerUid: 'preview-owner',
    name: 'Vase Amphore Albâtre',
    sku: 'MV-CER-014',
    category: 'Céramique',
    description:
      'Tourné à la main en grès chamotté ivoire, cuit à haute température pour une texture minérale mate et étanche.',
    price: 128,
    costPrice: 48,
    stock: 14,
    lowStockThreshold: 5,
    imageUrl: '/src/assets/images/product_ceramic_vase_1795774275390.jpg',
    active: true,
    featured: true,
    salesCount: 38,
  },
  {
    id: 'prod_lampe_solstice',
    ownerUid: 'preview-owner',
    name: 'Lampe de Table Solstice',
    sku: 'MV-LUM-008',
    category: 'Luminaire',
    description:
      'Pied en laiton massif brossé à la main associé à une coupole en verre opalin soufflé diffusant une lumière chaude.',
    price: 295,
    costPrice: 125,
    stock: 3,
    lowStockThreshold: 5,
    imageUrl: '/src/assets/images/product_brass_lamp_1795774275658.jpg',
    active: true,
    featured: true,
    salesCount: 24,
  },
  {
    id: 'prod_bougie_santal',
    ownerUid: 'preview-owner',
    name: 'Bougie Santal & Ambre Fumé',
    sku: 'MV-PAR-021',
    category: 'Parfum d’intérieur',
    description:
      'Cire végétale de colza et d’abeille coulée en atelier dans un pot apothicaire ambré, mèche de bois crépitante.',
    price: 46,
    costPrice: 14,
    stock: 27,
    lowStockThreshold: 8,
    imageUrl: '/src/assets/images/product_amber_candle_1795774277123.jpg',
    active: true,
    featured: true,
    salesCount: 72,
  },
  {
    id: 'prod_pichet_argile',
    ownerUid: 'preview-owner',
    name: 'Pichet Sculptural Argile',
    sku: 'MV-CER-019',
    category: 'Céramique',
    description:
      'Pièce utilitaire aux lignes architecturales épurées, finition émail satiné intérieur pour le service de table.',
    price: 84,
    costPrice: 31,
    stock: 9,
    lowStockThreshold: 4,
    imageUrl: '/src/assets/images/product_ceramic_vase_1795774275390.jpg',
    active: true,
    featured: false,
    salesCount: 19,
  },
  {
    id: 'prod_applique_laiton',
    ownerUid: 'preview-owner',
    name: 'Liseuse Murale Brossée',
    sku: 'MV-LUM-012',
    category: 'Luminaire',
    description:
      'Bras articulé en laiton brut patiné, variateur rotatif intégré pour chevets ou bibliothèques.',
    price: 240,
    costPrice: 98,
    stock: 0,
    lowStockThreshold: 3,
    imageUrl: '/src/assets/images/product_brass_lamp_1795774275658.jpg',
    active: true,
    featured: false,
    salesCount: 15,
  },
  {
    id: 'prod_diffuseur_cedre',
    ownerUid: 'preview-owner',
    name: 'Brume d’Atelier Cèdre Blanc',
    sku: 'MV-PAR-029',
    category: 'Parfum d’intérieur',
    description:
      'Composition botanique de cèdre de l’Atlas, vétiver et écorce de bergamote dans un flacon ambré rechargeable.',
    price: 54,
    costPrice: 17,
    stock: 4,
    lowStockThreshold: 6,
    imageUrl: '/src/assets/images/product_amber_candle_1795774277123.jpg',
    active: true,
    featured: false,
    salesCount: 41,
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
    { id: 'sale_01', daysAgo: 13, prod: PREVIEW_PRODUCTS[0], qty: 2, channel: 'online' },
    { id: 'sale_02', daysAgo: 12, prod: PREVIEW_PRODUCTS[2], qty: 4, channel: 'in_store' },
    { id: 'sale_03', daysAgo: 10, prod: PREVIEW_PRODUCTS[1], qty: 1, channel: 'online' },
    { id: 'sale_04', daysAgo: 9, prod: PREVIEW_PRODUCTS[5], qty: 3, channel: 'click_collect' },
    { id: 'sale_05', daysAgo: 8, prod: PREVIEW_PRODUCTS[3], qty: 2, channel: 'online' },
    { id: 'sale_06', daysAgo: 6, prod: PREVIEW_PRODUCTS[2], qty: 5, channel: 'online' },
    { id: 'sale_07', daysAgo: 5, prod: PREVIEW_PRODUCTS[1], qty: 2, channel: 'click_collect' },
    { id: 'sale_08', daysAgo: 4, prod: PREVIEW_PRODUCTS[0], qty: 3, channel: 'online' },
    { id: 'sale_09', daysAgo: 3, prod: PREVIEW_PRODUCTS[4], qty: 1, channel: 'in_store' },
    { id: 'sale_10', daysAgo: 2, prod: PREVIEW_PRODUCTS[2], qty: 6, channel: 'online' },
    { id: 'sale_11', daysAgo: 1, prod: PREVIEW_PRODUCTS[1], qty: 1, channel: 'online' },
    { id: 'sale_12', daysAgo: 0, prod: PREVIEW_PRODUCTS[0], qty: 2, channel: 'click_collect' },
  ] as const;

  for (const s of sampleSales) {
    const revenue = Number((s.prod.price * s.qty).toFixed(2));
    const margin = Number(((s.prod.price - s.prod.costPrice) * s.qty).toFixed(2));
    ledgerBatch.set(doc(db, 'sales_records', s.id), {
      ownerUid,
      orderId: `ORD-HIST-${s.id.toUpperCase()}`,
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
      id: 'mov_01',
      product: PREVIEW_PRODUCTS[0],
      delta: 16,
      prev: 0,
      next: 16,
      reason: 'Réception atelier céramique',
    },
    {
      id: 'mov_02',
      product: PREVIEW_PRODUCTS[0],
      delta: -2,
      prev: 16,
      next: 14,
      reason: 'Commande en ligne #CMD-2026-101',
    },
    {
      id: 'mov_03',
      product: PREVIEW_PRODUCTS[1],
      delta: -2,
      prev: 5,
      next: 3,
      reason: 'Click & Collect #CMD-2026-102',
    },
    {
      id: 'mov_04',
      product: PREVIEW_PRODUCTS[2],
      delta: 30,
      prev: 0,
      next: 30,
      reason: 'Livraison cirier artisanal',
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
