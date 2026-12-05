import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BoutiqueConfig,
  ModuleKey,
  Page,
  Product,
  ProductReview,
  SaleRecord,
  ShopModule,
  ShopType,
  StockMovement,
} from '../types';
import { sanitizePageBlocksForStorage, sanitizeSlug, toPublicProduct } from '../utils/cms';

export interface StudioImageOption {
  label: string;
  url: string;
  category: string;
}

export interface ShopTypePreset {
  id: ShopType;
  label: string;
  shortLabel: string;
  sectorSummary: string;
  boutique: Omit<BoutiqueConfig, 'ownerUid' | 'updatedAt'>;
  heroImageUrl: string;
  heroHeadline: string;
  pickupPlaceText: string;
  promoCode: string;
  promoDiscountPct: number;
  pickupDelayHours: number;
  studioImages: StudioImageOption[];
  products: Product[];
  previewReview: ProductReview;
  movementReasons: [string, string, string, string];
}

export const SHOP_TYPE_PRESETS: Record<ShopType, ShopTypePreset> = {
  boucherie: {
    id: 'boucherie',
    label: 'Boucherie & Charcuterie',
    shortLabel: 'Boucherie',
    sectorSummary: 'Viandes maturées, volailles fermières et charcuterie maison.',
    boutique: {
      id: 'main',
      name: 'Boucherie Valmont',
      tagline:
        'Viandes maturées sur l’os en cave, volailles fermières Label Rouge et charcuterie artisanale préparées chaque matin.',
      city: 'Lyon · Halles & Rue Mercière',
      currency: 'EUR',
      shopType: 'boucherie',
    },
    heroImageUrl: '/src/assets/images/hero_boucherie_atelier_1795944254934.jpg',
    heroHeadline: 'L’exigence du terroir et de la maturation.',
    pickupPlaceText: 'au comptoir de la boucherie',
    promoCode: 'BOUCHERIE10',
    promoDiscountPct: 10,
    pickupDelayHours: 1,
    studioImages: [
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
    ],
    products: [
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
    ],
    previewReview: {
      id: 'rev_bch_1',
      productId: 'bch_cote_boeuf',
      authorName: 'Camille Laurent',
      rating: 5,
      comment:
        'Côte de bœuf maturée exceptionnelle, persillage généreux et tendreté remarquable.',
    },
    movementReasons: [
      'Sortie cave de maturation 45j',
      'Click & Collect #CMD-4812',
      'Commandes en ligne du week-end',
      'Fabrication charcuterie du matin',
    ],
  },

  boulangerie: {
    id: 'boulangerie',
    label: 'Boulangerie & Pâtisserie',
    shortLabel: 'Boulangerie',
    sectorSummary: 'Pains au levain naturel, viennoiseries AOP et pâtisserie fine.',
    boutique: {
      id: 'main',
      name: 'Maison Dubois Levain',
      tagline:
        'Farines moulues sur pierre, fermentation lente au levain liquide et beurre Charentes-Poitou AOP travaillé chaque nuit.',
      city: 'Paris · 11e Arrondissement',
      currency: 'EUR',
      shopType: 'boulangerie',
    },
    heroImageUrl: '/src/assets/images/hero_boulangerie_1795945060484.jpg',
    heroHeadline: 'Fermentation lente et fournil de quartier.',
    pickupPlaceText: 'au fournil',
    promoCode: 'FOURNIL10',
    promoDiscountPct: 10,
    pickupDelayHours: 1,
    studioImages: [
      {
        label: 'Pain au levain & croissants',
        url: '/src/assets/images/product_pain_levain_1795945059916.jpg',
        category: 'Pains au levain',
      },
      {
        label: 'Comptoir viennoiseries',
        url: '/src/assets/images/hero_boulangerie_1795945060484.jpg',
        category: 'Viennoiserie',
      },
    ],
    products: [
      {
        id: 'blg_tourte_levain',
        ownerUid: 'preview-owner',
        name: 'Tourte de Campagne au Levain (900 g)',
        sku: 'MD-PAI-001',
        category: 'Pains au levain',
        description:
          'Fermentation 24 heures sur levain sauvage, farine T80 biologique et croûte épaisse caramélisée sur sole de pierre.',
        price: 7.5,
        costPrice: 2.1,
        stock: 24,
        lowStockThreshold: 8,
        imageUrl: '/src/assets/images/product_pain_levain_1795945059916.jpg',
        active: true,
        featured: true,
        salesCount: 145,
      },
      {
        id: 'blg_coffret_croissants',
        ownerUid: 'preview-owner',
        name: 'Coffret 6 Croissants Beurre AOP',
        sku: 'MD-VIE-004',
        category: 'Viennoiserie',
        description:
          'Feuilletage croustillant doré au four chaque matin, pur beurre de baratte AOP Charentes-Poitou.',
        price: 13.5,
        costPrice: 4.2,
        stock: 6,
        lowStockThreshold: 8,
        imageUrl: '/src/assets/images/product_pain_levain_1795945059916.jpg',
        active: true,
        featured: true,
        salesCount: 98,
      },
      {
        id: 'blg_brioche_feuilletee',
        ownerUid: 'preview-owner',
        name: 'Brioche Feuilletée Fleur de Sel',
        sku: 'MD-VIE-009',
        category: 'Viennoiserie',
        description:
          'Pâte briochée tourée comme un croissant, cœur fondant caramélisé au sucre cassonade.',
        price: 16,
        costPrice: 4.8,
        stock: 11,
        lowStockThreshold: 5,
        imageUrl: '/src/assets/images/hero_boulangerie_1795945060484.jpg',
        active: true,
        featured: true,
        salesCount: 62,
      },
      {
        id: 'blg_pain_seigle',
        ownerUid: 'preview-owner',
        name: 'Pavé de Seigle & Graines Torréfiées',
        sku: 'MD-PAI-007',
        category: 'Pains au levain',
        description:
          'Seigle noir de montagne, lin brun, tournesol et sésame toasté, conservation optimale 5 jours.',
        price: 6.8,
        costPrice: 1.9,
        stock: 15,
        lowStockThreshold: 6,
        imageUrl: '/src/assets/images/product_pain_levain_1795945059916.jpg',
        active: true,
        featured: false,
        salesCount: 74,
      },
      {
        id: 'blg_box_brunch',
        ownerUid: 'preview-owner',
        name: 'Assortiment Brunch du Dimanche (4 pers.)',
        sku: 'MD-COF-012',
        category: 'Coffrets matin',
        description:
          '1 tourte au levain, 4 croissants, 4 pains au chocolat, confiture de framboise maison et beurre demi-sel.',
        price: 34,
        costPrice: 11.5,
        stock: 3,
        lowStockThreshold: 5,
        imageUrl: '/src/assets/images/product_pain_levain_1795945059916.jpg',
        active: true,
        featured: false,
        salesCount: 41,
      },
      {
        id: 'blg_tarte_bourdaloue',
        ownerUid: 'preview-owner',
        name: 'Tarte Amandine aux Poires (6 parts)',
        sku: 'MD-PAT-015',
        category: 'Pâtisserie',
        description:
          'Pâte sucrée aux amandes de Valence, crème frangipane légère et poires pochées à la vanille Bourbon.',
        price: 28,
        costPrice: 9.5,
        stock: 0,
        lowStockThreshold: 3,
        imageUrl: '/src/assets/images/hero_boulangerie_1795945060484.jpg',
        active: true,
        featured: false,
        salesCount: 29,
      },
    ],
    previewReview: {
      id: 'rev_blg_1',
      productId: 'blg_tourte_levain',
      authorName: 'Julien Mercier',
      rating: 5,
      comment:
        'Mie alvéolée parfumée et croûte bien dorée qui reste croustillante plusieurs jours.',
    },
    movementReasons: [
      'Fournée matinale 06h00',
      'Retrait Click & Collect matin',
      'Vente comptoir week-end',
      'Préparation coffrets brunch',
    ],
  },

  deco: {
    id: 'deco',
    label: 'Déco & Artisanat',
    shortLabel: 'Déco & Design',
    sectorSummary: 'Céramiques tournées main, luminaires laiton et parfums d’intérieur.',
    boutique: {
      id: 'main',
      name: 'Maison Valmont Atelier',
      tagline:
        'Objets façonnés en petites séries : céramique de grès, luminaires en laiton brossé et parfums botaniques.',
      city: 'Lyon · Quartier Ainay',
      currency: 'EUR',
      shopType: 'deco',
    },
    heroImageUrl: '/src/assets/images/hero_boutique_atelier_1795774275381.jpg',
    heroHeadline: 'Pièces durables pour intérieurs singuliers.',
    pickupPlaceText: 'à l’atelier',
    promoCode: 'ATELIER15',
    promoDiscountPct: 15,
    pickupDelayHours: 2,
    studioImages: [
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
    ],
    products: [
      {
        id: 'dec_vase_albe',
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
        id: 'dec_lampe_solstice',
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
        id: 'dec_bougie_santal',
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
        id: 'dec_pichet_argile',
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
        id: 'dec_applique_laiton',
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
        id: 'dec_diffuseur_cedre',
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
    ],
    previewReview: {
      id: 'rev_dec_1',
      productId: 'dec_vase_albe',
      authorName: 'Claire Moreau',
      rating: 5,
      comment:
        'Le grain du grès est superbe à la lumière du matin, finitions très soignées.',
    },
    movementReasons: [
      'Réception atelier céramique',
      'Commande en ligne #CMD-2026-101',
      'Click & Collect #CMD-2026-102',
      'Livraison cirier artisanal',
    ],
  },

  fleuriste: {
    id: 'fleuriste',
    label: 'Fleuriste & Botanique',
    shortLabel: 'Fleuriste',
    sectorSummary: 'Bouquets de saison, fleurs séchées et vases artisanaux.',
    boutique: {
      id: 'main',
      name: 'L’Atelier Botanique',
      tagline:
        'Compositions florales de saison issues de producteurs français, feuillages méditerranéens et contenants en grès.',
      city: 'Paris · Rue des Martyrs',
      currency: 'EUR',
      shopType: 'fleuriste',
    },
    heroImageUrl: '/src/assets/images/hero_fleuriste_1795945060681.jpg',
    heroHeadline: 'Botanique vivante et tiges de saison.',
    pickupPlaceText: 'à l’atelier floral',
    promoCode: 'FLORA12',
    promoDiscountPct: 12,
    pickupDelayHours: 2,
    studioImages: [
      {
        label: 'Bouquet pivoines & olivier',
        url: '/src/assets/images/product_bouquet_fleurs_1795945061150.jpg',
        category: 'Bouquets frais',
      },
      {
        label: 'Vase grès & séchées',
        url: '/src/assets/images/product_ceramic_vase_1795774275390.jpg',
        category: 'Fleurs séchées',
      },
      {
        label: 'Bougie botanique',
        url: '/src/assets/images/product_amber_candle_1795774277123.jpg',
        category: 'Senteurs',
      },
    ],
    products: [
      {
        id: 'flr_bouquet_pivoines',
        ownerUid: 'preview-owner',
        name: 'Bouquet Pivoines Ivoire & Olivier',
        sku: 'AB-BOU-001',
        category: 'Bouquets frais',
        description:
          'Pivoines françaises à cœur généreux liées avec branches d’olivier et eucalyptus cinerea, emballage kraft recyclé.',
        price: 58,
        costPrice: 23,
        stock: 12,
        lowStockThreshold: 4,
        imageUrl: '/src/assets/images/product_bouquet_fleurs_1795945061150.jpg',
        active: true,
        featured: true,
        salesCount: 68,
      },
      {
        id: 'flr_vase_sechees',
        ownerUid: 'preview-owner',
        name: 'Vase Grès & Herbier de Pampa',
        sku: 'AB-SEC-004',
        category: 'Fleurs séchées',
        description:
          'Vase en céramique tournée accompagné d’un assemblage durable de pavots séchés, avoine dorée et eucalyptus.',
        price: 76,
        costPrice: 30,
        stock: 8,
        lowStockThreshold: 4,
        imageUrl: '/src/assets/images/product_ceramic_vase_1795774275390.jpg',
        active: true,
        featured: true,
        salesCount: 44,
      },
      {
        id: 'flr_bougie_figuier',
        ownerUid: 'preview-owner',
        name: 'Bougie Botanique Feuille de Figuier',
        sku: 'AB-SEN-011',
        category: 'Senteurs',
        description:
          'Notes vertes de figuier sauvage et bois blanc sur cire de colza 100% végétale, 50h de diffusion.',
        price: 42,
        costPrice: 14,
        stock: 19,
        lowStockThreshold: 6,
        imageUrl: '/src/assets/images/product_amber_candle_1795774277123.jpg',
        active: true,
        featured: true,
        salesCount: 53,
      },
      {
        id: 'flr_grand_bouquet',
        ownerUid: 'preview-owner',
        name: 'Grand Bouquet Réception de Saison',
        sku: 'AB-BOU-008',
        category: 'Bouquets frais',
        description:
          'Format généreux de 25 tiges sélectionnées le matin même au marché de Rungis auprès de horticulteurs locaux.',
        price: 88,
        costPrice: 36,
        stock: 3,
        lowStockThreshold: 5,
        imageUrl: '/src/assets/images/product_bouquet_fleurs_1795945061150.jpg',
        active: true,
        featured: false,
        salesCount: 31,
      },
      {
        id: 'flr_abonnement_mensuel',
        ownerUid: 'preview-owner',
        name: 'Duo Vase & Composition Hebdomadaire',
        sku: 'AB-SEC-014',
        category: 'Fleurs séchées',
        description:
          'Contenant artisanal en grès mat assorti d’une botte de feuillages stabilisés prêts à poser.',
        price: 94,
        costPrice: 38,
        stock: 0,
        lowStockThreshold: 3,
        imageUrl: '/src/assets/images/product_ceramic_vase_1795774275390.jpg',
        active: true,
        featured: false,
        salesCount: 18,
      },
      {
        id: 'flr_couronne_eucalyptus',
        ownerUid: 'preview-owner',
        name: 'Botte d’Eucalyptus & Olivier Stabilisé',
        sku: 'AB-BOU-019',
        category: 'Bouquets frais',
        description:
          'Feuillage aromatique séchant naturellement sans perte de couleur, idéal pour grandes pièces à vivre.',
        price: 34,
        costPrice: 12,
        stock: 5,
        lowStockThreshold: 6,
        imageUrl: '/src/assets/images/product_bouquet_fleurs_1795945061150.jpg',
        active: true,
        featured: false,
        salesCount: 49,
      },
    ],
    previewReview: {
      id: 'rev_flr_1',
      productId: 'flr_bouquet_pivoines',
      authorName: 'Sophie Delacroix',
      rating: 5,
      comment:
        'Les pivoines se sont ouvertes magnifiquement pendant plus d’une semaine, parfum très délicat.',
    },
    movementReasons: [
      'Arrivage marché floral 05h30',
      'Livraison bouquet commande en ligne',
      'Retrait Click & Collect atelier',
      'Réassort vases céramique',
    ],
  },

  epicerie: {
    id: 'epicerie',
    label: 'Épicerie Fine & Cave',
    shortLabel: 'Épicerie Fine',
    sectorSummary: 'Huiles d’olive de domaine, condiments, fromages et accords gourmets.',
    boutique: {
      id: 'main',
      name: 'L’Épicerie Bonnet',
      tagline:
        'Sélection exigeante de producteurs indépendants : huiles première pression, condiments truffés et charcuteries de terroir.',
      city: 'Bordeaux · Quartier Chartrons',
      currency: 'EUR',
      shopType: 'epicerie',
    },
    heroImageUrl: '/src/assets/images/hero_epicerie_fine_1795945061184.jpg',
    heroHeadline: 'Récoltes de domaine et table de terroir.',
    pickupPlaceText: 'au comptoir de l’épicerie',
    promoCode: 'GOURMET15',
    promoDiscountPct: 15,
    pickupDelayHours: 2,
    studioImages: [
      {
        label: 'Huile d’olive & tapenade',
        url: '/src/assets/images/product_epicerie_huile_1795945063112.jpg',
        category: 'Huiles & Condiments',
      },
      {
        label: 'Terrine & saucisson',
        url: '/src/assets/images/product_terrine_charcuterie_1795944255994.jpg',
        category: 'Salaisons',
      },
      {
        label: 'Pain & accompagnements',
        url: '/src/assets/images/product_pain_levain_1795945059916.jpg',
        category: 'Pantry & Pains',
      },
    ],
    products: [
      {
        id: 'epi_huile_oliveraie',
        ownerUid: 'preview-owner',
        name: 'Huile d’Olive Extra Vierge L’Oliveraie (750 ml)',
        sku: 'EB-HUI-001',
        category: 'Huiles & Condiments',
        description:
          'Première pression à froid en Provence, fruité vert intense aux notes d’artichaut cru et d’amande fraîche.',
        price: 34,
        costPrice: 14,
        stock: 18,
        lowStockThreshold: 6,
        imageUrl: '/src/assets/images/product_epicerie_huile_1795945063112.jpg',
        active: true,
        featured: true,
        salesCount: 81,
      },
      {
        id: 'epi_coffret_tapenade',
        ownerUid: 'preview-owner',
        name: 'Duo Tapenade Noire & Fleur de Sel',
        sku: 'EB-HUI-006',
        category: 'Huiles & Condiments',
        description:
          'Olives de Nyons AOP broyées à la meule avec câpres et anchois, accompagnées de fleur de sel récoltée à la main.',
        price: 22,
        costPrice: 8.5,
        stock: 4,
        lowStockThreshold: 6,
        imageUrl: '/src/assets/images/product_epicerie_huile_1795945063112.jpg',
        active: true,
        featured: true,
        salesCount: 63,
      },
      {
        id: 'epi_coffret_terroir',
        ownerUid: 'preview-owner',
        name: 'Coffret Dégustation Terrine & Saucisson',
        sku: 'EB-SAL-010',
        category: 'Salaisons',
        description:
          'Terrine aux pistaches torréfiées, saucisson sec d’Ardèche affiné 8 semaines et moutarde à l’ancienne.',
        price: 36,
        costPrice: 14,
        stock: 11,
        lowStockThreshold: 5,
        imageUrl: '/src/assets/images/product_terrine_charcuterie_1795944255994.jpg',
        active: true,
        featured: true,
        salesCount: 52,
      },
      {
        id: 'epi_panier_matin',
        ownerUid: 'preview-owner',
        name: 'Assortiment Petit-Déjeuner Confiture & Beurre',
        sku: 'EB-PAN-014',
        category: 'Pantry & Pains',
        description:
          'Confiture de framboises cuite au chaudron de cuivre, beurre de baratte salé et miche artisanale.',
        price: 27,
        costPrice: 10.5,
        stock: 9,
        lowStockThreshold: 4,
        imageUrl: '/src/assets/images/product_pain_levain_1795945059916.jpg',
        active: true,
        featured: false,
        salesCount: 37,
      },
      {
        id: 'epi_huile_truffee',
        ownerUid: 'preview-owner',
        name: 'Grand Cru d’Olive & Truffe Noire (250 ml)',
        sku: 'EB-HUI-019',
        category: 'Huiles & Condiments',
        description:
          'Macération naturelle de truffe noire du Périgord dans une huile monovariétale douce.',
        price: 44,
        costPrice: 19,
        stock: 0,
        lowStockThreshold: 4,
        imageUrl: '/src/assets/images/product_epicerie_huile_1795945063112.jpg',
        active: true,
        featured: false,
        salesCount: 28,
      },
      {
        id: 'epi_planche_apero',
        ownerUid: 'preview-owner',
        name: 'Panier Apéritif des Chartrons',
        sku: 'EB-SAL-022',
        category: 'Salaisons',
        description:
          'Saucisson fermier, terrine forestière, olives marinées et crackers au romarin pour 4 convives.',
        price: 49,
        costPrice: 19.5,
        stock: 5,
        lowStockThreshold: 6,
        imageUrl: '/src/assets/images/product_terrine_charcuterie_1795944255994.jpg',
        active: true,
        featured: false,
        salesCount: 45,
      },
    ],
    previewReview: {
      id: 'rev_epi_1',
      productId: 'epi_huile_oliveraie',
      authorName: 'Antoine Girard',
      rating: 5,
      comment:
        'Huile d’olive très aromatique, parfaite en finition sur des légumes rôtis ou du pain grillé.',
    },
    movementReasons: [
      'Réception domaine oléicole Provence',
      'Expédition commande en ligne',
      'Click & Collect comptoir',
      'Vente dégustation boutique',
    ],
  },
};

export const SHOP_TYPE_LIST: ShopTypePreset[] = [
  SHOP_TYPE_PRESETS.boucherie,
  SHOP_TYPE_PRESETS.boulangerie,
  SHOP_TYPE_PRESETS.deco,
  SHOP_TYPE_PRESETS.fleuriste,
  SHOP_TYPE_PRESETS.epicerie,
];

export const DEFAULT_SHOP_TYPE: ShopType = 'boucherie';

export const PREVIEW_BOUTIQUE: BoutiqueConfig = {
  ...SHOP_TYPE_PRESETS[DEFAULT_SHOP_TYPE].boutique,
  ownerUid: 'preview-owner',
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
      'Affiche la disponibilité et les dernières pièces restantes directement sur les articles exposés.',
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
    promoCode: SHOP_TYPE_PRESETS[DEFAULT_SHOP_TYPE].promoCode,
    promoDiscountPct: SHOP_TYPE_PRESETS[DEFAULT_SHOP_TYPE].promoDiscountPct,
  },
  {
    id: 'click_collect',
    key: 'click_collect',
    name: 'Click & Collect en boutique',
    category: 'logistique',
    description:
      'Propose aux clients le retrait coupe-file sur place sous délai configurable lors de la commande.',
    enabled: true,
    pickupDelayHours: SHOP_TYPE_PRESETS[DEFAULT_SHOP_TYPE].pickupDelayHours,
  },
  {
    id: 'reviews',
    key: 'reviews',
    name: 'Avis clients vérifiés',
    category: 'vitrine',
    description:
      'Ajoute les notes et commentaires des clients sur chaque fiche produit.',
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

export const PREVIEW_PRODUCTS: Product[] = SHOP_TYPE_PRESETS[DEFAULT_SHOP_TYPE].products;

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

export function moduleDocIdForSite(siteId: string, key: ModuleKey): string {
  return siteId === 'main' ? key : `${siteId}__${key}`;
}

export function buildDefaultPagesForPreset(
  ownerUid: string,
  preset: ShopTypePreset,
  idSuffix: string,
  siteId = 'main',
): Page[] {
  return [
    {
      id: `${idSuffix}_page_home`,
      ownerUid,
      siteId,
      title: 'Accueil',
      slug: 'home',
      isHomepage: true,
      published: true,
      order: 0,
      isDemo: true,
      blocks: [
        {
          id: 'blk_hero_1',
          type: 'hero',
          title: preset.heroHeadline,
          subtitle: `${preset.boutique.city} · ${preset.label}`,
          content: preset.boutique.tagline,
          imageUrl: preset.heroImageUrl,
          buttonText: 'Explorer la collection',
          buttonUrl: '#collection',
        },
        {
          id: 'blk_prod_1',
          type: 'productgrid',
          title: 'Sélection de la Maison',
          subtitle: 'Pièces phares et nouveautés du moment',
          settings: { onlyFeatured: false },
        },
        {
          id: 'blk_faq_1',
          type: 'faq',
          title: 'Questions fréquentes',
          items: [
            {
              id: 'f1',
              question: 'Quels sont les délais de préparation pour le Click & Collect ?',
              answer: `Les commandes sont préparées sous ${preset.pickupDelayHours} heure(s) aux horaires d’ouverture de la boutique.`,
            },
            {
              id: 'f2',
              question: 'Comment appliquer un code promotionnel ?',
              answer: `Saisissez votre code (ex: ${preset.promoCode}) directement dans le panier avant de valider votre commande.`,
            },
          ],
        },
      ],
    },
    {
      id: `${idSuffix}_page_catalog`,
      ownerUid,
      siteId,
      title: 'Catalogue',
      slug: 'catalog',
      isHomepage: false,
      published: true,
      order: 1,
      isDemo: true,
      blocks: [
        {
          id: 'blk_prod_catalog',
          type: 'productgrid',
          title: 'Catalogue Général',
          subtitle: 'Découvrez l’ensemble de nos articles disponibles en boutique.',
          settings: { onlyFeatured: false },
        },
      ],
    },
    {
      id: `${idSuffix}_page_contact`,
      ownerUid,
      siteId,
      title: 'Contact & Atelier',
      slug: 'contact',
      isHomepage: false,
      published: true,
      order: 2,
      isDemo: true,
      blocks: [
        {
          id: 'blk_rt_contact',
          type: 'richtext',
          title: 'Venir nous rendre visite',
          content: `Nous vous accueillons avec plaisir à l’atelier situé à ${preset.boutique.city}. Pour toute commande sur-mesure ou question concernant nos articles, utilisez le formulaire ci-dessous.`,
        },
        {
          id: 'blk_form_1',
          type: 'contactform',
          title: 'Envoyez-nous un message',
          buttonText: 'Envoyer le message',
        },
      ],
    },
  ];
}

export function buildPreviewPagesForPreset(shopType: ShopType): Page[] {
  const preset = SHOP_TYPE_PRESETS[shopType];
  return buildDefaultPagesForPreset('preview-owner', preset, `preview_${preset.id}`);
}

async function writeCatalogAndLedgersForPreset(
  ownerUid: string,
  preset: ShopTypePreset,
  idSuffix: string,
  siteId = 'main',
): Promise<void> {
  const catalogBatch = writeBatch(db);

  for (const mod of DEFAULT_MODULES_TEMPLATE) {
    const modDocId = moduleDocIdForSite(siteId, mod.key);
    const payload: Record<string, unknown> = {
      siteId,
      key: mod.key,
      ownerUid,
      name: mod.name,
      category: mod.category,
      description: mod.description,
      enabled: mod.enabled,
      updatedAt: serverTimestamp(),
    };
    if (mod.key === 'promotions') {
      payload.promoCode = preset.promoCode;
      payload.promoDiscountPct = preset.promoDiscountPct;
    } else if (mod.key === 'click_collect') {
      payload.pickupDelayHours = preset.pickupDelayHours;
    } else if (mod.defaultLowStockThreshold !== undefined) {
      payload.defaultLowStockThreshold = mod.defaultLowStockThreshold;
    }
    catalogBatch.set(doc(db, 'modules', modDocId), payload);
  }

  const prodPrefix = siteId === 'main' ? '' : `${siteId}__`;
  for (const prod of preset.products) {
    const prodId = `${prodPrefix}${prod.id}`;
    const fullProd: Product = {
      ...prod,
      id: prodId,
      siteId,
      ownerUid,
      isDemo: true,
    };
    catalogBatch.set(doc(db, 'products', prodId), {
      siteId,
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
      salesCount: fullProd.salesCount,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const pubProd = toPublicProduct(fullProd, true);
    catalogBatch.set(doc(db, 'public_products', prodId), {
      siteId,
      ownerUid: pubProd.ownerUid,
      name: pubProd.name,
      sku: pubProd.sku,
      category: pubProd.category,
      description: pubProd.description,
      price: pubProd.price,
      availability: pubProd.availability,
      publicStock: pubProd.publicStock,
      imageUrl: pubProd.imageUrl,
      active: pubProd.active,
      featured: pubProd.featured,
      isDemo: true,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await catalogBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }

  const pagesBatch = writeBatch(db);
  const pagePrefix = siteId === 'main' ? idSuffix : `${siteId}_${idSuffix}`;
  const defaultPages = buildDefaultPagesForPreset(ownerUid, preset, pagePrefix, siteId);

  for (const page of defaultPages) {
    pagesBatch.set(doc(db, 'pages', page.id), {
      ownerUid,
      siteId,
      title: page.title,
      slug: sanitizeSlug(page.slug),
      isHomepage: page.isHomepage,
      published: page.published,
      order: page.order,
      blocks: page.blocks,
      isDemo: true,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await pagesBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'pages');
  }

  const ledgerBatch = writeBatch(db);
  const p = preset.products;

  const sampleSales = [
    { id: `${pagePrefix}_sale_01`, daysAgo: 13, prod: p[0], qty: 3, channel: 'click_collect' },
    { id: `${pagePrefix}_sale_02`, daysAgo: 12, prod: p[2], qty: 5, channel: 'in_store' },
    { id: `${pagePrefix}_sale_03`, daysAgo: 10, prod: p[1], qty: 4, channel: 'online' },
    { id: `${pagePrefix}_sale_04`, daysAgo: 9, prod: p[5], qty: 4, channel: 'click_collect' },
    { id: `${pagePrefix}_sale_05`, daysAgo: 8, prod: p[3], qty: 5, channel: 'in_store' },
    { id: `${pagePrefix}_sale_06`, daysAgo: 6, prod: p[2], qty: 6, channel: 'online' },
    { id: `${pagePrefix}_sale_07`, daysAgo: 5, prod: p[0], qty: 2, channel: 'click_collect' },
    { id: `${pagePrefix}_sale_08`, daysAgo: 4, prod: p[3], qty: 4, channel: 'online' },
    { id: `${pagePrefix}_sale_09`, daysAgo: 3, prod: p[4], qty: 3, channel: 'in_store' },
    { id: `${pagePrefix}_sale_10`, daysAgo: 2, prod: p[1], qty: 5, channel: 'click_collect' },
    { id: `${pagePrefix}_sale_11`, daysAgo: 1, prod: p[0], qty: 4, channel: 'online' },
    { id: `${pagePrefix}_sale_12`, daysAgo: 0, prod: p[5], qty: 3, channel: 'click_collect' },
  ] as const;

  for (const s of sampleSales) {
    const revenue = Number((s.prod.price * s.qty).toFixed(2));
    const margin = Number(((s.prod.price - s.prod.costPrice) * s.qty).toFixed(2));
    ledgerBatch.set(doc(db, 'sales_records', s.id), {
      siteId,
      ownerUid,
      orderId: `ORD-${preset.id.toUpperCase()}-${s.id.slice(-7).toUpperCase()}`,
      productId: `${prodPrefix}${s.prod.id}`,
      productName: s.prod.name,
      category: s.prod.category,
      quantity: s.qty,
      unitPrice: s.prod.price,
      unitCost: s.prod.costPrice,
      revenue,
      margin,
      channel: s.channel,
      dateKey: getPastDateKey(s.daysAgo),
      isDemo: true,
      createdAt: serverTimestamp(),
    });
  }

  const reasons = preset.movementReasons;
  const initialMovements = [
    {
      id: `${pagePrefix}_mov_01`,
      product: p[0],
      delta: p[0].stock + 3,
      prev: 0,
      next: p[0].stock + 3,
      reason: reasons[0],
    },
    {
      id: `${pagePrefix}_mov_02`,
      product: p[0],
      delta: -3,
      prev: p[0].stock + 3,
      next: p[0].stock,
      reason: reasons[1],
    },
    {
      id: `${pagePrefix}_mov_03`,
      product: p[1],
      delta: -4,
      prev: p[1].stock + 4,
      next: p[1].stock,
      reason: reasons[2],
    },
    {
      id: `${pagePrefix}_mov_04`,
      product: p[2],
      delta: p[2].stock,
      prev: 0,
      next: p[2].stock,
      reason: reasons[3],
    },
  ];

  for (const m of initialMovements) {
    ledgerBatch.set(doc(db, 'stock_movements', m.id), {
      siteId,
      ownerUid,
      productId: `${prodPrefix}${m.product.id}`,
      productName: m.product.name,
      delta: m.delta,
      previousStock: m.prev,
      newStock: m.next,
      reason: m.reason,
      isDemo: true,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await ledgerBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'stock_movements');
  }
}

export async function seedInitialWorkspaceData(
  ownerUid: string,
  shopType: ShopType = DEFAULT_SHOP_TYPE,
  siteId = 'main',
): Promise<void> {
  const preset = SHOP_TYPE_PRESETS[shopType];
  try {
    await setDoc(doc(db, 'boutiques', siteId), {
      name: preset.boutique.name,
      tagline: preset.boutique.tagline,
      city: preset.boutique.city,
      ownerUid,
      currency: 'EUR',
      shopType: preset.id,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `boutiques/${siteId}`);
  }

  await writeCatalogAndLedgersForPreset(ownerUid, preset, preset.id.slice(0, 3), siteId);
}

/**
 * Crée une nouvelle boutique multi-tenant indépendante.
 * Si includeDemoCatalog vaut false, aucune donnée fictive n'est injectée :
 * seuls la boutique, les modules essentiels et une page d'accueil vierge sont créés.
 */
export async function createNewBoutiqueStore(params: {
  siteId: string;
  ownerUid: string;
  name: string;
  tagline: string;
  city: string;
  shopType: ShopType;
  includeDemoCatalog: boolean;
}): Promise<void> {
  const { siteId, ownerUid, name, tagline, city, shopType, includeDemoCatalog } = params;
  const cleanSiteId = sanitizeId(siteId, 48).toLowerCase();
  const preset = SHOP_TYPE_PRESETS[shopType];

  try {
    await setDoc(doc(db, 'boutiques', cleanSiteId), {
      name: sanitizeText(name, 80) || preset.boutique.name,
      tagline: sanitizeText(tagline, 160) || preset.boutique.tagline,
      city: sanitizeText(city, 60) || preset.boutique.city,
      ownerUid,
      currency: 'EUR',
      shopType,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `boutiques/${cleanSiteId}`);
  }

  if (includeDemoCatalog) {
    await writeCatalogAndLedgersForPreset(ownerUid, preset, preset.id.slice(0, 3), cleanSiteId);
    return;
  }

  const batch = writeBatch(db);
  for (const mod of DEFAULT_MODULES_TEMPLATE) {
    const modDocId = moduleDocIdForSite(cleanSiteId, mod.key);
    const payload: Record<string, unknown> = {
      siteId: cleanSiteId,
      key: mod.key,
      ownerUid,
      name: mod.name,
      category: mod.category,
      description: mod.description,
      enabled: mod.enabled,
      updatedAt: serverTimestamp(),
    };
    if (mod.key === 'promotions') {
      payload.promoCode = 'BIENVENUE10';
      payload.promoDiscountPct = 10;
    } else if (mod.key === 'click_collect') {
      payload.pickupDelayHours = 2;
    } else if (mod.defaultLowStockThreshold !== undefined) {
      payload.defaultLowStockThreshold = mod.defaultLowStockThreshold;
    }
    batch.set(doc(db, 'modules', modDocId), payload);
  }

  batch.set(doc(db, 'pages', `${cleanSiteId}_page_home`), {
    ownerUid,
    siteId: cleanSiteId,
    title: 'Accueil',
    slug: 'home',
    isHomepage: true,
    published: true,
    order: 0,
    isDemo: false,
    blocks: [
      {
        id: `blk_${cleanSiteId}_hero`,
        type: 'hero',
        title: sanitizeText(name, 80) || 'Bienvenue dans votre boutique',
        subtitle: sanitizeText(city, 60) || 'Boutique',
        content: sanitizeText(tagline, 160) || 'Ajoutez vos premiers articles depuis l’Espace Propriétaire.',
        buttonText: 'Découvrir le catalogue',
        buttonUrl: '#collection',
      },
      {
        id: `blk_${cleanSiteId}_grid`,
        type: 'productgrid',
        title: 'Catalogue',
        subtitle: 'Nos articles disponibles',
        settings: { onlyFeatured: false },
      },
    ],
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `boutiques/${cleanSiteId}`);
  }
}

export interface PresetSwitchResult {
  importedProductsCount: number;
  preservedPagesCount: number;
  preservedProductsCount: number;
}

export function planNonDestructivePresetProducts(
  preset: ShopTypePreset,
  existingProducts: Product[],
): Product[] {
  const existingIds = new Set(existingProducts.map((p) => p.id));
  const existingSkus = new Set(existingProducts.map((p) => p.sku.toUpperCase()));
  return preset.products.filter(
    (p) => !existingIds.has(p.id) && !existingSkus.has(p.sku.toUpperCase()),
  );
}

/**
 * Non-destructive shop preset switch:
 * - Updates store sector identity (`boutiques/main`) and promo/pickup module defaults.
 * - NEVER deletes custom pages, real products, or commercial histories (`sales_records`, `stock_movements`).
 * - Optionally imports missing demo products from the chosen preset (`importDemoCatalog`).
 */
export async function applyShopTypePresetToExistingStore(params: {
  siteId?: string;
  ownerUid: string;
  shopType: ShopType;
  existingProducts: Product[];
  existingPages: Page[];
  existingModules?: ShopModule[];
  importDemoCatalog?: boolean;
  exposeExactStock?: boolean;
}): Promise<PresetSwitchResult> {
  const {
    siteId = 'main',
    ownerUid,
    shopType,
    existingProducts,
    existingPages,
    existingModules = [],
    importDemoCatalog = false,
    exposeExactStock = true,
  } = params;

  const preset = SHOP_TYPE_PRESETS[shopType];

  try {
    await updateDoc(doc(db, 'boutiques', siteId), {
      name: preset.boutique.name,
      tagline: preset.boutique.tagline,
      city: preset.boutique.city,
      shopType: preset.id,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `boutiques/${siteId}`);
  }

  // Update sector promo/pickup defaults gently without removing existing modules
  const modBatch = writeBatch(db);
  let hasModUpdates = false;
  const promoModId = moduleDocIdForSite(siteId, 'promotions');
  const ccModId = moduleDocIdForSite(siteId, 'click_collect');
  if (existingModules.some((m) => m.id === promoModId || m.key === 'promotions')) {
    const existingMod = existingModules.find((m) => m.key === 'promotions');
    modBatch.update(doc(db, 'modules', existingMod?.id || promoModId), {
      promoCode: preset.promoCode,
      promoDiscountPct: preset.promoDiscountPct,
      updatedAt: serverTimestamp(),
    });
    hasModUpdates = true;
  }
  if (existingModules.some((m) => m.id === ccModId || m.key === 'click_collect')) {
    const existingMod = existingModules.find((m) => m.key === 'click_collect');
    modBatch.update(doc(db, 'modules', existingMod?.id || ccModId), {
      pickupDelayHours: preset.pickupDelayHours,
      updatedAt: serverTimestamp(),
    });
    hasModUpdates = true;
  }
  if (hasModUpdates) {
    try {
      await modBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'modules');
    }
  }

  let importedProductsCount = 0;
  if (importDemoCatalog) {
    const missingDemoProducts = planNonDestructivePresetProducts(
      preset,
      existingProducts,
    );
    if (missingDemoProducts.length > 0) {
      const batch = writeBatch(db);
      const prodPrefix = siteId === 'main' ? '' : `${siteId}__`;
      for (const prod of missingDemoProducts) {
        const prodId = `${prodPrefix}${prod.id}`;
        const demoProd: Product = { ...prod, id: prodId, siteId, ownerUid, isDemo: true };
        batch.set(doc(db, 'products', prodId), {
          siteId,
          ownerUid,
          name: demoProd.name,
          sku: demoProd.sku,
          category: demoProd.category,
          description: demoProd.description,
          price: demoProd.price,
          costPrice: demoProd.costPrice,
          stock: demoProd.stock,
          lowStockThreshold: demoProd.lowStockThreshold,
          imageUrl: demoProd.imageUrl,
          active: demoProd.active,
          featured: demoProd.featured,
          salesCount: demoProd.salesCount,
          isDemo: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const pub = toPublicProduct(demoProd, exposeExactStock);
        batch.set(doc(db, 'public_products', prodId), {
          siteId,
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
          isDemo: true,
          updatedAt: serverTimestamp(),
        });
        importedProductsCount += 1;
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'products');
      }
    }
  }

  return {
    importedProductsCount,
    preservedPagesCount: existingPages.length,
    preservedProductsCount: existingProducts.length,
  };
}

/**
 * Deletes ONLY records flagged `isDemo === true`.
 * Never touches real products, custom/edited pages, active homepage, or real sales/stock history.
 */
export async function removeDemoDataFromStore(params: {
  existingProducts: Product[];
  existingSales: SaleRecord[];
  existingMovements: StockMovement[];
}): Promise<{ removedProducts: number; removedSales: number; removedMovements: number }> {
  const { existingProducts, existingSales, existingMovements } = params;
  const demoProducts = existingProducts.filter((p) => p.isDemo === true);
  const demoSales = existingSales.filter((s) => s.isDemo === true);
  const demoMovements = existingMovements.filter((m) => m.isDemo === true);

  for (const prod of demoProducts) {
    try {
      await deleteDoc(doc(db, 'products', prod.id));
      await deleteDoc(doc(db, 'public_products', prod.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${prod.id}`);
    }
  }

  for (const s of demoSales) {
    try {
      await deleteDoc(doc(db, 'sales_records', s.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sales_records/${s.id}`);
    }
  }

  for (const m of demoMovements) {
    try {
      await deleteDoc(doc(db, 'stock_movements', m.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stock_movements/${m.id}`);
    }
  }

  return {
    removedProducts: demoProducts.length,
    removedSales: demoSales.length,
    removedMovements: demoMovements.length,
  };
}

export interface MigrationPlan {
  productsToSyncPublic: Product[];
  pagesToBackfillSiteId: Page[];
  homepageToPromoteId: string | null;
  needsDefaultHomepage: boolean;
}

export function buildNonDestructiveMigrationPlan(params: {
  products: Product[];
  publicProductIds: Set<string>;
  pages: Page[];
}): MigrationPlan {
  const { products, publicProductIds, pages } = params;
  const productsToSyncPublic = products.filter((p) => !publicProductIds.has(p.id));
  const pagesToBackfillSiteId = pages.filter((p) => !p.siteId);

  let homepageToPromoteId: string | null = null;
  const hasHomepage = pages.some((p) => p.isHomepage === true);
  if (!hasHomepage && pages.length > 0) {
    const candidate = pages.find((p) => p.published) || pages[0];
    homepageToPromoteId = candidate.id;
  }

  return {
    productsToSyncPublic,
    pagesToBackfillSiteId,
    homepageToPromoteId,
    needsDefaultHomepage: pages.length === 0,
  };
}

/**
 * Idempotent non-destructive migration for stores initialized before public_products / siteId pages.
 */
export async function migrateExistingStoreData(params: {
  siteId?: string;
  ownerUid: string;
  shopType: ShopType;
  products: Product[];
  publicProductIds: Set<string>;
  pages: Page[];
  exposeExactStock: boolean;
}): Promise<{ syncedPublicProducts: number; updatedPages: number; createdHomepage: boolean }> {
  const { siteId = 'main', ownerUid, shopType, products, publicProductIds, pages, exposeExactStock } = params;
  const plan = buildNonDestructiveMigrationPlan({
    products,
    publicProductIds,
    pages,
  });

  let syncedPublicProducts = 0;
  let updatedPages = 0;
  let createdHomepage = false;

  if (
    plan.productsToSyncPublic.length === 0 &&
    plan.pagesToBackfillSiteId.length === 0 &&
    !plan.homepageToPromoteId &&
    !plan.needsDefaultHomepage
  ) {
    return { syncedPublicProducts: 0, updatedPages: 0, createdHomepage: false };
  }

  const isValidDocId = (id: unknown): id is string =>
    typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
  const safeOwnerUid = isValidDocId(ownerUid) ? ownerUid : 'owner';

  for (const prod of plan.productsToSyncPublic) {
    if (!isValidDocId(prod.id)) continue;
    const pubRef = doc(db, 'public_products', prod.id);
    const existingPubSnap = await getDoc(pubRef).catch(() => null);
    const existingData = existingPubSnap?.exists()
      ? (existingPubSnap.data() as {
          active?: boolean;
          price?: number;
          ownerUid?: string;
        })
      : null;

    if (
      existingData &&
      existingData.active === Boolean(prod.active) &&
      existingData.price === prod.price
    ) {
      continue;
    }

    const pub = toPublicProduct(
      {
        ...prod,
        siteId: prod.siteId || siteId,
        ownerUid: isValidDocId(prod.ownerUid) ? prod.ownerUid : safeOwnerUid,
      },
      exposeExactStock,
    );
    const resolvedOwnerUid =
      existingData?.ownerUid && isValidDocId(existingData.ownerUid)
        ? existingData.ownerUid
        : pub.ownerUid;

    try {
      await setDoc(pubRef, {
        siteId: isValidDocId(pub.siteId) ? pub.siteId : siteId,
        ownerUid: resolvedOwnerUid,
        name: pub.name,
        sku: pub.sku,
        category: pub.category,
        description: pub.description,
        price: pub.price,
        availability: pub.availability,
        publicStock: pub.publicStock,
        imageUrl: pub.imageUrl,
        active: Boolean(pub.active),
        featured: Boolean(pub.featured),
        ...(pub.variants ? { variants: pub.variants } : {}),
        ...(typeof prod.isDemo === 'boolean' ? { isDemo: prod.isDemo } : {}),
        updatedAt: serverTimestamp(),
      });
      syncedPublicProducts += 1;
    } catch (error) {
      console.warn(`Migration public_products/${prod.id} skipped:`, error);
    }
  }

  for (const pg of plan.pagesToBackfillSiteId) {
    if (!isValidDocId(pg.id)) continue;
    const safeTitle = sanitizeText(pg.title || 'Page', 100);
    try {
      await updateDoc(doc(db, 'pages', pg.id), {
        siteId,
        ownerUid: isValidDocId(pg.ownerUid) ? pg.ownerUid : safeOwnerUid,
        title: safeTitle.length >= 2 ? safeTitle : 'Page',
        slug: sanitizeSlug(pg.slug || pg.title || 'page', 60),
        isHomepage:
          pg.id === plan.homepageToPromoteId ? true : Boolean(pg.isHomepage),
        published:
          pg.id === plan.homepageToPromoteId ? true : Boolean(pg.published),
        order: Math.max(0, Math.min(1000, Math.round(Number(pg.order) || 0))),
        blocks: sanitizePageBlocksForStorage(pg.blocks || []),
        updatedAt: serverTimestamp(),
      });
      updatedPages += 1;
    } catch (error) {
      console.warn(`Migration pages/${pg.id} skipped:`, error);
    }
  }

  if (
    plan.homepageToPromoteId &&
    isValidDocId(plan.homepageToPromoteId) &&
    !plan.pagesToBackfillSiteId.some((p) => p.id === plan.homepageToPromoteId)
  ) {
    const targetPg = pages.find((p) => p.id === plan.homepageToPromoteId);
    const safeTitle = sanitizeText(targetPg?.title || 'Accueil', 100);
    try {
      await updateDoc(doc(db, 'pages', plan.homepageToPromoteId), {
        title: safeTitle.length >= 2 ? safeTitle : 'Accueil',
        slug: sanitizeSlug(targetPg?.slug || targetPg?.title || 'home', 60),
        order: Math.max(0, Math.min(1000, Math.round(Number(targetPg?.order) || 0))),
        blocks: sanitizePageBlocksForStorage(targetPg?.blocks || []),
        isHomepage: true,
        published: true,
        updatedAt: serverTimestamp(),
      });
      updatedPages += 1;
    } catch (error) {
      console.warn(`Migration homepage pages/${plan.homepageToPromoteId} skipped:`, error);
    }
  }

  if (plan.needsDefaultHomepage) {
    const preset = SHOP_TYPE_PRESETS[shopType];
    const [homePage] = buildDefaultPagesForPreset(
      safeOwnerUid,
      preset,
      `${siteId}_${preset.id.slice(0, 3)}_migr`,
      siteId,
    );
    try {
      await setDoc(doc(db, 'pages', homePage.id), {
        ownerUid: safeOwnerUid,
        siteId,
        title: homePage.title,
        slug: homePage.slug,
        isHomepage: true,
        published: true,
        order: 0,
        blocks: homePage.blocks,
        isDemo: true,
        updatedAt: serverTimestamp(),
      });
      createdHomepage = true;
    } catch (error) {
      console.warn(`Migration default homepage pages/${homePage.id} skipped:`, error);
    }
  }

  return { syncedPublicProducts, updatedPages, createdHomepage };
}

