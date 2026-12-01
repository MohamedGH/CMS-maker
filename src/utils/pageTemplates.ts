import { SHOP_TYPE_PRESETS } from '../data/seedData';
import type {
  BlockLayout,
  BoutiqueConfig,
  MediaAsset,
  PageBlock,
  Product,
  ShopType,
} from '../types';
import { sanitizePageBlocksForStorage, sanitizeSlug } from './cms';

export type PageBlueprintId =
  | 'campaign_showcase'
  | 'about_atelier'
  | 'catalog_collection'
  | 'contact_access'
  | 'faq_shipping'
  | 'event_offer';

export type PageToneStyle = 'editorial' | 'commercial' | 'minimal' | 'warm';
export type PageDensityStyle = 'balanced' | 'stacked';

export interface PageBlueprintMeta {
  id: PageBlueprintId;
  name: string;
  subtitle: string;
  defaultTitle: string;
  defaultSlug: string;
  recommendedBlocks: string[];
}

export interface GeneratedPageDraft {
  title: string;
  slug: string;
  seoTitle: string;
  seoDescription: string;
  blocks: PageBlock[];
}

export const PAGE_BLUEPRINTS: PageBlueprintMeta[] = [
  {
    id: 'campaign_showcase',
    name: 'Vitrine & Campagne',
    subtitle: 'Bannière hero, sélection vedette, rayons et appel à l’action.',
    defaultTitle: 'Sélection de saison',
    defaultSlug: 'selection-saison',
    recommendedBlocks: ['hero', 'featuredproducts', 'categorygrid', 'cta'],
  },
  {
    id: 'about_atelier',
    name: 'À propos & Savoir-faire',
    subtitle: 'Présentation de la maison, texte + visuel côte à côte, galerie et avis.',
    defaultTitle: 'Notre Maison & Savoir-faire',
    defaultSlug: 'notre-maison',
    recommendedBlocks: ['hero', 'richtext', 'image', 'imagegallery', 'testimonials', 'cta'],
  },
  {
    id: 'catalog_collection',
    name: 'Collection & Rayons',
    subtitle: 'Mise en avant des catégories, catalogue filtré et questions fréquentes.',
    defaultTitle: 'Nos Collections',
    defaultSlug: 'collections',
    recommendedBlocks: ['hero', 'categorygrid', 'productgrid', 'faq'],
  },
  {
    id: 'contact_access',
    name: 'Contact, Horaires & Accès',
    subtitle: 'Horaires et localisation en double colonne + formulaire client.',
    defaultTitle: 'Contact & Horaires',
    defaultSlug: 'contact-horaires',
    recommendedBlocks: ['hero', 'openinghours', 'map', 'contactform'],
  },
  {
    id: 'faq_shipping',
    name: 'FAQ, Livraison & Conseils',
    subtitle: 'Informations pratiques, questions fréquentes, horaires et CTA.',
    defaultTitle: 'Livraison & Questions fréquentes',
    defaultSlug: 'faq-livraison',
    recommendedBlocks: ['richtext', 'faq', 'openinghours', 'cta'],
  },
  {
    id: 'event_offer',
    name: 'Événement & Commandes sur mesure',
    subtitle: 'Offre spéciale ou service traiteur avec sélection et demande de devis.',
    defaultTitle: 'Commandes sur mesure & Événements',
    defaultSlug: 'evenements-sur-mesure',
    recommendedBlocks: ['hero', 'richtext', 'image', 'featuredproducts', 'contactform'],
  },
];

function makeBlkId(idx: number): string {
  return `blk_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
}

function pickToneLayout(
  tone: PageToneStyle,
  role: 'primary' | 'secondary' | 'highlight',
  density: PageDensityStyle,
  preferredColSpan: BlockLayout['colSpan'] = 12,
  columns: BlockLayout['columns'] = 3,
): BlockLayout {
  const colSpan: BlockLayout['colSpan'] =
    density === 'balanced' ? preferredColSpan : 12;

  const blockTone: BlockLayout['tone'] =
    role === 'highlight'
      ? 'accent'
      : tone === 'warm' || (tone === 'editorial' && role === 'secondary')
        ? 'surface'
        : 'default';

  const padding: BlockLayout['padding'] =
    tone === 'minimal' ? 'spacious' : tone === 'commercial' ? 'compact' : 'normal';

  return {
    colSpan,
    columns,
    padding,
    tone: blockTone,
    align: role === 'highlight' ? 'center' : 'left',
  };
}

export function buildInteractiveBlueprintPage(params: {
  blueprintId: PageBlueprintId;
  shopType: ShopType;
  boutique: Pick<BoutiqueConfig, 'name' | 'tagline' | 'city'>;
  products: Array<Pick<Product, 'name' | 'category' | 'featured'>>;
  mediaAssets?: Array<Pick<MediaAsset, 'url' | 'type'>>;
  tone?: PageToneStyle;
  density?: PageDensityStyle;
}): GeneratedPageDraft {
  const {
    blueprintId,
    shopType,
    boutique,
    products,
    mediaAssets = [],
    tone = 'editorial',
    density = 'balanced',
  } = params;

  const preset = SHOP_TYPE_PRESETS[shopType];
  const blueprintMeta =
    PAGE_BLUEPRINTS.find((b) => b.id === blueprintId) || PAGE_BLUEPRINTS[0];

  const uploadedImages = mediaAssets
    .filter((m) => m.type === 'image' && m.url)
    .map((m) => m.url);
  const studioUrls = preset.studioImages.map((s) => s.url);
  const imagePool = [...uploadedImages, ...studioUrls, preset.heroImageUrl].filter(Boolean);
  const imgAt = (idx: number) => imagePool[idx % imagePool.length] || preset.heroImageUrl;

  const categories = Array.from(
    new Set(
      products
        .map((p) => p.category.trim())
        .filter(Boolean),
    ),
  );
  const effectiveCategories =
    categories.length > 0 ? categories.slice(0, 6) : ['Sélection du jour', 'Artisanat', 'Coffrets'];

  const categoryItems = effectiveCategories.map((cat, idx) => ({
    id: `cat_${idx}_${Date.now().toString(36)}`,
    title: cat,
    description: `Découvrez nos préparations ${cat.toLowerCase()} sélectionnées chez ${boutique.name}.`,
  }));

  const galleryItems = [0, 1, 2].map((idx) => ({
    id: `gal_${idx}_${Date.now().toString(36)}`,
    title: preset.studioImages[idx]?.label || `Atelier ${boutique.name}`,
    description: `${boutique.city} · Préparation artisanale`,
    imageUrl: imgAt(idx),
  }));

  const blocks: PageBlock[] = [];

  if (blueprintId === 'campaign_showcase') {
    blocks.push(
      {
        id: makeBlkId(1),
        type: 'hero',
        subtitle: `${boutique.name} · ${boutique.city}`,
        title: `Sélection de saison à ${boutique.city}`,
        content: boutique.tagline,
        buttonText: 'Découvrir la sélection',
        buttonUrl: '#collection',
        imageUrl: imgAt(0),
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 12, 2),
        },
      },
      {
        id: makeBlkId(2),
        type: 'featuredproducts',
        subtitle: 'Coup de cœur de la maison',
        title: 'Les incontournables du moment',
        settings: {
          onlyFeatured: true,
          maxItems: 4,
          layout: pickToneLayout(tone, 'secondary', density, 12, 3),
        },
      },
      {
        id: makeBlkId(3),
        type: 'categorygrid',
        title: 'Explorer nos rayons',
        subtitle: 'Chaque spécialité préparée avec exigence',
        items: categoryItems.slice(0, 3),
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 12, 3),
        },
      },
      {
        id: makeBlkId(4),
        type: 'cta',
        title: 'Envie d’une commande personnalisée ?',
        content: `Retrait rapide en boutique à ${boutique.city} ou livraison locale soignée.`,
        buttonText: 'Voir tout le catalogue',
        buttonUrl: '#collection',
        settings: {
          layout: pickToneLayout(tone, 'highlight', density, 12, 1),
        },
      },
    );
  } else if (blueprintId === 'about_atelier') {
    blocks.push(
      {
        id: makeBlkId(1),
        type: 'hero',
        subtitle: `Histoire & Savoir-faire · ${boutique.city}`,
        title: `L’exigence artisanale chez ${boutique.name}`,
        content: `Depuis notre installation à ${boutique.city}, nous privilégions la fraîcheur, la traçabilité et le conseil sur mesure.`,
        buttonText: 'Parcourir nos créations',
        buttonUrl: '#collection',
        imageUrl: imgAt(0),
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 12, 2),
        },
      },
      {
        id: makeBlkId(2),
        type: 'richtext',
        subtitle: 'Notre philosophie',
        title: 'Des matières choisies chaque matin',
        content: `Chaque pièce proposée par ${boutique.name} suit une sélection rigoureuse auprès de producteurs partenaires.\n\nNous préparons vos commandes à la demande afin de préserver la qualité d’origine et vous accompagner dans vos choix du quotidien comme pour vos réceptions.`,
        settings: {
          layout: pickToneLayout(tone, 'secondary', density, 8, 1),
        },
      },
      {
        id: makeBlkId(3),
        type: 'image',
        title: 'En atelier',
        imageUrl: imgAt(1),
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 4, 1),
        },
      },
      {
        id: makeBlkId(4),
        type: 'imagegallery',
        title: 'Dans les coulisses de la maison',
        subtitle: 'Gestes, textures et préparations du jour',
        items: galleryItems,
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 12, 3),
        },
      },
      {
        id: makeBlkId(5),
        type: 'testimonials',
        title: 'Ce que disent nos clients',
        subtitle: `Avis vérifiés à ${boutique.city}`,
        items: [
          {
            id: `rev_1_${Date.now().toString(36)}`,
            author: 'Camille R.',
            rating: 5,
            description: `Toujours un accueil attentif et une qualité irréprochable chez ${boutique.name}.`,
          },
          {
            id: `rev_2_${Date.now().toString(36)}`,
            author: 'Julien M.',
            rating: 5,
            description: 'Commande prête à l’heure en retrait boutique, emballage impeccable.',
          },
        ],
        settings: {
          layout: pickToneLayout(tone, 'secondary', density, 12, 2),
        },
      },
      {
        id: makeBlkId(6),
        type: 'cta',
        title: 'Rencontrons-nous en boutique',
        content: `Retrouvez notre équipe à ${boutique.city} ou réservez directement en ligne.`,
        buttonText: 'Découvrir les produits',
        buttonUrl: '#collection',
        settings: {
          layout: pickToneLayout(tone, 'highlight', density, 12, 1),
        },
      },
    );
  } else if (blueprintId === 'catalog_collection') {
    blocks.push(
      {
        id: makeBlkId(1),
        type: 'hero',
        subtitle: `${boutique.name} · Catalogue complet`,
        title: 'Nos collections & spécialités du moment',
        content: boutique.tagline,
        buttonText: 'Accéder aux articles',
        buttonUrl: '#collection',
        imageUrl: imgAt(1),
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 12, 2),
        },
      },
      {
        id: makeBlkId(2),
        type: 'categorygrid',
        title: 'Nos rayons',
        subtitle: `${effectiveCategories.length} univers disponibles à la commande`,
        items: categoryItems,
        settings: {
          layout: pickToneLayout(tone, 'secondary', density, 12, 3),
        },
      },
      {
        id: makeBlkId(3),
        type: 'productgrid',
        title: 'Tous nos articles disponibles',
        subtitle: 'Stock mis à jour en temps réel',
        settings: {
          onlyFeatured: false,
          categoryFilter: 'Tous',
          layout: pickToneLayout(tone, 'primary', density, 12, 3),
        },
      },
      {
        id: makeBlkId(4),
        type: 'faq',
        title: 'Questions fréquentes sur la commande',
        items: [
          {
            id: `faq_1_${Date.now().toString(36)}`,
            question: 'Sous quel délai ma commande est-elle prête ?',
            answer: 'Votre sélection est préparée le jour même selon le créneau choisi lors de la validation.',
          },
          {
            id: `faq_2_${Date.now().toString(36)}`,
            question: 'Puis-je demander un conditionnement spécifique ?',
            answer: 'Oui, contactez-nous directement depuis la fiche boutique pour toute demande particulière.',
          },
        ],
        settings: {
          layout: pickToneLayout(tone, 'secondary', density, 12, 1),
        },
      },
    );
  } else if (blueprintId === 'contact_access') {
    blocks.push(
      {
        id: makeBlkId(1),
        type: 'hero',
        subtitle: `Nous trouver · ${boutique.city}`,
        title: `Contact & Accès à ${boutique.name}`,
        content: 'Une question sur un produit, une réservation ou une commande sur mesure ? Notre équipe vous répond rapidement.',
        buttonText: 'Écrire un message',
        buttonUrl: '#contact',
        imageUrl: imgAt(2),
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 12, 2),
        },
      },
      {
        id: makeBlkId(2),
        type: 'openinghours',
        title: 'Horaires d’ouverture',
        items: [
          { id: 'hr_1', title: 'Mardi — Vendredi', description: '09:00 - 19:00' },
          { id: 'hr_2', title: 'Samedi', description: '08:30 - 19:30' },
          { id: 'hr_3', title: 'Dimanche', description: '09:00 - 13:00' },
        ],
        settings: {
          layout: pickToneLayout(tone, 'secondary', density, 6, 1),
        },
      },
      {
        id: makeBlkId(3),
        type: 'map',
        title: `Boutique ${boutique.name}`,
        content: `Située au cœur de ${boutique.city}. Retrait Click & Collect disponible directement au comptoir dédié.`,
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 6, 1),
        },
      },
      {
        id: makeBlkId(4),
        type: 'contactform',
        title: 'Envoyez-nous votre demande',
        buttonText: 'Transmettre mon message',
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 12, 1),
        },
      },
    );
  } else if (blueprintId === 'faq_shipping') {
    blocks.push(
      {
        id: makeBlkId(1),
        type: 'richtext',
        subtitle: 'Informations pratiques',
        title: `Préparation, retrait & livraison chez ${boutique.name}`,
        content: `Nous mettons un point d’honneur à préparer chaque commande avec le même soin qu’au comptoir à ${boutique.city}.\n\nRetrouvez ci-dessous toutes les réponses sur les délais de préparation, le Click & Collect et le suivi de vos commandes.`,
        settings: {
          layout: pickToneLayout(tone, 'secondary', density, 12, 1),
        },
      },
      {
        id: makeBlkId(2),
        type: 'faq',
        title: 'Questions fréquentes',
        items: [
          {
            id: 'faq_d1',
            question: 'Comment fonctionne le retrait en boutique (Click & Collect) ?',
            answer: 'Dès validation de votre commande, notre équipe prépare vos articles. Vous êtes prévenu dès qu’elle est prête à être retirée au comptoir.',
          },
          {
            id: 'faq_d2',
            question: 'Livrez-vous à domicile ?',
            answer: `Oui, nous assurons une livraison locale soignée sur ${boutique.city} et les communes voisines.`,
          },
          {
            id: 'faq_d3',
            question: 'Comment modifier ou compléter une commande ?',
            answer: 'Indiquez votre numéro de commande via notre formulaire de contact avant l’horaire de préparation.',
          },
        ],
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 12, 1),
        },
      },
      {
        id: makeBlkId(3),
        type: 'openinghours',
        title: 'Créneaux de retrait',
        items: [
          { id: 'hr_r1', title: 'Mardi — Samedi', description: '09:30 - 18:45' },
          { id: 'hr_r2', title: 'Dimanche matin', description: '09:30 - 12:30' },
        ],
        settings: {
          layout: pickToneLayout(tone, 'secondary', density, 6, 1),
        },
      },
      {
        id: makeBlkId(4),
        type: 'cta',
        title: 'Prêt à passer commande ?',
        content: 'Parcourez nos articles disponibles et choisissez votre créneau de retrait.',
        buttonText: 'Accéder à la boutique',
        buttonUrl: '#collection',
        settings: {
          layout: pickToneLayout(tone, 'highlight', density, 6, 1),
        },
      },
    );
  } else {
    // event_offer
    blocks.push(
      {
        id: makeBlkId(1),
        type: 'hero',
        subtitle: `Service sur mesure · ${boutique.city}`,
        title: 'Réceptions, coffrets & commandes événementielles',
        content: `${boutique.name} vous accompagne pour vos repas de fête, cadeaux d’entreprise et tables conviviales.`,
        buttonText: 'Demander un devis',
        buttonUrl: '#contact',
        imageUrl: imgAt(0),
        settings: {
          layout: pickToneLayout(tone, 'highlight', density, 12, 2),
        },
      },
      {
        id: makeBlkId(2),
        type: 'richtext',
        subtitle: 'Accompagnement personnalisé',
        title: 'Composez votre sélection selon le nombre de convives',
        content: `Que vous organisiez un dîner en petit comité ou un événement professionnel à ${boutique.city}, notre équipe adapte les quantités, la présentation et le retrait à votre calendrier.`,
        settings: {
          layout: pickToneLayout(tone, 'secondary', density, 6, 1),
        },
      },
      {
        id: makeBlkId(3),
        type: 'image',
        title: 'Présentation & coffrets',
        imageUrl: imgAt(2),
        settings: {
          layout: pickToneLayout(tone, 'primary', density, 6, 1),
        },
      },
      {
        id: makeBlkId(4),
        type: 'featuredproducts',
        title: 'Idées de pièces phares pour vos invités',
        settings: {
          onlyFeatured: true,
          maxItems: 4,
          layout: pickToneLayout(tone, 'primary', density, 12, 2),
        },
      },
      {
        id: makeBlkId(5),
        type: 'contactform',
        title: 'Décrivez votre événement',
        buttonText: 'Demander une proposition',
        settings: {
          layout: pickToneLayout(tone, 'secondary', density, 12, 1),
        },
      },
    );
  }

  return {
    title: blueprintMeta.defaultTitle,
    slug: sanitizeSlug(blueprintMeta.defaultSlug),
    seoTitle: `${blueprintMeta.defaultTitle} — ${boutique.name}`,
    seoDescription: `${blueprintMeta.subtitle} Découvrez ${boutique.name} à ${boutique.city}.`.slice(0, 160),
    blocks: sanitizePageBlocksForStorage(blocks),
  };
}
