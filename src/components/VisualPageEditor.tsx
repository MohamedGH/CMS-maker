import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  Home,
  Image as ImageIcon,
  Layers,
  ListTree,
  Menu as MenuIcon,
  Monitor,
  PanelLeft,
  PanelRight,
  Pencil,
  Plus,
  Redo2,
  Save,
  Search,
  Smartphone,
  Star,
  Tablet,
  Trash2,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  BlockItem,
  BlockLayout,
  BlockType,
  BoutiqueConfig,
  MediaAsset,
  NavMenuItem,
  Page,
  PageBlock,
  Product,
  ProductReview,
  ReusableBlockTemplate,
  ShopType,
} from '../types';
import { sanitizeText, SHOP_TYPE_PRESETS } from '../data/seedData';
import {
  buildPagePath,
  isSafeUrl,
  isSlugUnique,
  makeUniqueSlug,
  sanitizeNavMenuItems,
  sanitizeSafeUrl,
  sanitizeSlug,
  sortPagesByOrder,
} from '../utils/cms';
import {
  DEFAULT_THEME_TOKENS,
  sanitizeThemeTokens,
  themeToCssVars,
} from '../utils/themes';
import { PageRenderer } from './PageRenderer';
import { MediaPickerModal } from './MediaLibrary';
import { InteractivePageGeneratorModal } from './InteractivePageGeneratorModal';

interface VisualPageEditorProps {
  siteId: string;
  activeShopType: ShopType;
  boutique: BoutiqueConfig;
  pages: Page[];
  products: Product[];
  reviews: ProductReview[];
  mediaAssets: MediaAsset[];
  reusableBlocks: ReusableBlockTemplate[];
  onlineOrderingEnabled: boolean;
  stockBadgesEnabled: boolean;
  canEdit: boolean;
  onSavePage: (
    page: Omit<Page, 'id' | 'ownerUid' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onSetHomepage: (pageId: string) => Promise<void>;
  onDuplicatePage: (page: Page) => Promise<string>;
  onDeletePage: (pageId: string) => Promise<void>;
  onSaveMenus: (
    headerMenu: NavMenuItem[],
    footerMenu: NavMenuItem[],
  ) => Promise<void>;
  onSaveReusableBlock: (payload: {
    name: string;
    category: string;
    block: PageBlock;
  }) => Promise<void>;
  onDeleteReusableBlock: (templateId: string) => Promise<void>;
  onOpenPageInStorefront: (path: string) => void;
  onFeedback: (msg: string) => void;
}

const PALETTE_ITEMS: {
  type: BlockType;
  label: string;
  hint: string;
  group: 'Structure' | 'E-commerce' | 'Réassurance' | 'Contact & Médias';
}[] = [
  {
    type: 'hero',
    label: 'Bannière Hero',
    hint: 'En-tête visuel avec titre, accroche et bouton',
    group: 'Structure',
  },
  {
    type: 'richtext',
    label: 'Texte éditorial',
    hint: 'Histoire, présentation ou manifeste',
    group: 'Structure',
  },
  {
    type: 'cta',
    label: 'Appel à l’action',
    hint: 'Bandeau contrasté orienté conversion',
    group: 'Structure',
  },
  {
    type: 'productgrid',
    label: 'Grille produits',
    hint: 'Catalogue filtrable par rayon',
    group: 'E-commerce',
  },
  {
    type: 'featuredproducts',
    label: 'Sélection Signature',
    hint: 'Produits vedettes mis en avant',
    group: 'E-commerce',
  },
  {
    type: 'categorygrid',
    label: 'Grille rayons',
    hint: 'Présentation structurée des catégories',
    group: 'E-commerce',
  },
  {
    type: 'testimonials',
    label: 'Témoignages',
    hint: 'Avis clients avec notation sur 5',
    group: 'Réassurance',
  },
  {
    type: 'faq',
    label: 'FAQ',
    hint: 'Questions fréquentes et réponses',
    group: 'Réassurance',
  },
  {
    type: 'openinghours',
    label: 'Horaires',
    hint: 'Jours et plages d’ouverture',
    group: 'Réassurance',
  },
  {
    type: 'image',
    label: 'Image simple',
    hint: 'Visuel pleine largeur ou en colonne',
    group: 'Contact & Médias',
  },
  {
    type: 'imagegallery',
    label: 'Galerie photos',
    hint: 'Grille de photographies légendées',
    group: 'Contact & Médias',
  },
  {
    type: 'video',
    label: 'Vidéo',
    hint: 'Lecteur vidéo MP4 ou WebM',
    group: 'Contact & Médias',
  },
  {
    type: 'blogfeed',
    label: 'Actualités',
    hint: 'Articles, conseils et actualités',
    group: 'Contact & Médias',
  },
  {
    type: 'map',
    label: 'Localisation',
    hint: 'Adresse, quartier et accès boutique',
    group: 'Contact & Médias',
  },
  {
    type: 'contactform',
    label: 'Formulaire contact',
    hint: 'Prise de contact directe avec protection anti-spam',
    group: 'Contact & Médias',
  },
];

interface BlockFieldSupport {
  label: string;
  hasSubtitle: boolean;
  hasContent: boolean;
  hasButton: boolean;
  hasButtonUrl: boolean;
  hasImage: boolean;
  hasVideo: boolean;
  hasProducts: boolean;
  hasItems: boolean;
  hasLayoutColumns: boolean;
}

const BLOCK_SUPPORT: Record<BlockType, BlockFieldSupport> = {
  hero: {
    label: 'Bannière Hero',
    hasSubtitle: true,
    hasContent: true,
    hasButton: true,
    hasButtonUrl: true,
    hasImage: true,
    hasVideo: false,
    hasProducts: false,
    hasItems: false,
    hasLayoutColumns: false,
  },
  richtext: {
    label: 'Texte éditorial',
    hasSubtitle: true,
    hasContent: true,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: false,
    hasLayoutColumns: false,
  },
  cta: {
    label: 'Appel à l’action',
    hasSubtitle: false,
    hasContent: true,
    hasButton: true,
    hasButtonUrl: true,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: false,
    hasLayoutColumns: false,
  },
  image: {
    label: 'Image simple',
    hasSubtitle: false,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: true,
    hasVideo: false,
    hasProducts: false,
    hasItems: false,
    hasLayoutColumns: false,
  },
  video: {
    label: 'Vidéo',
    hasSubtitle: false,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: true,
    hasProducts: false,
    hasItems: false,
    hasLayoutColumns: false,
  },
  imagegallery: {
    label: 'Galerie photos',
    hasSubtitle: true,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: true,
    hasLayoutColumns: true,
  },
  productgrid: {
    label: 'Grille produits',
    hasSubtitle: true,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: true,
    hasItems: false,
    hasLayoutColumns: true,
  },
  featuredproducts: {
    label: 'Sélection Signature',
    hasSubtitle: true,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: true,
    hasItems: false,
    hasLayoutColumns: true,
  },
  categorygrid: {
    label: 'Grille rayons',
    hasSubtitle: true,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: true,
    hasLayoutColumns: true,
  },
  testimonials: {
    label: 'Témoignages',
    hasSubtitle: true,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: true,
    hasLayoutColumns: true,
  },
  faq: {
    label: 'Questions fréquentes',
    hasSubtitle: false,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: true,
    hasLayoutColumns: false,
  },
  openinghours: {
    label: 'Horaires d’ouverture',
    hasSubtitle: false,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: true,
    hasLayoutColumns: false,
  },
  map: {
    label: 'Localisation',
    hasSubtitle: false,
    hasContent: true,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: false,
    hasLayoutColumns: false,
  },
  contactform: {
    label: 'Formulaire contact',
    hasSubtitle: false,
    hasContent: false,
    hasButton: true,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: false,
    hasLayoutColumns: false,
  },
  blogfeed: {
    label: 'Actualités',
    hasSubtitle: true,
    hasContent: false,
    hasButton: false,
    hasButtonUrl: false,
    hasImage: false,
    hasVideo: false,
    hasProducts: false,
    hasItems: true,
    hasLayoutColumns: true,
  },
};

function buildNewBlock(type: BlockType, shopType: ShopType): PageBlock {
  const defaultImg = SHOP_TYPE_PRESETS[shopType].studioImages[0]?.url || '';
  const id = `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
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
                ? 'Témoignages clients'
                : type === 'faq'
                  ? 'Questions fréquentes'
                  : type === 'imagegallery'
                    ? 'Galerie photo'
                    : type === 'categorygrid'
                      ? 'Nos rayons'
                      : type === 'blogfeed'
                        ? 'Actualités de la maison'
                        : type === 'contactform'
                          ? 'Contactez-nous'
                          : type === 'video'
                            ? 'Présentation vidéo'
                            : 'Nouvelle section',
    subtitle: 'Sous-titre explicatif',
    content: 'Contenu descriptif personnalisable...',
    buttonText:
      type === 'hero' || type === 'cta'
        ? 'Découvrir le catalogue'
        : type === 'contactform'
          ? 'Envoyer le message'
          : 'En savoir plus',
    buttonUrl: '#collection',
    imageUrl: type === 'video' ? '' : defaultImg,
    settings:
      type === 'featuredproducts'
        ? { onlyFeatured: true, maxItems: 4 }
        : type === 'productgrid'
          ? { onlyFeatured: false, categoryFilter: 'Tous', maxItems: 12 }
          : undefined,
    items:
      type === 'testimonials'
        ? [
            {
              id: `it_${Date.now()}`,
              author: 'Claire M.',
              rating: 5,
              description: 'Saisissez un témoignage client réel.',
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
                  description: '09:00 - 19:00',
                },
              ]
            : type === 'imagegallery'
              ? [
                  {
                    id: `it_${Date.now()}`,
                    title: 'Savoir-faire atelier',
                    description: 'Légende de la photographie',
                    imageUrl: defaultImg,
                  },
                ]
              : type === 'categorygrid' || type === 'blogfeed'
                ? [
                    {
                      id: `it_${Date.now()}`,
                      title: 'Élément 1',
                      subtitle: type === 'blogfeed' ? 'Nouveauté' : '',
                      description: 'Description courte.',
                    },
                  ]
                : [],
  };
}

function buildEmptyBlockItem(type: BlockType, shopType: ShopType): BlockItem {
  const id = `it_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  if (type === 'faq') {
    return { id, question: 'Nouvelle question ?', answer: 'Votre réponse.' };
  }
  if (type === 'testimonials') {
    return { id, author: 'Client', rating: 5, description: 'Texte du témoignage.' };
  }
  if (type === 'openinghours') {
    return { id, title: 'Jour / Période', description: '09:00 - 18:00' };
  }
  if (type === 'imagegallery') {
    return {
      id,
      title: 'Nouvelle photo',
      description: 'Description',
      imageUrl: SHOP_TYPE_PRESETS[shopType].studioImages[0]?.url || '',
    };
  }
  return {
    id,
    title: 'Nouvel élément',
    subtitle: type === 'blogfeed' ? 'Actualité' : '',
    description: 'Description',
  };
}

export function VisualPageEditor({
  siteId,
  activeShopType,
  boutique,
  pages,
  products,
  reviews,
  mediaAssets,
  reusableBlocks,
  onlineOrderingEnabled,
  stockBadgesEnabled,
  canEdit,
  onSavePage,
  onSetHomepage,
  onDuplicatePage,
  onDeletePage,
  onSaveMenus,
  onSaveReusableBlock,
  onDeleteReusableBlock,
  onOpenPageInStorefront,
  onFeedback,
}: VisualPageEditorProps) {
  const sortedPages = useMemo(() => sortPagesByOrder(pages), [pages]);
  const [activePageId, setActivePageId] = useState<string>(sortedPages[0]?.id || '');
  const [leftTab, setLeftTab] = useState<
    'structure' | 'palette' | 'reusable' | 'menus' | 'seo'
  >('palette');
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [showLeftPane, setShowLeftPane] = useState(true);
  const [showRightPane, setShowRightPane] = useState(true);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [inlineEditBlockId, setInlineEditBlockId] = useState<string | null>(null);
  const [paletteQuery, setPaletteQuery] = useState('');

  // Page draft fields
  const [titleDraft, setTitleDraft] = useState('');
  const [slugDraft, setSlugDraft] = useState('');
  const [publishedDraft, setPublishedDraft] = useState(false);
  const [orderDraft, setOrderDraft] = useState('0');
  const [seoTitleDraft, setSeoTitleDraft] = useState('');
  const [seoDescDraft, setSeoDescDraft] = useState('');
  const [seoOgImgDraft, setSeoOgImgDraft] = useState('');
  const [seoNoIndexDraft, setSeoNoIndexDraft] = useState(false);
  const [blocksDraft, setBlocksDraft] = useState<PageBlock[]>([]);

  // Undo / Redo stacks for block edits
  const [undoStack, setUndoStack] = useState<PageBlock[][]>([]);
  const [redoStack, setRedoStack] = useState<PageBlock[][]>([]);

  // Unsaved-changes page switch guard
  const [pendingSwitchPageId, setPendingSwitchPageId] = useState<string | null>(null);

  // Drag & Drop state
  const [dragState, setDragState] = useState<
    | { kind: 'palette'; blockType: BlockType }
    | { kind: 'reusable'; template: ReusableBlockTemplate }
    | { kind: 'reorder'; index: number }
    | null
  >(null);
  const [hoverDropIndex, setHoverDropIndex] = useState<number | null>(null);

  // Menus draft
  const [menuDraft, setMenuDraft] = useState<NavMenuItem[]>([]);
  const [newMenuLabel, setNewMenuLabel] = useState('');
  const [newMenuUrl, setNewMenuUrl] = useState('/');
  const [newMenuLocation, setNewMenuLocation] =
    useState<NavMenuItem['location']>('both');

  // Reusable save prompt
  const [savingReusableIdx, setSavingReusableIdx] = useState<number | null>(null);
  const [reusableName, setReusableName] = useState('');

  // Media Picker target
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    'blockImage' | 'seoOg' | { itemIndex: number } | null
  >(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [quickInsertIndex, setQuickInsertIndex] = useState<number | null>(null);
  const [resizingBlock, setResizingBlock] = useState<{
    blockId: string;
    currentSpan: 4 | 6 | 8 | 12;
  } | null>(null);

  const canvasGridRef = useRef<HTMLDivElement | null>(null);
  const blockDomRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const activePage = useMemo(
    () => sortedPages.find((p) => p.id === activePageId) || sortedPages[0],
    [sortedPages, activePageId],
  );

  const loadPageIntoDraft = (page: Page) => {
    setActivePageId(page.id);
    setTitleDraft(page.title);
    setSlugDraft(page.slug);
    setPublishedDraft(page.published);
    setOrderDraft(String(page.order ?? 0));
    setSeoTitleDraft(page.seoTitle || '');
    setSeoDescDraft(page.seoDescription || '');
    setSeoOgImgDraft(page.ogImageUrl || '');
    setSeoNoIndexDraft(Boolean(page.noIndex));
    const initialBlocks = page.blocks || [];
    setBlocksDraft(initialBlocks);
    setSelectedBlockId(initialBlocks[0]?.id || null);
    setInlineEditBlockId(null);
    setUndoStack([]);
    setRedoStack([]);
    setConfirmDeleteId(null);
    setPendingSwitchPageId(null);
    setErrorMsg(null);
    setQuickInsertIndex(null);
    setResizingBlock(null);
  };

  useEffect(() => {
    if (!activePage) return;
    loadPageIntoDraft(activePage);
  }, [activePage?.id]);

  useEffect(() => {
    const combined = [
      ...(boutique.headerMenu || []),
      ...(boutique.footerMenu || []).filter(
        (fm) => !(boutique.headerMenu || []).some((hm) => hm.id === fm.id),
      ),
    ];
    if (combined.length > 0) {
      setMenuDraft(sanitizeNavMenuItems(combined));
    } else {
      setMenuDraft(
        sortedPages
          .filter((p) => p.published)
          .map((p, idx) => ({
            id: `nav_${p.id}`,
            label: p.title,
            url: buildPagePath(p.slug, p.isHomepage, siteId),
            location: 'both',
            order: idx,
            visible: true,
          })),
      );
    }
  }, [boutique.id, boutique.headerMenu, boutique.footerMenu, sortedPages, siteId]);

  const isDirty = useMemo(() => {
    if (!activePage) return false;
    if (titleDraft !== activePage.title) return true;
    if (slugDraft !== activePage.slug) return true;
    if (publishedDraft !== activePage.published) return true;
    if (Number(orderDraft || 0) !== (activePage.order ?? 0)) return true;
    if ((seoTitleDraft || '') !== (activePage.seoTitle || '')) return true;
    if ((seoDescDraft || '') !== (activePage.seoDescription || '')) return true;
    if ((seoOgImgDraft || '') !== (activePage.ogImageUrl || '')) return true;
    if (seoNoIndexDraft !== Boolean(activePage.noIndex)) return true;
    try {
      return JSON.stringify(blocksDraft) !== JSON.stringify(activePage.blocks || []);
    } catch {
      return true;
    }
  }, [
    activePage,
    titleDraft,
    slugDraft,
    publishedDraft,
    orderDraft,
    seoTitleDraft,
    seoDescDraft,
    seoOgImgDraft,
    seoNoIndexDraft,
    blocksDraft,
  ]);

  const slugHasConflict = useMemo(() => {
    if (!activePage) return false;
    return !isSlugUnique(sortedPages, slugDraft, activePage.id, siteId);
  }, [sortedPages, slugDraft, activePage, siteId]);

  const commitBlocks = (updater: (prev: PageBlock[]) => PageBlock[]) => {
    setBlocksDraft((prev) => {
      const next = updater(prev);
      setUndoStack((u) => [...u.slice(-24), prev]);
      setRedoStack([]);
      return next;
    });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, blocksDraft]);
    setUndoStack((u) => u.slice(0, -1));
    setBlocksDraft(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, blocksDraft]);
    setRedoStack((r) => r.slice(0, -1));
    setBlocksDraft(next);
  };

  const insertBlockAt = (block: PageBlock, index: number) => {
    commitBlocks((prev) => {
      const copy = [...prev];
      const clamped = Math.max(0, Math.min(copy.length, index));
      copy.splice(clamped, 0, block);
      return copy;
    });
    setSelectedBlockId(block.id);
    setEditorMode('edit');
  };

  const moveBlock = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    commitBlocks((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      const targetIdx = toIdx > fromIdx ? toIdx - 1 : toIdx;
      copy.splice(Math.max(0, Math.min(copy.length, targetIdx)), 0, item);
      return copy;
    });
  };

  const duplicateBlock = (idx: number) => {
    const src = blocksDraft[idx];
    if (!src) return;
    const clone: PageBlock = {
      ...src,
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      items: src.items?.map((it, iIdx) => ({
        ...it,
        id: `it_${Date.now()}_${iIdx}`,
      })),
      settings: src.settings
        ? {
            ...src.settings,
            layout: src.settings.layout ? { ...src.settings.layout } : undefined,
          }
        : undefined,
    };
    insertBlockAt(clone, idx + 1);
  };

  const removeBlock = (idx: number) => {
    const targetId = blocksDraft[idx]?.id;
    commitBlocks((prev) => prev.filter((_, i) => i !== idx));
    if (selectedBlockId === targetId) {
      setSelectedBlockId(null);
      setInlineEditBlockId(null);
    }
  };

  const handleDropAt = (dropIdx: number) => {
    setHoverDropIndex(null);
    if (!dragState || !canEdit) return;
    if (dragState.kind === 'palette') {
      insertBlockAt(buildNewBlock(dragState.blockType, activeShopType), dropIdx);
    } else if (dragState.kind === 'reusable') {
      const cloned: PageBlock = {
        ...dragState.template.block,
        id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      insertBlockAt(cloned, dropIdx);
    } else if (dragState.kind === 'reorder') {
      const adjustedTarget =
        dragState.index < dropIdx && dropIdx < blocksDraft.length
          ? dropIdx + 1
          : dropIdx;
      moveBlock(dragState.index, adjustedTarget);
    }
    setDragState(null);
  };

  const selectedBlockIndex = blocksDraft.findIndex((b) => b.id === selectedBlockId);
  const selectedBlock =
    selectedBlockIndex >= 0 ? blocksDraft[selectedBlockIndex] : null;
  const selectedSupport = selectedBlock ? BLOCK_SUPPORT[selectedBlock.type] : null;

  const focusBlockOnCanvas = (blockId: string) => {
    setSelectedBlockId(blockId);
    setEditorMode('edit');
    setShowRightPane(true);
    const el = blockDomRefs.current[blockId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const updateBlockById = (blockId: string, patch: Partial<PageBlock>) => {
    commitBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
    );
  };

  const updateSelectedBlock = (patch: Partial<PageBlock>) => {
    if (selectedBlockIndex < 0) return;
    commitBlocks((prev) =>
      prev.map((b, i) => (i === selectedBlockIndex ? { ...b, ...patch } : b)),
    );
  };

  const updateSelectedLayout = (patch: Partial<BlockLayout>) => {
    if (!selectedBlock) return;
    updateSelectedBlock({
      settings: {
        ...selectedBlock.settings,
        layout: {
          ...selectedBlock.settings?.layout,
          ...patch,
        },
      },
    });
  };

  const updateBlockColSpan = (blockId: string, colSpan: 4 | 6 | 8 | 12) => {
    commitBlocks((prev) =>
      prev.map((b) =>
        b.id === blockId
          ? {
              ...b,
              settings: {
                ...b.settings,
                layout: {
                  ...b.settings?.layout,
                  colSpan,
                },
              },
            }
          : b,
      ),
    );
  };

  const startHorizontalResize = (
    e: React.PointerEvent,
    blockId: string,
    initialSpan: 4 | 6 | 8 | 12,
  ) => {
    if (!canEdit || viewport === 'mobile') return;
    e.preventDefault();
    e.stopPropagation();
    const containerWidth = canvasGridRef.current?.clientWidth || 720;
    const startX = e.clientX;
    let latestSpan: 4 | 6 | 8 | 12 = initialSpan;
    setSelectedBlockId(blockId);
    setResizingBlock({ blockId, currentSpan: initialSpan });

    const onMove = (ev: PointerEvent) => {
      const deltaX = ev.clientX - startX;
      const deltaCols = (deltaX / Math.max(240, containerWidth)) * 12;
      const raw = initialSpan + deltaCols;
      const snapped: 4 | 6 | 8 | 12 =
        raw <= 5 ? 4 : raw <= 7 ? 6 : raw <= 10 ? 8 : 12;
      if (snapped !== latestSpan) {
        latestSpan = snapped;
        setResizingBlock({ blockId, currentSpan: snapped });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setResizingBlock(null);
      if (latestSpan !== initialSpan) {
        updateBlockColSpan(blockId, latestSpan);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleSaveCurrent = async (): Promise<boolean> => {
    if (!activePage) return false;
    setErrorMsg(null);
    const cleanSlug = sanitizeSlug(slugDraft || titleDraft, 60);
    if (!isSlugUnique(sortedPages, cleanSlug, activePage.id, siteId)) {
      setErrorMsg(`Le slug « /${cleanSlug} » est déjà utilisé.`);
      return false;
    }
    setBusy('save-page');
    try {
      await onSavePage(
        {
          siteId,
          title: sanitizeText(titleDraft, 100) || 'Nouvelle Page',
          slug: cleanSlug,
          isHomepage: activePage.isHomepage,
          published: publishedDraft,
          order: Math.max(0, Math.min(1000, Math.round(Number(orderDraft) || 0))),
          blocks: blocksDraft,
          ...(seoTitleDraft.trim() ? { seoTitle: seoTitleDraft.trim().slice(0, 160) } : {}),
          ...(seoDescDraft.trim()
            ? { seoDescription: seoDescDraft.trim().slice(0, 320) }
            : {}),
          ...(seoOgImgDraft.trim()
            ? { ogImageUrl: sanitizeSafeUrl(seoOgImgDraft.trim(), '') }
            : {}),
          noIndex: seoNoIndexDraft,
          ...(activePage.isDemo !== undefined ? { isDemo: activePage.isDemo } : {}),
        },
        activePage.id,
      );
      setSlugDraft(cleanSlug);
      onFeedback(
        `Page « ${titleDraft} » enregistrée (${publishedDraft ? 'publiée' : 'brouillon'}).`,
      );
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur d’enregistrement.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  // Keyboard shortcuts: Cmd/Ctrl+S to save, Cmd/Ctrl+Z / Shift+Z to undo/redo, Escape to close overlays
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if (canEdit && activePage && !slugHasConflict && busy === null) {
          e.preventDefault();
          void handleSaveCurrent();
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (inlineEditBlockId) {
          setInlineEditBlockId(null);
        } else if (quickInsertIndex !== null) {
          setQuickInsertIndex(null);
        } else if (selectedBlockId && !inEditable) {
          setSelectedBlockId(null);
        }
        return;
      }

      if (inEditable || !canEdit) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleRequestSelectPage = (targetPageId: string) => {
    if (targetPageId === activePageId) return;
    if (canEdit && isDirty) {
      setPendingSwitchPageId(targetPageId);
      return;
    }
    setActivePageId(targetPageId);
  };

  const handleCreateGeneratedPage = async (draft: {
    title: string;
    slug: string;
    seoTitle: string;
    seoDescription: string;
    blocks: PageBlock[];
  }) => {
    const newId = `page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const uniqueSlug = makeUniqueSlug(
      sortedPages,
      draft.slug || draft.title,
      undefined,
      siteId,
    );
    const maxOrder = sortedPages.reduce(
      (m, p) => Math.max(m, Number(p.order) || 0),
      0,
    );
    setBusy('create-page');
    try {
      await onSavePage(
        {
          siteId,
          title: sanitizeText(draft.title, 100) || 'Nouvelle Page',
          slug: uniqueSlug,
          isHomepage: false,
          published: false,
          order: Math.min(1000, maxOrder + 1),
          isDemo: false,
          blocks: draft.blocks,
          ...(draft.seoTitle ? { seoTitle: draft.seoTitle.slice(0, 160) } : {}),
          ...(draft.seoDescription
            ? { seoDescription: draft.seoDescription.slice(0, 320) }
            : {}),
        },
        newId,
      );
      setActivePageId(newId);
      onFeedback(`Page « ${draft.title} » créée en brouillon.`);
    } finally {
      setBusy(null);
    }
  };

  const handleApplyGeneratedToCurrent = (draft: {
    title: string;
    seoTitle: string;
    seoDescription: string;
    blocks: PageBlock[];
  }) => {
    commitBlocks(() => draft.blocks);
    setTitleDraft(draft.title);
    if (draft.seoTitle) setSeoTitleDraft(draft.seoTitle);
    if (draft.seoDescription) setSeoDescDraft(draft.seoDescription);
    setSelectedBlockId(draft.blocks[0]?.id || null);
    setEditorMode('edit');
    onFeedback(
      'Proposition appliquée au brouillon courant. Cliquez sur Enregistrer pour conserver.',
    );
  };

  const handleSaveMenusClick = async () => {
    setBusy('save-menus');
    try {
      const cleaned = sanitizeNavMenuItems(
        menuDraft.map((item, idx) => ({ ...item, order: idx })),
      );
      const headerMenu = cleaned.filter(
        (m) => m.location === 'header' || m.location === 'both',
      );
      const footerMenu = cleaned.filter(
        (m) => m.location === 'footer' || m.location === 'both',
      );
      await onSaveMenus(headerMenu, footerMenu);
      onFeedback('Menus En-tête & Pied de page mis à jour.');
    } finally {
      setBusy(null);
    }
  };

  const moveMenuDraftItem = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= menuDraft.length) return;
    setMenuDraft((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((m, i) => ({ ...m, order: i }));
    });
  };

  const themeTokens = sanitizeThemeTokens(
    boutique.themeTokens || DEFAULT_THEME_TOKENS,
  );

  const filteredPalette = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return PALETTE_ITEMS;
    return PALETTE_ITEMS.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.hint.toLowerCase().includes(q) ||
        i.type.toLowerCase().includes(q),
    );
  }, [paletteQuery]);

  // Dynamic workspace grid columns so collapsing either/both panes expands the live canvas
  const workspaceGridClass =
    editorMode === 'preview'
      ? 'grid grid-cols-1 gap-4 items-start min-w-0'
      : showLeftPane && showRightPane
        ? 'grid grid-cols-1 xl:grid-cols-[248px_minmax(0,1fr)_284px] gap-4 items-start min-w-0'
        : showLeftPane
          ? 'grid grid-cols-1 xl:grid-cols-[248px_minmax(0,1fr)] gap-4 items-start min-w-0'
          : showRightPane
            ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_284px] gap-4 items-start min-w-0'
            : 'grid grid-cols-1 gap-4 items-start min-w-0';

  const insertIndexFromPalette =
    selectedBlockIndex >= 0 ? selectedBlockIndex + 1 : blocksDraft.length;

  return (
    <div className="space-y-4 min-w-0">
      {/* Top Toolbar: Page Selector + Mode + Viewport + Lifecycle */}
      <div className="bg-white border border-[#E6E4DE] rounded-xl p-3 sm:p-4 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
          {/* Page Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 w-full lg:w-auto lg:flex-1 min-w-0 max-w-full">
            {sortedPages.map((pg) => {
              const isCurrent = activePageId === pg.id;
              return (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => handleRequestSelectPage(pg.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isCurrent
                      ? 'bg-[#1B4332] text-white'
                      : 'bg-[#FAF9F6] text-[#52525B] border border-[#E6E4DE] hover:text-[#18181B]'
                  }`}
                >
                  {pg.isHomepage && <Home className="w-3.5 h-3.5 shrink-0" />}
                  <span>{pg.title}</span>
                  <span aria-hidden="true" className="opacity-50">
                    ·
                  </span>
                  <span
                    className={`text-[11px] font-normal ${
                      isCurrent
                        ? pg.published
                          ? 'text-[#BBF7D0]'
                          : 'text-[#FDE68A]'
                        : pg.published
                          ? 'text-[#16A34A]'
                          : 'text-[#D97706]'
                    }`}
                  >
                    {pg.published ? 'Publiée' : 'Brouillon'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right Controls: Edit/Preview Mode + Viewport + Panels + Undo/Redo + Generator */}
          <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
            <div className="flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg">
              <button
                type="button"
                onClick={() => setEditorMode('edit')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md cursor-pointer whitespace-nowrap ${
                  editorMode === 'edit'
                    ? 'bg-white text-[#18181B] shadow-sm font-medium'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Éditer</span>
              </button>
              <button
                type="button"
                onClick={() => setEditorMode('preview')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md cursor-pointer whitespace-nowrap ${
                  editorMode === 'preview'
                    ? 'bg-white text-[#18181B] shadow-sm font-medium'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Aperçu</span>
              </button>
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
                    onClick={() => setViewport(vp.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md cursor-pointer whitespace-nowrap ${
                      viewport === vp.id
                        ? 'bg-white text-[#18181B] shadow-sm font-medium'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{vp.label}</span>
                  </button>
                );
              })}
            </div>

            {editorMode === 'edit' && (
              <div className="hidden xl:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowLeftPane((v) => !v)}
                  title={
                    showLeftPane
                      ? 'Masquer le panneau gauche'
                      : 'Afficher le panneau gauche'
                  }
                  className={`p-2 border rounded-lg cursor-pointer ${
                    showLeftPane
                      ? 'border-[#1B4332]/40 bg-[#1B4332]/5 text-[#1B4332]'
                      : 'border-[#E6E4DE] bg-white text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  <PanelLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowRightPane((v) => !v)}
                  title={
                    showRightPane
                      ? 'Masquer l’inspecteur de bloc'
                      : 'Afficher l’inspecteur de bloc'
                  }
                  className={`p-2 border rounded-lg cursor-pointer ${
                    showRightPane
                      ? 'border-[#1B4332]/40 bg-[#1B4332]/5 text-[#1B4332]'
                      : 'border-[#E6E4DE] bg-white text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  <PanelRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {canEdit && (
              <>
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  title="Annuler (Ctrl+Z)"
                  className="p-2 border border-[#E6E4DE] rounded-lg bg-white hover:bg-[#FAF9F6] disabled:opacity-40 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                  title="Rétablir (Ctrl+Shift+Z)"
                  className="p-2 border border-[#E6E4DE] rounded-lg bg-white hover:bg-[#FAF9F6] disabled:opacity-40 cursor-pointer"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setGeneratorOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Générer une page
                </button>
              </>
            )}
          </div>
        </div>

        {/* Unsaved Changes Confirmation Bar when switching pages */}
        {pendingSwitchPageId && activePage && (
          <div className="p-3 bg-[#D97706]/10 border border-[#D97706]/30 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-medium text-[#18181B]">
              Des modifications sur « {activePage.title} » n’ont pas encore été enregistrées.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={slugHasConflict || busy !== null}
                onClick={async () => {
                  const target = pendingSwitchPageId;
                  const saved = await handleSaveCurrent();
                  if (saved && target) {
                    setPendingSwitchPageId(null);
                    setActivePageId(target);
                  }
                }}
                className="px-3 py-1.5 bg-[#1B4332] text-white font-semibold rounded-md cursor-pointer disabled:opacity-50"
              >
                Enregistrer et continuer
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingSwitchPageId;
                  setPendingSwitchPageId(null);
                  if (target) setActivePageId(target);
                }}
                className="px-3 py-1.5 bg-white border border-[#E6E4DE] text-[#DC2626] font-medium rounded-md cursor-pointer"
              >
                Ignorer les modifications
              </button>
              <button
                type="button"
                onClick={() => setPendingSwitchPageId(null)}
                className="px-3 py-1.5 bg-white border border-[#E6E4DE] rounded-md cursor-pointer"
              >
                Rester
              </button>
            </div>
          </div>
        )}

        {/* Page Metadata Bar */}
        {activePage && (
          <div className="pt-3 border-t border-[#E6E4DE] flex flex-col lg:flex-row lg:items-end justify-between gap-3 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1 min-w-0 w-full">
              <div className="space-y-1 min-w-0">
                <label className="text-[11px] font-medium text-[#52525B] block">Titre</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <label className="text-[11px] font-medium text-[#52525B] block truncate">
                  Slug (/{sanitizeSlug(slugDraft || 'page')})
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={slugDraft}
                  onChange={(e) => setSlugDraft(e.target.value)}
                  className={`w-full min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F6] border rounded-lg ${
                    slugHasConflict ? 'border-[#DC2626]' : 'border-[#E6E4DE]'
                  }`}
                />
              </div>
              <div className="space-y-1 min-w-0">
                <label className="text-[11px] font-medium text-[#52525B] block">Ordre</label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  disabled={!canEdit}
                  value={orderDraft}
                  onChange={(e) => setOrderDraft(e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
              <div className="flex items-center justify-between gap-3 h-[34px] min-w-0">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#18181B] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={publishedDraft}
                    onChange={(e) => setPublishedDraft(e.target.checked)}
                  />
                  Publiée
                </label>
                {canEdit && (
                  <span
                    className={`text-[11px] truncate ${
                      isDirty ? 'text-[#D97706] font-medium' : 'text-[#71717A]'
                    }`}
                  >
                    {isDirty ? 'Non enregistré' : 'À jour'}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canEdit && !activePage.isHomepage && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void onSetHomepage(activePage.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap"
                >
                  <Home className="w-3.5 h-3.5" />
                  Accueil
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={async () => {
                    const id = await onDuplicatePage(activePage);
                    setActivePageId(id);
                    onFeedback('Page dupliquée en brouillon.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Dupliquer
                </button>
              )}
              {activePage.published && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenPageInStorefront(
                      buildPagePath(activePage.slug, activePage.isHomepage, siteId),
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Voir URL
                </button>
              )}
              {canEdit && !activePage.isHomepage && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(activePage.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#DC2626] border border-[#E6E4DE] rounded-lg hover:bg-[#DC2626]/5 cursor-pointer"
                  title="Supprimer cette page"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  disabled={slugHasConflict || busy !== null}
                  onClick={() => void handleSaveCurrent()}
                  title="Enregistrer (Ctrl+S)"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  {busy === 'save-page' ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              )}
            </div>
          </div>
        )}

        {confirmDeleteId && activePage && confirmDeleteId === activePage.id && (
          <div className="p-3 bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg flex items-center justify-between gap-3 text-xs">
            <span className="text-[#DC2626]">
              Supprimer définitivement « {activePage.title} » ?
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onDeletePage(activePage.id);
                  setConfirmDeleteId(null);
                  onFeedback('Page supprimée.');
                }}
                className="px-3 py-1 bg-[#DC2626] text-white font-semibold rounded cursor-pointer"
              >
                Confirmer
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3 py-1 bg-white border border-[#E6E4DE] rounded cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg text-xs text-[#DC2626]">
            {errorMsg}
          </div>
        )}
      </div>

      {/* 3-Pane Visual Drag & Drop Workspace */}
      <div className={workspaceGridClass}>
        {/* LEFT PANE: Structure / Palette / Reusable / Menus / SEO */}
        {editorMode === 'edit' && showLeftPane && (
          <aside className="min-w-0 w-full bg-white border border-[#E6E4DE] rounded-xl overflow-hidden">
            <div className="grid grid-cols-5 border-b border-[#E6E4DE] text-[10px] font-medium">
              {(
                [
                  { id: 'structure', label: 'Calques', icon: ListTree },
                  { id: 'palette', label: 'Blocs', icon: Layers },
                  { id: 'reusable', label: 'Modèles', icon: BookmarkPlus },
                  { id: 'menus', label: 'Menus', icon: MenuIcon },
                  { id: 'seo', label: 'SEO', icon: Search },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLeftTab(t.id)}
                    className={`py-2.5 flex flex-col items-center gap-1 cursor-pointer min-w-0 ${
                      leftTab === t.id
                        ? 'bg-[#FAF9F6] text-[#1B4332] border-b-2 border-[#1B4332]'
                        : 'text-[#71717A] hover:text-[#18181B]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate max-w-full px-0.5">{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-3 xl:max-h-[700px] xl:overflow-y-auto space-y-3.5 min-w-0">
              {leftTab === 'structure' && (
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#18181B]">
                      Sections de la page ({blocksDraft.length})
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setLeftTab('palette')}
                        className="text-[11px] font-medium text-[#1B4332] hover:underline cursor-pointer"
                      >
                        + Ajouter
                      </button>
                    )}
                  </div>

                  {blocksDraft.length === 0 ? (
                    <p className="text-xs text-[#71717A] py-6 text-center">
                      Aucun bloc pour le moment. Ouvrez l’onglet « Blocs » ou le générateur interactif.
                    </p>
                  ) : (
                    <div className="space-y-1.5 min-w-0">
                      {blocksDraft.map((blk, idx) => {
                        const isSelected = blk.id === selectedBlockId;
                        const span = blk.settings?.layout?.colSpan ?? 12;
                        const label = BLOCK_SUPPORT[blk.type]?.label || blk.type;
                        return (
                          <div
                            key={blk.id}
                            draggable={canEdit}
                            onDragStart={() =>
                              setDragState({ kind: 'reorder', index: idx })
                            }
                            onDragEnd={() => {
                              setDragState(null);
                              setHoverDropIndex(null);
                            }}
                            onDragOver={(e) => {
                              if (!canEdit) return;
                              e.preventDefault();
                              setHoverDropIndex(idx);
                            }}
                            onDrop={(e) => {
                              if (!canEdit) return;
                              e.preventDefault();
                              handleDropAt(idx);
                            }}
                            onClick={() => focusBlockOnCanvas(blk.id)}
                            className={`p-2 rounded-lg border flex items-center justify-between gap-1.5 text-xs cursor-pointer min-w-0 transition-colors ${
                              isSelected
                                ? 'bg-[#1B4332]/5 border-[#1B4332] text-[#18181B]'
                                : 'bg-[#FAF9F6] border-[#E6E4DE] hover:border-[#1B4332]/40'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <GripVertical className="w-3 h-3 text-[#71717A] shrink-0 cursor-grab" />
                              <span className="font-mono text-[10px] text-[#71717A] tabular-nums shrink-0">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="font-medium text-[#18181B] truncate leading-tight">
                                  {blk.title || label}
                                </p>
                                <p className="text-[10px] text-[#71717A] truncate">
                                  {label} · {span}/12
                                </p>
                              </div>
                            </div>
                            {canEdit && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    moveBlock(idx, idx - 1);
                                  }}
                                  className="p-1 rounded hover:bg-white disabled:opacity-30 cursor-pointer"
                                  title="Monter"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === blocksDraft.length - 1}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    moveBlock(idx, idx + 2);
                                  }}
                                  className="p-1 rounded hover:bg-white disabled:opacity-30 cursor-pointer"
                                  title="Descendre"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeBlock(idx);
                                  }}
                                  className="p-1 rounded text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                                  title="Supprimer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {leftTab === 'palette' && (
                <>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={paletteQuery}
                      onChange={(e) => setPaletteQuery(e.target.value)}
                      placeholder="Filtrer les blocs..."
                      className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                    {paletteQuery && (
                      <button
                        type="button"
                        onClick={() => setPaletteQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#18181B]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#71717A]">
                    Glissez un bloc sur la toile ou cliquez pour l’insérer{' '}
                    {selectedBlockIndex >= 0
                      ? 'après la section sélectionnée.'
                      : 'en fin de page.'}
                  </p>
                  {(['Structure', 'E-commerce', 'Réassurance', 'Contact & Médias'] as const).map(
                    (group) => {
                      const items = filteredPalette.filter((i) => i.group === group);
                      if (items.length === 0) return null;
                      return (
                        <div key={group} className="space-y-1.5 min-w-0">
                          <p className="text-[11px] font-semibold text-[#52525B]">
                            {group}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5">
                            {items.map((item) => (
                              <div
                                key={item.type}
                                draggable={canEdit}
                                onDragStart={() =>
                                  setDragState({ kind: 'palette', blockType: item.type })
                                }
                                onDragEnd={() => {
                                  setDragState(null);
                                  setHoverDropIndex(null);
                                }}
                                onClick={() =>
                                  canEdit &&
                                  insertBlockAt(
                                    buildNewBlock(item.type, activeShopType),
                                    insertIndexFromPalette,
                                  )
                                }
                                title={item.hint}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg text-xs font-medium text-[#18181B] hover:border-[#1B4332] cursor-grab active:cursor-grabbing min-w-0"
                              >
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  <GripVertical className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                                  <span className="truncate">{item.label}</span>
                                </span>
                                <Plus className="w-3.5 h-3.5 text-[#1B4332] shrink-0" />
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    },
                  )}
                  {filteredPalette.length === 0 && (
                    <p className="text-xs text-[#71717A] py-4 text-center">
                      Aucun bloc ne correspond à « {paletteQuery} ».
                    </p>
                  )}
                </>
              )}

              {leftTab === 'reusable' && (
                <div className="space-y-3">
                  <p className="text-[11px] text-[#71717A]">
                    Blocs enregistrés pour être réutilisés sur plusieurs pages.
                  </p>
                  {reusableBlocks.length === 0 ? (
                    <p className="text-xs text-[#71717A] py-6 text-center">
                      Aucun bloc réutilisable enregistré. Sélectionnez un bloc sur la toile puis cliquez sur l’icône signet pour l’enregistrer.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {reusableBlocks.map((tpl) => (
                        <div
                          key={tpl.id}
                          draggable={canEdit}
                          onDragStart={() =>
                            setDragState({ kind: 'reusable', template: tpl })
                          }
                          onDragEnd={() => {
                            setDragState(null);
                            setHoverDropIndex(null);
                          }}
                          className="p-2.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg flex items-center justify-between gap-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              canEdit &&
                              insertBlockAt(
                                {
                                  ...tpl.block,
                                  id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                                },
                                insertIndexFromPalette,
                              )
                            }
                            className="text-left flex-1 min-w-0 cursor-pointer"
                          >
                            <p className="font-semibold text-[#18181B] truncate">
                              {tpl.name}
                            </p>
                            <p className="text-[10px] font-mono text-[#71717A]">
                              {tpl.block.type} · {tpl.category}
                            </p>
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => void onDeleteReusableBlock(tpl.id)}
                              className="p-1 text-[#71717A] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {leftTab === 'menus' && (
                <div className="space-y-3">
                  <p className="text-[11px] text-[#71717A]">
                    Organisez l’ordre, la visibilité et l’emplacement des liens dans le site.
                  </p>

                  <div className="space-y-2">
                    {menuDraft.map((item, idx) => (
                      <div
                        key={item.id}
                        className="p-2.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-1 min-w-0">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={item.label}
                            onChange={(e) =>
                              setMenuDraft((prev) =>
                                prev.map((m, i) =>
                                  i === idx ? { ...m, label: e.target.value } : m,
                                ),
                              )
                            }
                            className="flex-1 min-w-0 px-2 py-1 bg-white border border-[#E6E4DE] rounded text-xs"
                          />
                          {canEdit && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setMenuDraft((prev) =>
                                    prev.map((m, i) =>
                                      i === idx ? { ...m, visible: !m.visible } : m,
                                    ),
                                  )
                                }
                                title={item.visible ? 'Masquer ce lien' : 'Afficher ce lien'}
                                className="p-1 text-[#52525B] hover:text-[#18181B] cursor-pointer"
                              >
                                {item.visible ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5 opacity-50" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveMenuDraftItem(idx, -1)}
                                className="p-1 text-[#52525B] disabled:opacity-30 cursor-pointer"
                                title="Monter"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === menuDraft.length - 1}
                                onClick={() => moveMenuDraftItem(idx, 1)}
                                className="p-1 text-[#52525B] disabled:opacity-30 cursor-pointer"
                                title="Descendre"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setMenuDraft((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1 text-[#DC2626] cursor-pointer"
                                title="Supprimer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 min-w-0">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={item.url}
                            onChange={(e) =>
                              setMenuDraft((prev) =>
                                prev.map((m, i) =>
                                  i === idx ? { ...m, url: e.target.value } : m,
                                ),
                              )
                            }
                            className="flex-1 min-w-0 px-2 py-1 font-mono text-[11px] bg-white border border-[#E6E4DE] rounded"
                          />
                          <select
                            disabled={!canEdit}
                            value={item.location}
                            onChange={(e) =>
                              setMenuDraft((prev) =>
                                prev.map((m, i) =>
                                  i === idx
                                    ? {
                                        ...m,
                                        location: e.target.value as NavMenuItem['location'],
                                      }
                                    : m,
                                ),
                              )
                            }
                            className="px-1.5 py-1 text-[11px] bg-white border border-[#E6E4DE] rounded shrink-0 max-w-full"
                          >
                            <option value="both">Header + Footer</option>
                            <option value="header">Header</option>
                            <option value="footer">Footer</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>

                  {canEdit && (
                    <div className="p-3 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-2">
                      <input
                        type="text"
                        value={newMenuLabel}
                        onChange={(e) => setNewMenuLabel(e.target.value)}
                        placeholder="Libellé du lien"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E6E4DE] rounded"
                      />
                      <div className="flex flex-wrap sm:flex-nowrap gap-1.5 min-w-0">
                        <input
                          type="text"
                          value={newMenuUrl}
                          onChange={(e) => setNewMenuUrl(e.target.value)}
                          placeholder="/catalogue"
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E6E4DE] rounded"
                        />
                        <select
                          value={newMenuLocation}
                          onChange={(e) =>
                            setNewMenuLocation(e.target.value as NavMenuItem['location'])
                          }
                          className="px-2 py-1.5 text-xs bg-white border border-[#E6E4DE] rounded shrink-0"
                        >
                          <option value="both">Partout</option>
                          <option value="header">Header</option>
                          <option value="footer">Footer</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!newMenuLabel.trim()) return;
                          setMenuDraft((prev) => [
                            ...prev,
                            {
                              id: `nav_${Date.now()}`,
                              label: newMenuLabel.trim(),
                              url: sanitizeSafeUrl(newMenuUrl, '/'),
                              location: newMenuLocation,
                              order: prev.length,
                              visible: true,
                            },
                          ]);
                          setNewMenuLabel('');
                        }}
                        className="w-full py-1.5 text-xs font-medium border border-[#E6E4DE] bg-white rounded hover:bg-[#F1F0EC] cursor-pointer"
                      >
                        + Ajouter au menu
                      </button>
                      <button
                        type="button"
                        disabled={busy === 'save-menus'}
                        onClick={() => void handleSaveMenusClick()}
                        className="w-full py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg cursor-pointer"
                      >
                        Enregistrer les menus
                      </button>
                    </div>
                  )}
                </div>
              )}

              {leftTab === 'seo' && (
                <div className="space-y-3 text-xs">
                  <p className="text-[11px] text-[#71717A]">
                    Métadonnées Open Graph et aperçu dans les moteurs de recherche.
                  </p>

                  {/* Live Google SERP Preview */}
                  <div className="p-3 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-1 min-w-0">
                    <p className="text-[10px] font-mono text-[#16A34A] truncate">
                      {buildPagePath(
                        sanitizeSlug(slugDraft || 'page'),
                        Boolean(activePage?.isHomepage),
                        siteId,
                      )}
                    </p>
                    <p className="text-xs font-semibold text-[#1D4ED8] line-clamp-1">
                      {seoTitleDraft.trim() ||
                        `${titleDraft || 'Page'} — ${boutique.name}`}
                    </p>
                    <p className="text-[11px] text-[#52525B] line-clamp-2 leading-relaxed">
                      {seoDescDraft.trim() || boutique.tagline}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label className="font-medium text-[#52525B]">Balise Title SEO</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      maxLength={160}
                      value={seoTitleDraft}
                      onChange={(e) => setSeoTitleDraft(e.target.value)}
                      placeholder={`${titleDraft} — ${boutique.name}`}
                      className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium text-[#52525B]">Meta Description</label>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      maxLength={320}
                      value={seoDescDraft}
                      onChange={(e) => setSeoDescDraft(e.target.value)}
                      placeholder={boutique.tagline}
                      className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg resize-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium text-[#52525B]">Image Open Graph</label>
                    <div className="flex gap-1.5 min-w-0">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={seoOgImgDraft}
                        onChange={(e) => setSeoOgImgDraft(e.target.value)}
                        placeholder="https://... ou /src/assets/..."
                        className="flex-1 min-w-0 px-2.5 py-1.5 font-mono text-[11px] bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setMediaPickerTarget('seoOg')}
                          className="px-2.5 py-1.5 border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] shrink-0 cursor-pointer"
                          title="Choisir depuis la médiathèque"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={seoNoIndexDraft}
                      onChange={(e) => setSeoNoIndexDraft(e.target.checked)}
                    />
                    Masquer des moteurs de recherche (noindex)
                  </label>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* CENTER CANVAS: Interactive Drag & Drop Preview / Live Preview */}
        <div className="min-w-0 w-full bg-[#EAE8E1] border border-[#E6E4DE] rounded-xl p-2 sm:p-4 overflow-x-hidden flex justify-center">
          <div
            style={{
              ...themeToCssVars(themeTokens),
              backgroundColor: themeTokens.canvasBg,
              color: themeTokens.textPrimary,
              fontFamily: themeTokens.bodyFont,
            }}
            className={`border border-[#E6E4DE] rounded-xl transition-all min-h-[540px] min-w-0 overflow-x-hidden ${
              viewport === 'mobile'
                ? 'w-full max-w-[375px]'
                : viewport === 'tablet'
                  ? 'w-full max-w-[768px]'
                  : 'w-full'
            }`}
          >
            {blocksDraft.length === 0 ? (
              <div
                onDragOver={(e) => {
                  if (!canEdit) return;
                  e.preventDefault();
                  setHoverDropIndex(0);
                }}
                onDrop={(e) => {
                  if (!canEdit) return;
                  e.preventDefault();
                  handleDropAt(0);
                }}
                className={`m-4 sm:m-6 p-8 sm:p-12 border-2 border-dashed rounded-xl text-center text-xs space-y-4 ${
                  hoverDropIndex === 0
                    ? 'border-[#1B4332] bg-[#1B4332]/10 text-[#1B4332]'
                    : 'border-[#E6E4DE] text-[#71717A]'
                }`}
              >
                <p>
                  Glissez un bloc depuis la palette ou démarrez avec le générateur interactif.
                </p>
                {canEdit && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setGeneratorOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Ouvrir le générateur interactif
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        insertBlockAt(buildNewBlock('hero', activeShopType), 0)
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-[#E6E4DE] text-[#18181B] rounded-lg hover:bg-[#FAF9F6] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Ajouter un Hero
                    </button>
                  </div>
                )}
              </div>
            ) : editorMode === 'preview' ? (
              <div className="pt-4 min-w-0">
                <PageRenderer
                  blocks={blocksDraft}
                  boutique={boutique}
                  products={products}
                  reviews={reviews}
                  pageSlug={slugDraft}
                  onlineOrderingEnabled={onlineOrderingEnabled}
                  stockBadgesEnabled={stockBadgesEnabled}
                />
              </div>
            ) : (
              <div
                ref={canvasGridRef}
                className={`p-3 grid gap-3 items-stretch min-w-0 ${
                  viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-12'
                }`}
              >
                {blocksDraft.map((blk, idx) => {
                  const isSelected = blk.id === selectedBlockId;
                  const isInlineEditing = inlineEditBlockId === blk.id;
                  const support = BLOCK_SUPPORT[blk.type];
                  const effectiveSpan =
                    resizingBlock?.blockId === blk.id
                      ? resizingBlock.currentSpan
                      : (blk.settings?.layout?.colSpan ?? 12);
                  const colSpanClass =
                    viewport === 'mobile'
                      ? 'col-span-1'
                      : effectiveSpan === 4
                        ? 'col-span-1 md:col-span-4'
                        : effectiveSpan === 6
                          ? 'col-span-1 md:col-span-6'
                          : effectiveSpan === 8
                            ? 'col-span-1 md:col-span-8'
                            : 'col-span-1 md:col-span-12';

                  return (
                    <React.Fragment key={blk.id}>
                      <div
                        ref={(el) => {
                          blockDomRefs.current[blk.id] = el;
                        }}
                        draggable={canEdit && !resizingBlock && !isInlineEditing}
                        onDragStart={() =>
                          setDragState({ kind: 'reorder', index: idx })
                        }
                        onDragEnd={() => {
                          setDragState(null);
                          setHoverDropIndex(null);
                        }}
                        onDragOver={(e) => {
                          if (!canEdit) return;
                          e.preventDefault();
                          setHoverDropIndex(idx);
                        }}
                        onDragLeave={() => {
                          if (hoverDropIndex === idx) setHoverDropIndex(null);
                        }}
                        onDrop={(e) => {
                          if (!canEdit) return;
                          e.preventDefault();
                          handleDropAt(idx);
                        }}
                        onClick={() => setSelectedBlockId(blk.id)}
                        onDoubleClick={(e) => {
                          if (!canEdit) return;
                          e.stopPropagation();
                          setSelectedBlockId(blk.id);
                          setInlineEditBlockId(blk.id);
                        }}
                        className={`group relative rounded-xl transition-all border min-w-0 flex flex-col ${colSpanClass} ${
                          hoverDropIndex === idx
                            ? 'border-[#1B4332] ring-2 ring-[#1B4332]/40 bg-[#1B4332]/5'
                            : isSelected
                              ? 'border-[#1B4332] ring-2 ring-[#1B4332]/20'
                              : 'border-transparent hover:border-[#D4D2CA]'
                        }`}
                      >
                        {/* Quiet corner label on hover for unselected blocks (avoids permanent toolbar bloat) */}
                        {!isSelected && (
                          <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute top-1.5 left-2 z-10 px-2 py-0.5 bg-white/95 border border-[#E6E4DE] rounded text-[10px] font-medium text-[#52525B]">
                            {support.label} · {effectiveSpan}/12
                          </div>
                        )}

                        {/* Selected Block Contextual Toolbar */}
                        {isSelected && (
                          <div className="px-2.5 py-1.5 bg-white/95 border-b border-[#E6E4DE] rounded-t-xl flex flex-wrap items-center justify-between gap-1.5 text-[11px] min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <GripVertical className="w-3.5 h-3.5 text-[#71717A] cursor-grab shrink-0" />
                              <span className="font-mono font-semibold text-[#1B4332] shrink-0">
                                {blk.type}
                              </span>
                              <span className="text-[#52525B] truncate">
                                {blk.title || 'Sans titre'}
                              </span>
                            </div>
                            {canEdit && (
                              <div className="flex flex-wrap items-center gap-1 shrink-0">
                                {viewport !== 'mobile' && (
                                  <div className="inline-flex items-center bg-[#FAF9F6] border border-[#E6E4DE] rounded p-0.5 mr-0.5">
                                    {([4, 6, 8, 12] as const).map((span) => (
                                      <button
                                        key={span}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          updateBlockColSpan(blk.id, span);
                                        }}
                                        title={`Largeur ${span}/12 colonnes`}
                                        className={`px-1 py-0.5 text-[10px] font-mono rounded cursor-pointer ${
                                          effectiveSpan === span
                                            ? 'bg-[#1B4332] text-white'
                                            : 'text-[#52525B] hover:text-[#18181B]'
                                        }`}
                                      >
                                        {span === 12
                                          ? '100%'
                                          : span === 8
                                            ? '2/3'
                                            : span === 6
                                              ? '1/2'
                                              : '1/3'}
                                      </button>
                                    ))}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInlineEditBlockId((prev) =>
                                      prev === blk.id ? null : blk.id,
                                    );
                                  }}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                                    isInlineEditing
                                      ? 'bg-[#1B4332] text-white'
                                      : 'hover:bg-[#F1F0EC] text-[#18181B]'
                                  }`}
                                  title="Éditer le texte directement ici (ou double-clic)"
                                >
                                  {isInlineEditing ? (
                                    <>
                                      <Check className="w-3 h-3" />
                                      <span>OK</span>
                                    </>
                                  ) : (
                                    <>
                                      <Pencil className="w-3 h-3" />
                                      <span>Texte</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setQuickInsertIndex((prev) =>
                                      prev === idx + 1 ? null : idx + 1,
                                    );
                                  }}
                                  className="p-1 hover:bg-[#F1F0EC] rounded cursor-pointer text-[#1B4332]"
                                  title="Insérer un bloc après celui-ci"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    moveBlock(idx, idx - 1);
                                  }}
                                  className="p-1 hover:bg-[#F1F0EC] rounded disabled:opacity-30 cursor-pointer"
                                  title="Monter"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === blocksDraft.length - 1}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    moveBlock(idx, idx + 2);
                                  }}
                                  className="p-1 hover:bg-[#F1F0EC] rounded disabled:opacity-30 cursor-pointer"
                                  title="Descendre"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    duplicateBlock(idx);
                                  }}
                                  className="p-1 hover:bg-[#F1F0EC] rounded cursor-pointer"
                                  title="Dupliquer"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSavingReusableIdx(idx);
                                    setReusableName(blk.title || `Modèle ${blk.type}`);
                                  }}
                                  className="p-1 hover:bg-[#F1F0EC] rounded cursor-pointer"
                                  title="Enregistrer comme modèle réutilisable"
                                >
                                  <BookmarkPlus className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeBlock(idx);
                                  }}
                                  className="p-1 text-[#DC2626] hover:bg-[#DC2626]/10 rounded cursor-pointer"
                                  title="Supprimer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Direct In-Canvas Inline Text Editor */}
                        {canEdit && isSelected && isInlineEditing && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="p-3 bg-white border-b border-[#E6E4DE] space-y-2 text-xs text-[#18181B]"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-medium text-[#52525B]">
                                  Titre
                                </label>
                                <input
                                  type="text"
                                  maxLength={160}
                                  value={blk.title || ''}
                                  onChange={(e) =>
                                    updateBlockById(blk.id, { title: e.target.value })
                                  }
                                  className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-md"
                                />
                              </div>
                              {support.hasSubtitle && (
                                <div className="space-y-1 min-w-0">
                                  <label className="text-[11px] font-medium text-[#52525B]">
                                    Sous-titre
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={240}
                                    value={blk.subtitle || ''}
                                    onChange={(e) =>
                                      updateBlockById(blk.id, { subtitle: e.target.value })
                                    }
                                    className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-md"
                                  />
                                </div>
                              )}
                            </div>
                            {support.hasContent && (
                              <div className="space-y-1">
                                <label className="text-[11px] font-medium text-[#52525B]">
                                  Contenu
                                </label>
                                <textarea
                                  rows={2}
                                  maxLength={5000}
                                  value={blk.content || ''}
                                  onChange={(e) =>
                                    updateBlockById(blk.id, { content: e.target.value })
                                  }
                                  className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-md resize-none"
                                />
                              </div>
                            )}
                            {support.hasButton && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div className="space-y-1 min-w-0">
                                  <label className="text-[11px] font-medium text-[#52525B]">
                                    Libellé du bouton
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={80}
                                    value={blk.buttonText || ''}
                                    onChange={(e) =>
                                      updateBlockById(blk.id, {
                                        buttonText: e.target.value,
                                      })
                                    }
                                    className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-md"
                                  />
                                </div>
                                {support.hasButtonUrl && (
                                  <div className="space-y-1 min-w-0">
                                    <label className="text-[11px] font-medium text-[#52525B]">
                                      URL du bouton
                                    </label>
                                    <input
                                      type="text"
                                      maxLength={500}
                                      value={blk.buttonUrl || ''}
                                      onChange={(e) =>
                                        updateBlockById(blk.id, {
                                          buttonUrl: e.target.value,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 font-mono text-[11px] bg-[#FAF9F6] border border-[#E6E4DE] rounded-md"
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="pointer-events-none flex-1 min-w-0 overflow-x-hidden px-1">
                          <PageRenderer
                            blocks={[blk]}
                            boutique={boutique}
                            products={products}
                            reviews={reviews}
                            pageSlug={slugDraft}
                            onlineOrderingEnabled={onlineOrderingEnabled}
                            stockBadgesEnabled={stockBadgesEnabled}
                            embedded
                          />
                        </div>

                        {/* Live Drag-Resize Width Indicator during active resize */}
                        {resizingBlock?.blockId === blk.id && (
                          <div className="pointer-events-none absolute bottom-2 right-4 px-2 py-0.5 bg-[#1B4332] text-white text-[10px] font-mono rounded shadow-sm z-20 tabular-nums">
                            {resizingBlock.currentSpan}/12 ·{' '}
                            {Math.round((resizingBlock.currentSpan / 12) * 100)}%
                          </div>
                        )}

                        {canEdit && viewport !== 'mobile' && (
                          <div
                            role="separator"
                            aria-orientation="vertical"
                            title="Glisser pour redimensionner la largeur (1/3, 1/2, 2/3, 100%)"
                            onPointerDown={(e) =>
                              startHorizontalResize(
                                e,
                                blk.id,
                                (blk.settings?.layout?.colSpan ?? 12) as 4 | 6 | 8 | 12,
                              )
                            }
                            className="hidden md:flex absolute top-9 bottom-2 right-0 w-2.5 cursor-ew-resize items-center justify-center group/handle z-10"
                          >
                            <span
                              className={`w-1 h-10 rounded-full transition-colors ${
                                resizingBlock?.blockId === blk.id
                                  ? 'bg-[#1B4332]'
                                  : isSelected
                                    ? 'bg-[#1B4332]/40 group-hover/handle:bg-[#1B4332]'
                                    : 'bg-transparent group-hover:bg-[#D4D2CA] group-hover/handle:bg-[#1B4332]'
                              }`}
                            />
                          </div>
                        )}
                      </div>

                      {canEdit && quickInsertIndex === idx + 1 && (
                        <div className="col-span-full bg-white border border-[#1B4332]/40 rounded-xl p-3 space-y-2 shadow-sm min-w-0">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#18181B]">
                              Insérer un bloc après « {blk.title || blk.type} »
                            </span>
                            <button
                              type="button"
                              onClick={() => setQuickInsertIndex(null)}
                              className="p-1 text-[#71717A] hover:text-[#18181B] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                            {PALETTE_ITEMS.map((item) => (
                              <button
                                key={item.type}
                                type="button"
                                onClick={() => {
                                  insertBlockAt(
                                    buildNewBlock(item.type, activeShopType),
                                    idx + 1,
                                  );
                                  setQuickInsertIndex(null);
                                }}
                                className="px-2.5 py-1.5 text-left text-[11px] font-medium bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg hover:border-[#1B4332] hover:text-[#1B4332] truncate cursor-pointer"
                              >
                                + {item.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}

                {/* Quick-insert panel at end of page */}
                {canEdit && quickInsertIndex === blocksDraft.length && (
                  <div className="col-span-full bg-white border border-[#1B4332]/40 rounded-xl p-3 space-y-2 shadow-sm min-w-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#18181B]">
                        Ajouter un bloc en fin de page
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuickInsertIndex(null)}
                        className="p-1 text-[#71717A] hover:text-[#18181B] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                      {PALETTE_ITEMS.map((item) => (
                        <button
                          key={item.type}
                          type="button"
                          onClick={() => {
                            insertBlockAt(
                              buildNewBlock(item.type, activeShopType),
                              blocksDraft.length,
                            );
                            setQuickInsertIndex(null);
                          }}
                          className="px-2.5 py-1.5 text-left text-[11px] font-medium bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg hover:border-[#1B4332] hover:text-[#1B4332] truncate cursor-pointer"
                        >
                          + {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Interactive Dropzone + Quick Insert bar AFTER last block */}
                {canEdit && (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setHoverDropIndex(blocksDraft.length);
                    }}
                    onDragLeave={() => setHoverDropIndex(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropAt(blocksDraft.length);
                    }}
                    className={`col-span-full transition-all rounded-xl flex flex-wrap items-center justify-center gap-3 px-3 ${
                      hoverDropIndex === blocksDraft.length
                        ? 'py-4 border-2 border-dashed border-[#1B4332] bg-[#1B4332]/10 text-[11px] font-semibold text-[#1B4332]'
                        : 'py-2.5 border border-dashed border-[#D1CFC7]/80 bg-white/60 text-xs text-[#52525B]'
                    }`}
                  >
                    {hoverDropIndex === blocksDraft.length ? (
                      <span>Déposer le bloc ici</span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setQuickInsertIndex((prev) =>
                              prev === blocksDraft.length ? null : blocksDraft.length,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white border border-[#E6E4DE] rounded-md hover:border-[#1B4332] hover:text-[#1B4332] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Insérer un bloc ici
                        </button>
                        <button
                          type="button"
                          onClick={() => setGeneratorOpen(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#1B4332] hover:underline cursor-pointer"
                        >
                          <Wand2 className="w-3 h-3" />
                          Générer une structure complète
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANE: Contextual Block Property Inspector */}
        {editorMode === 'edit' && showRightPane && (
          <aside className="min-w-0 w-full bg-white border border-[#E6E4DE] rounded-xl p-4 xl:max-h-[750px] xl:overflow-y-auto space-y-4">
            {!selectedBlock || !selectedSupport ? (
              <div className="py-12 text-center text-xs text-[#71717A] space-y-2">
                <p className="font-medium text-[#18181B]">Inspecteur de bloc</p>
                <p>
                  Cliquez sur un bloc sur la toile pour éditer ses propriétés, ou double-cliquez pour modifier son texte directement.
                </p>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                {/* Header + Quick Block Actions */}
                <div className="pb-2.5 border-b border-[#E6E4DE] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#18181B] truncate">
                        {selectedSupport.label}
                      </p>
                      <p className="text-[10px] font-mono text-[#71717A]">
                        #{selectedBlockIndex + 1} · {selectedBlock.type}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedBlockId(null)}
                      className="text-[#71717A] hover:text-[#18181B] cursor-pointer"
                      title="Désélectionner (Échap)"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={selectedBlockIndex <= 0}
                        onClick={() =>
                          moveBlock(selectedBlockIndex, selectedBlockIndex - 1)
                        }
                        className="flex-1 py-1 text-[11px] border border-[#E6E4DE] rounded hover:bg-[#FAF9F6] disabled:opacity-35 cursor-pointer"
                        title="Monter le bloc"
                      >
                        Monter
                      </button>
                      <button
                        type="button"
                        disabled={selectedBlockIndex >= blocksDraft.length - 1}
                        onClick={() =>
                          moveBlock(selectedBlockIndex, selectedBlockIndex + 2)
                        }
                        className="flex-1 py-1 text-[11px] border border-[#E6E4DE] rounded hover:bg-[#FAF9F6] disabled:opacity-35 cursor-pointer"
                        title="Descendre le bloc"
                      >
                        Descendre
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateBlock(selectedBlockIndex)}
                        className="p-1.5 border border-[#E6E4DE] rounded hover:bg-[#FAF9F6] cursor-pointer"
                        title="Dupliquer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBlock(selectedBlockIndex)}
                        className="p-1.5 border border-[#E6E4DE] text-[#DC2626] rounded hover:bg-[#DC2626]/5 cursor-pointer"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Contextual Content Fields */}
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="font-medium text-[#52525B]">Titre</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      maxLength={160}
                      value={selectedBlock.title || ''}
                      onChange={(e) => updateSelectedBlock({ title: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                  </div>

                  {selectedSupport.hasSubtitle && (
                    <div className="space-y-1">
                      <label className="font-medium text-[#52525B]">Sous-titre</label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        maxLength={240}
                        value={selectedBlock.subtitle || ''}
                        onChange={(e) => updateSelectedBlock({ subtitle: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                      />
                    </div>
                  )}

                  {selectedSupport.hasContent && (
                    <div className="space-y-1">
                      <label className="font-medium text-[#52525B]">Contenu</label>
                      <textarea
                        rows={4}
                        disabled={!canEdit}
                        maxLength={5000}
                        value={selectedBlock.content || ''}
                        onChange={(e) => updateSelectedBlock({ content: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg resize-y"
                      />
                    </div>
                  )}

                  {selectedSupport.hasButton && (
                    <div className="space-y-2">
                      <div
                        className={`grid gap-2 ${
                          selectedSupport.hasButtonUrl
                            ? 'grid-cols-1 sm:grid-cols-2'
                            : 'grid-cols-1'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <label className="font-medium text-[#52525B]">
                            Libellé du bouton
                          </label>
                          <input
                            type="text"
                            disabled={!canEdit}
                            maxLength={80}
                            value={selectedBlock.buttonText || ''}
                            onChange={(e) =>
                              updateSelectedBlock({ buttonText: e.target.value })
                            }
                            className="w-full min-w-0 px-2 py-1.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                          />
                        </div>
                        {selectedSupport.hasButtonUrl && (
                          <div className="space-y-1 min-w-0">
                            <label className="font-medium text-[#52525B]">URL bouton</label>
                            <input
                              type="text"
                              disabled={!canEdit}
                              maxLength={500}
                              value={selectedBlock.buttonUrl || ''}
                              onChange={(e) =>
                                updateSelectedBlock({ buttonUrl: e.target.value })
                              }
                              className="w-full min-w-0 px-2 py-1.5 font-mono text-[11px] bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                            />
                          </div>
                        )}
                      </div>
                      {selectedSupport.hasButtonUrl &&
                        selectedBlock.buttonUrl &&
                        !isSafeUrl(selectedBlock.buttonUrl) && (
                          <p className="text-[11px] text-[#DC2626] break-words">
                            URL refusée (utilisez /, #, https://, mailto: ou tel:).
                          </p>
                        )}
                    </div>
                  )}

                  {(selectedSupport.hasImage || selectedSupport.hasVideo) && (
                    <div className="space-y-1.5">
                      <label className="font-medium text-[#52525B]">
                        {selectedSupport.hasVideo
                          ? 'URL Vidéo (MP4 / WebM)'
                          : 'Image du bloc'}
                      </label>
                      {selectedSupport.hasImage &&
                        selectedBlock.imageUrl &&
                        isSafeUrl(selectedBlock.imageUrl) && (
                          <div className="aspect-[16/9] w-full rounded-lg overflow-hidden border border-[#E6E4DE] bg-[#F1F0EC]">
                            <img
                              src={selectedBlock.imageUrl}
                              alt={selectedBlock.title || 'Aperçu image'}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                      <div className="flex gap-1.5 min-w-0">
                        <input
                          type="text"
                          disabled={!canEdit}
                          maxLength={500}
                          value={selectedBlock.imageUrl || ''}
                          onChange={(e) =>
                            updateSelectedBlock({ imageUrl: e.target.value })
                          }
                          placeholder={
                            selectedSupport.hasVideo
                              ? 'https://.../video.mp4'
                              : '/src/assets/images/...'
                          }
                          className="flex-1 min-w-0 px-2.5 py-1.5 font-mono text-[11px] bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                        />
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setMediaPickerTarget('blockImage')}
                            className="px-2.5 py-1.5 border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] shrink-0 cursor-pointer"
                            title="Ouvrir la médiathèque"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Layout Controls */}
                <div className="p-3 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-2">
                  <p className="font-semibold text-[#18181B]">Mise en page du bloc</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      disabled={!canEdit}
                      aria-label="Largeur du bloc"
                      value={selectedBlock.settings?.layout?.colSpan ?? 12}
                      onChange={(e) =>
                        updateSelectedLayout({
                          colSpan: Number(e.target.value) as BlockLayout['colSpan'],
                        })
                      }
                      className="w-full min-w-0 px-2 py-1.5 bg-white border border-[#E6E4DE] rounded"
                    >
                      <option value={12}>Largeur 100% (12/12)</option>
                      <option value={8}>Largeur 2/3 (8/12)</option>
                      <option value={6}>Largeur 1/2 (6/12)</option>
                      <option value={4}>Largeur 1/3 (4/12)</option>
                    </select>
                    <select
                      disabled={!canEdit}
                      aria-label="Hauteur minimale"
                      value={selectedBlock.settings?.layout?.minHeight ?? 'auto'}
                      onChange={(e) =>
                        updateSelectedLayout({
                          minHeight: e.target.value as BlockLayout['minHeight'],
                        })
                      }
                      className="w-full min-w-0 px-2 py-1.5 bg-white border border-[#E6E4DE] rounded"
                    >
                      <option value="auto">Hauteur auto</option>
                      <option value="compact">Hauteur compacte</option>
                      <option value="medium">Hauteur moyenne</option>
                      <option value="tall">Hauteur haute</option>
                    </select>
                    {selectedSupport.hasLayoutColumns && (
                      <select
                        disabled={!canEdit}
                        aria-label="Colonnes internes"
                        value={selectedBlock.settings?.layout?.columns ?? 3}
                        onChange={(e) =>
                          updateSelectedLayout({
                            columns: Number(e.target.value) as BlockLayout['columns'],
                          })
                        }
                        className="w-full min-w-0 px-2 py-1.5 bg-white border border-[#E6E4DE] rounded"
                      >
                        <option value={1}>1 colonne interne</option>
                        <option value={2}>2 colonnes internes</option>
                        <option value={3}>3 colonnes internes</option>
                      </select>
                    )}
                    <select
                      disabled={!canEdit}
                      aria-label="Marges verticales"
                      value={selectedBlock.settings?.layout?.padding ?? 'normal'}
                      onChange={(e) =>
                        updateSelectedLayout({
                          padding: e.target.value as BlockLayout['padding'],
                        })
                      }
                      className="px-2 py-1.5 bg-white border border-[#E6E4DE] rounded"
                    >
                      <option value="compact">Marge compacte</option>
                      <option value="normal">Marge normale</option>
                      <option value="spacious">Marge large</option>
                    </select>
                    <select
                      disabled={!canEdit}
                      aria-label="Alignement"
                      value={selectedBlock.settings?.layout?.align ?? 'left'}
                      onChange={(e) =>
                        updateSelectedLayout({
                          align: e.target.value as BlockLayout['align'],
                        })
                      }
                      className="px-2 py-1.5 bg-white border border-[#E6E4DE] rounded"
                    >
                      <option value="left">Aligné à gauche</option>
                      <option value="center">Centré</option>
                    </select>
                    <select
                      disabled={!canEdit}
                      aria-label="Style de fond"
                      value={selectedBlock.settings?.layout?.tone ?? 'default'}
                      onChange={(e) =>
                        updateSelectedLayout({
                          tone: e.target.value as BlockLayout['tone'],
                        })
                      }
                      className="px-2 py-1.5 bg-white border border-[#E6E4DE] rounded"
                    >
                      <option value="default">Fond standard</option>
                      <option value="surface">Fond carte</option>
                      <option value="accent">Fond accentué</option>
                    </select>
                  </div>
                </div>

                {/* Product grid settings */}
                {selectedSupport.hasProducts && (
                  <div className="p-3 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-2.5">
                    <p className="font-semibold text-[#18181B]">Filtres produits</p>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={
                          selectedBlock.settings?.onlyFeatured ??
                          selectedBlock.type === 'featuredproducts'
                        }
                        onChange={(e) =>
                          updateSelectedBlock({
                            settings: {
                              ...selectedBlock.settings,
                              onlyFeatured: e.target.checked,
                            },
                          })
                        }
                      />
                      Uniquement « Signature »
                    </label>
                    <select
                      disabled={!canEdit}
                      value={selectedBlock.settings?.categoryFilter || 'Tous'}
                      onChange={(e) =>
                        updateSelectedBlock({
                          settings: {
                            ...selectedBlock.settings,
                            categoryFilter: e.target.value,
                          },
                        })
                      }
                      className="w-full px-2 py-1.5 bg-white border border-[#E6E4DE] rounded"
                    >
                      <option value="Tous">Toutes catégories</option>
                      {Array.from(new Set(products.map((p) => p.category))).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] text-[#52525B]">
                        Nombre max d’articles
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        disabled={!canEdit}
                        value={
                          selectedBlock.settings?.maxItems ??
                          (selectedBlock.type === 'featuredproducts' ? 4 : 12)
                        }
                        onChange={(e) =>
                          updateSelectedBlock({
                            settings: {
                              ...selectedBlock.settings,
                              maxItems: Math.max(
                                1,
                                Math.min(24, Math.round(Number(e.target.value) || 4)),
                              ),
                            },
                          })
                        }
                        className="w-20 px-2 py-1 font-mono tabular-nums bg-white border border-[#E6E4DE] rounded text-right"
                      />
                    </div>
                  </div>
                )}

                {/* Nested items */}
                {selectedSupport.hasItems && (
                  <div className="p-3 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#18181B]">
                        Éléments ({selectedBlock.items?.length || 0})
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedBlock({
                              items: [
                                ...(selectedBlock.items || []),
                                buildEmptyBlockItem(selectedBlock.type, activeShopType),
                              ],
                            })
                          }
                          className="px-2 py-1 bg-[#18181B] text-white rounded text-[11px] cursor-pointer"
                        >
                          + Ajouter
                        </button>
                      )}
                    </div>
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                      {(selectedBlock.items || []).map((it, itIdx) => {
                        const itemsList = selectedBlock.items || [];
                        return (
                          <div
                            key={it.id}
                            className="p-2 bg-white border border-[#E6E4DE] rounded space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-[10px] text-[#71717A]">
                              <span className="font-mono tabular-nums">#{itIdx + 1}</span>
                              {canEdit && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={itIdx === 0}
                                    onClick={() => {
                                      const copy = [...itemsList];
                                      const [moved] = copy.splice(itIdx, 1);
                                      copy.splice(itIdx - 1, 0, moved);
                                      updateSelectedBlock({ items: copy });
                                    }}
                                    className="p-0.5 hover:text-[#18181B] disabled:opacity-30 cursor-pointer"
                                    title="Monter"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={itIdx === itemsList.length - 1}
                                    onClick={() => {
                                      const copy = [...itemsList];
                                      const [moved] = copy.splice(itIdx, 1);
                                      copy.splice(itIdx + 1, 0, moved);
                                      updateSelectedBlock({ items: copy });
                                    }}
                                    className="p-0.5 hover:text-[#18181B] disabled:opacity-30 cursor-pointer"
                                    title="Descendre"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSelectedBlock({
                                        items: itemsList.filter((_, i) => i !== itIdx),
                                      })
                                    }
                                    className="text-[#DC2626] ml-1 cursor-pointer"
                                  >
                                    Retirer
                                  </button>
                                </div>
                              )}
                            </div>

                            {selectedBlock.type === 'faq' ? (
                              <>
                                <input
                                  type="text"
                                  disabled={!canEdit}
                                  value={it.question || ''}
                                  onChange={(e) =>
                                    updateSelectedBlock({
                                      items: itemsList.map((x, i) =>
                                        i === itIdx ? { ...x, question: e.target.value } : x,
                                      ),
                                    })
                                  }
                                  placeholder="Question"
                                  className="w-full px-2 py-1 bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                                />
                                <textarea
                                  rows={2}
                                  disabled={!canEdit}
                                  value={it.answer || ''}
                                  onChange={(e) =>
                                    updateSelectedBlock({
                                      items: itemsList.map((x, i) =>
                                        i === itIdx ? { ...x, answer: e.target.value } : x,
                                      ),
                                    })
                                  }
                                  placeholder="Réponse"
                                  className="w-full px-2 py-1 bg-[#FAF9F6] border border-[#E6E4DE] rounded resize-none"
                                />
                              </>
                            ) : (
                              <>
                                <input
                                  type="text"
                                  disabled={!canEdit}
                                  value={
                                    selectedBlock.type === 'testimonials'
                                      ? it.author || it.title || ''
                                      : it.title || ''
                                  }
                                  onChange={(e) =>
                                    updateSelectedBlock({
                                      items: itemsList.map((x, i) =>
                                        i === itIdx
                                          ? selectedBlock.type === 'testimonials'
                                            ? {
                                                ...x,
                                                author: e.target.value,
                                                title: e.target.value,
                                              }
                                            : { ...x, title: e.target.value }
                                          : x,
                                      ),
                                    })
                                  }
                                  placeholder={
                                    selectedBlock.type === 'testimonials'
                                      ? 'Nom du client'
                                      : 'Titre / Jour'
                                  }
                                  className="w-full px-2 py-1 bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                                />

                                {selectedBlock.type === 'blogfeed' && (
                                  <input
                                    type="text"
                                    disabled={!canEdit}
                                    value={it.subtitle || ''}
                                    onChange={(e) =>
                                      updateSelectedBlock({
                                        items: itemsList.map((x, i) =>
                                          i === itIdx ? { ...x, subtitle: e.target.value } : x,
                                        ),
                                      })
                                    }
                                    placeholder="Catégorie / Date (ex : 12 mars)"
                                    className="w-full px-2 py-1 bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                                  />
                                )}

                                {selectedBlock.type === 'testimonials' && (
                                  <div className="flex items-center justify-between gap-2 px-1">
                                    <span className="text-[11px] text-[#52525B]">Note</span>
                                    <div className="flex items-center gap-0.5">
                                      {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                          key={star}
                                          type="button"
                                          disabled={!canEdit}
                                          onClick={() =>
                                            updateSelectedBlock({
                                              items: itemsList.map((x, i) =>
                                                i === itIdx ? { ...x, rating: star } : x,
                                              ),
                                            })
                                          }
                                          className="p-0.5 cursor-pointer"
                                          title={`${star}/5 étoiles`}
                                        >
                                          <Star
                                            className={`w-3.5 h-3.5 ${
                                              star <= (it.rating || 5)
                                                ? 'text-[#9A6B2F] fill-[#9A6B2F]'
                                                : 'text-[#D4D2CA]'
                                            }`}
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {selectedBlock.type === 'imagegallery' && (
                                  <div className="flex gap-1 min-w-0">
                                    <input
                                      type="text"
                                      disabled={!canEdit}
                                      value={it.imageUrl || ''}
                                      onChange={(e) =>
                                        updateSelectedBlock({
                                          items: itemsList.map((x, i) =>
                                            i === itIdx
                                              ? { ...x, imageUrl: e.target.value }
                                              : x,
                                          ),
                                        })
                                      }
                                      placeholder="URL image"
                                      className="flex-1 min-w-0 px-2 py-1 font-mono text-[10px] bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                                    />
                                    {canEdit && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setMediaPickerTarget({ itemIndex: itIdx })
                                        }
                                        className="px-2 py-1 border border-[#E6E4DE] rounded shrink-0 cursor-pointer"
                                      >
                                        <ImageIcon className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                )}

                                <input
                                  type="text"
                                  disabled={!canEdit}
                                  value={it.description || ''}
                                  onChange={(e) =>
                                    updateSelectedBlock({
                                      items: itemsList.map((x, i) =>
                                        i === itIdx
                                          ? { ...x, description: e.target.value }
                                          : x,
                                      ),
                                    })
                                  }
                                  placeholder="Description / Horaires"
                                  className="w-full px-2 py-1 bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                                />
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Save Reusable Block Modal */}
      {savingReusableIdx !== null && blocksDraft[savingReusableIdx] && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E4DE] rounded-xl max-w-sm w-full p-5 space-y-3">
            <h4 className="text-sm font-semibold text-[#18181B]">
              Enregistrer dans la bibliothèque réutilisable
            </h4>
            <input
              type="text"
              value={reusableName}
              onChange={(e) => setReusableName(e.target.value)}
              placeholder="Nom du modèle"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSavingReusableIdx(null)}
                className="px-3 py-1.5 text-xs border border-[#E6E4DE] rounded-lg"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  const blk = blocksDraft[savingReusableIdx];
                  if (!blk || !reusableName.trim()) return;
                  await onSaveReusableBlock({
                    name: reusableName.trim().slice(0, 80),
                    category: blk.type,
                    block: blk,
                  });
                  setSavingReusableIdx(null);
                  onFeedback(`Modèle « ${reusableName.trim()} » ajouté à la bibliothèque.`);
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-[#1B4332] text-white rounded-lg cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Media Picker Modal */}
      <MediaPickerModal
        open={mediaPickerTarget !== null}
        onClose={() => setMediaPickerTarget(null)}
        siteId={siteId}
        ownerUid={boutique.ownerUid}
        activeShopType={activeShopType}
        assets={mediaAssets}
        canEdit={canEdit}
        onSelectUrl={(url) => {
          if (mediaPickerTarget === 'blockImage') {
            updateSelectedBlock({ imageUrl: url });
          } else if (mediaPickerTarget === 'seoOg') {
            setSeoOgImgDraft(url);
          } else if (
            mediaPickerTarget &&
            typeof mediaPickerTarget === 'object' &&
            selectedBlock
          ) {
            updateSelectedBlock({
              items: (selectedBlock.items || []).map((it, idx) =>
                idx === mediaPickerTarget.itemIndex ? { ...it, imageUrl: url } : it,
              ),
            });
          }
        }}
      />

      {/* Interactive Page Generator Modal */}
      <InteractivePageGeneratorModal
        open={generatorOpen}
        onClose={() => setGeneratorOpen(false)}
        siteId={siteId}
        activeShopType={activeShopType}
        boutique={boutique}
        existingPages={sortedPages}
        activePage={activePage || null}
        products={products}
        reviews={reviews}
        mediaAssets={mediaAssets}
        onlineOrderingEnabled={onlineOrderingEnabled}
        stockBadgesEnabled={stockBadgesEnabled}
        onCreateNewPage={handleCreateGeneratedPage}
        onApplyToCurrentPage={handleApplyGeneratedToCurrent}
      />
    </div>
  );
}
