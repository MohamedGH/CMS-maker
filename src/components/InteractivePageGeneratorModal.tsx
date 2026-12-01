import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  LayoutGrid,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  BlockLayout,
  BoutiqueConfig,
  MediaAsset,
  Page,
  PageBlock,
  Product,
  ProductReview,
  ShopType,
} from '../types';
import { SHOP_TYPE_PRESETS, sanitizeText } from '../data/seedData';
import { isSlugUnique, makeUniqueSlug, sanitizeSlug } from '../utils/cms';
import {
  buildInteractiveBlueprintPage,
  PAGE_BLUEPRINTS,
  PageBlueprintId,
  PageDensityStyle,
  PageToneStyle,
} from '../utils/pageTemplates';
import {
  DEFAULT_THEME_TOKENS,
  sanitizeThemeTokens,
  themeToCssVars,
} from '../utils/themes';
import { PageRenderer } from './PageRenderer';

interface InteractivePageGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  siteId: string;
  activeShopType: ShopType;
  boutique: BoutiqueConfig;
  existingPages: Page[];
  activePage: Page | null;
  products: Product[];
  reviews: ProductReview[];
  mediaAssets: MediaAsset[];
  onlineOrderingEnabled: boolean;
  stockBadgesEnabled: boolean;
  onCreateNewPage: (draft: {
    title: string;
    slug: string;
    seoTitle: string;
    seoDescription: string;
    blocks: PageBlock[];
  }) => Promise<void>;
  onApplyToCurrentPage: (draft: {
    title: string;
    seoTitle: string;
    seoDescription: string;
    blocks: PageBlock[];
  }) => void;
}

const PROMPT_SUGGESTIONS = [
  'Page Saint-Valentin avec coffrets cadeaux, histoire et FAQ livraison',
  'Page Traiteur & Événements sur mesure avec formulaire de devis',
  'Notre savoir-faire artisanal, matières premières et avis clients',
  'Guide préparation, conservation et créneaux Click & Collect',
];

const BLOCK_LABELS: Record<string, string> = {
  hero: 'Hero',
  richtext: 'Texte',
  image: 'Image',
  imagegallery: 'Galerie',
  productgrid: 'Catalogue',
  featuredproducts: 'Sélection',
  categorygrid: 'Rayons',
  testimonials: 'Avis',
  faq: 'FAQ',
  openinghours: 'Horaires',
  map: 'Localisation',
  contactform: 'Contact',
  cta: 'Action CTA',
  blogfeed: 'Actualités',
  video: 'Vidéo',
};

export function InteractivePageGeneratorModal({
  open,
  onClose,
  siteId,
  activeShopType,
  boutique,
  existingPages,
  activePage,
  products,
  reviews,
  mediaAssets,
  onlineOrderingEnabled,
  stockBadgesEnabled,
  onCreateNewPage,
  onApplyToCurrentPage,
}: InteractivePageGeneratorModalProps) {
  const [mode, setMode] = useState<'blueprint' | 'ai'>('blueprint');
  const [blueprintId, setBlueprintId] = useState<PageBlueprintId>('campaign_showcase');
  const [tone, setTone] = useState<PageToneStyle>('editorial');
  const [density, setDensity] = useState<PageDensityStyle>('balanced');
  const [blockCount, setBlockCount] = useState<'compact' | 'standard' | 'complete'>('standard');
  const [aiPrompt, setAiPrompt] = useState('');

  const [draftTitle, setDraftTitle] = useState('');
  const [draftSlug, setDraftSlug] = useState('');
  const [draftSeoTitle, setDraftSeoTitle] = useState('');
  const [draftSeoDescription, setDraftSeoDescription] = useState('');
  const [draftBlocks, setDraftBlocks] = useState<PageBlock[]>([]);

  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const applyBlueprintDraft = (
    nextBlueprintId: PageBlueprintId,
    nextTone: PageToneStyle,
    nextDensity: PageDensityStyle,
  ) => {
    const generated = buildInteractiveBlueprintPage({
      blueprintId: nextBlueprintId,
      shopType: activeShopType,
      boutique,
      products,
      mediaAssets,
      tone: nextTone,
      density: nextDensity,
    });
    setDraftTitle(generated.title);
    setDraftSlug(
      makeUniqueSlug(existingPages, generated.slug, undefined, siteId),
    );
    setDraftSeoTitle(generated.seoTitle);
    setDraftSeoDescription(generated.seoDescription);
    setDraftBlocks(generated.blocks);
    setErrorMsg(null);
  };

  useEffect(() => {
    if (!open) return;
    applyBlueprintDraft(blueprintId, tone, density);
  }, [open]);

  const handleSelectBlueprint = (id: PageBlueprintId) => {
    setBlueprintId(id);
    applyBlueprintDraft(id, tone, density);
  };

  const handleToneChange = (nextTone: PageToneStyle) => {
    setTone(nextTone);
    if (mode === 'blueprint') {
      applyBlueprintDraft(blueprintId, nextTone, density);
    }
  };

  const handleDensityChange = (nextDensity: PageDensityStyle) => {
    setDensity(nextDensity);
    if (mode === 'blueprint') {
      applyBlueprintDraft(blueprintId, tone, nextDensity);
    } else {
      setDraftBlocks((prev) =>
        prev.map((blk) => ({
          ...blk,
          settings: {
            ...blk.settings,
            layout: {
              ...blk.settings?.layout,
              colSpan:
                nextDensity === 'stacked'
                  ? 12
                  : blk.settings?.layout?.colSpan ?? 12,
            },
          },
        })),
      );
    }
  };

  const handleGenerateWithAi = async () => {
    const trimmed = aiPrompt.trim();
    if (trimmed.length < 5) {
      setErrorMsg('Décrivez votre besoin en au moins 5 caractères.');
      return;
    }
    setErrorMsg(null);
    setGeneratingAi(true);
    try {
      const preset = SHOP_TYPE_PRESETS[activeShopType];
      const allowedImageUrls = Array.from(
        new Set([
          ...mediaAssets.filter((m) => m.type === 'image').map((m) => m.url),
          ...preset.studioImages.map((s) => s.url),
          preset.heroImageUrl,
        ]),
      ).slice(0, 12);

      const categories = Array.from(
        new Set(products.map((p) => p.category.trim()).filter(Boolean)),
      ).slice(0, 12);
      const productNames = products
        .filter((p) => p.active)
        .slice(0, 15)
        .map((p) => p.name);

      const resp = await fetch('/api/pages/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          tone,
          blockCount,
          shopType: activeShopType,
          boutiqueName: boutique.name,
          tagline: boutique.tagline,
          city: boutique.city,
          categories,
          productNames,
          allowedImageUrls,
        }),
      });

      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        page?: {
          title: string;
          slug: string;
          seoTitle: string;
          seoDescription: string;
          blocks: PageBlock[];
        };
      } | null;

      if (!resp.ok || !data?.ok || !data.page) {
        setErrorMsg(
          data?.error ||
            'Impossible de générer cette proposition. Essayez un modèle interactif.',
        );
        return;
      }

      setDraftTitle(data.page.title);
      setDraftSlug(
        makeUniqueSlug(existingPages, data.page.slug, undefined, siteId),
      );
      setDraftSeoTitle(data.page.seoTitle);
      setDraftSeoDescription(data.page.seoDescription);
      setDraftBlocks(data.page.blocks);
    } catch {
      setErrorMsg('Erreur réseau lors de la génération de la page.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const moveDraftBlock = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draftBlocks.length) return;
    setDraftBlocks((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const updateDraftBlockLayout = (
    idx: number,
    patch: Partial<BlockLayout>,
  ) => {
    setDraftBlocks((prev) =>
      prev.map((b, i) =>
        i === idx
          ? {
              ...b,
              settings: {
                ...b.settings,
                layout: {
                  ...b.settings?.layout,
                  ...patch,
                },
              },
            }
          : b,
      ),
    );
  };

  const removeDraftBlock = (idx: number) => {
    setDraftBlocks((prev) => prev.filter((_, i) => i !== idx));
  };

  const slugConflict = useMemo(
    () => !isSlugUnique(existingPages, draftSlug, undefined, siteId),
    [existingPages, draftSlug, siteId],
  );

  const themeTokens = useMemo(
    () => sanitizeThemeTokens(boutique.themeTokens || DEFAULT_THEME_TOKENS),
    [boutique.themeTokens],
  );

  if (!open) return null;

  const handleConfirmNewPage = async () => {
    if (draftBlocks.length === 0) {
      setErrorMsg('Ajoutez ou conservez au moins un bloc avant de créer la page.');
      return;
    }
    const cleanSlug = makeUniqueSlug(
      existingPages,
      sanitizeSlug(draftSlug || draftTitle, 60),
      undefined,
      siteId,
    );
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onCreateNewPage({
        title: sanitizeText(draftTitle, 100) || 'Nouvelle Page',
        slug: cleanSlug,
        seoTitle: draftSeoTitle.trim().slice(0, 160),
        seoDescription: draftSeoDescription.trim().slice(0, 320),
        blocks: draftBlocks,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Création impossible.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmApplyCurrent = () => {
    if (draftBlocks.length === 0) {
      setErrorMsg('Ajoutez ou conservez au moins un bloc avant d’appliquer.');
      return;
    }
    onApplyToCurrentPage({
      title: sanitizeText(draftTitle, 100) || activePage?.title || 'Page',
      seoTitle: draftSeoTitle.trim().slice(0, 160),
      seoDescription: draftSeoDescription.trim().slice(0, 320),
      blocks: draftBlocks,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden min-w-0">
        {/* Modal Header */}
        <div className="bg-white border-b border-[#E6E4DE] px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0 min-w-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-semibold text-[#18181B] truncate">
              Générateur interactif de page
            </h3>
            <p className="text-xs text-[#71717A] truncate">
              Composez une architecture complète, ajustez les largeurs et prévisualisez le rendu avant création.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-[#E6E4DE] text-[#52525B] hover:text-[#18181B] hover:bg-[#FAF9F6] cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: 2-Column Interactive Studio */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-w-0">
          {/* Left Configuration & Block Composer */}
          <div className="lg:col-span-5 bg-white border-b lg:border-b-0 lg:border-r border-[#E6E4DE] p-4 sm:p-5 space-y-5 lg:overflow-y-auto min-w-0">
            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F0EC] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('blueprint');
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'blueprint'
                    ? 'bg-white text-[#18181B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>Modèles interactifs</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('ai');
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'ai'
                    ? 'bg-white text-[#18181B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5 shrink-0" />
                <span>Génération IA</span>
              </button>
            </div>

            {mode === 'blueprint' ? (
              <div className="space-y-3 min-w-0">
                <p className="text-xs font-semibold text-[#18181B]">
                  1. Choisissez un scénario de page
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                  {PAGE_BLUEPRINTS.map((bp) => {
                    const active = bp.id === blueprintId;
                    return (
                      <button
                        key={bp.id}
                        type="button"
                        onClick={() => handleSelectBlueprint(bp.id)}
                        className={`p-3 rounded-lg border text-left transition-colors cursor-pointer min-w-0 ${
                          active
                            ? 'border-[#1B4332] bg-[#1B4332]/5'
                            : 'border-[#E6E4DE] bg-[#FAF9F6] hover:border-[#1B4332]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#18181B] truncate">
                            {bp.name}
                          </span>
                          {active && (
                            <Check className="w-3.5 h-3.5 text-[#1B4332] shrink-0" />
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-[#71717A] line-clamp-2">
                          {bp.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3 min-w-0">
                <label className="text-xs font-semibold text-[#18181B] block">
                  1. Décrivez la page à générer pour {boutique.name}
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Ex : Page coffrets fêtes de fin d'année avec sélection vedette, notre savoir-faire artisanal et questions fréquentes de livraison..."
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg resize-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {PROMPT_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setAiPrompt(s)}
                      className="px-2.5 py-1 text-[11px] text-[#52525B] bg-[#FAF9F6] border border-[#E6E4DE] rounded-md hover:border-[#1B4332] hover:text-[#18181B] text-left cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'compact', label: '3 blocs' },
                      { id: 'standard', label: '4–5 blocs' },
                      { id: 'complete', label: '6 blocs' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBlockCount(opt.id)}
                      className={`py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                        blockCount === opt.id
                          ? 'bg-[#18181B] text-white border-[#18181B]'
                          : 'bg-white text-[#52525B] border-[#E6E4DE]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={generatingAi}
                  onClick={() => void handleGenerateWithAi()}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 cursor-pointer"
                >
                  {generatingAi ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Composition de la page en cours...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      <span>Générer la proposition</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Tone & Grid Layout Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#E6E4DE] min-w-0">
              <div className="space-y-1.5 min-w-0">
                <span className="text-[11px] font-medium text-[#52525B] block">
                  Ton & Rythme
                </span>
                <select
                  value={tone}
                  onChange={(e) => handleToneChange(e.target.value as PageToneStyle)}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                >
                  <option value="editorial">Éditorial & Authentique</option>
                  <option value="commercial">Commercial & Direct</option>
                  <option value="minimal">Épuré & Spacieux</option>
                  <option value="warm">Chaleureux & Artisanal</option>
                </select>
              </div>
              <div className="space-y-1.5 min-w-0">
                <span className="text-[11px] font-medium text-[#52525B] block">
                  Grille de placement
                </span>
                <select
                  value={density}
                  onChange={(e) =>
                    handleDensityChange(e.target.value as PageDensityStyle)
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                >
                  <option value="balanced">Multi-colonnes (12 cols)</option>
                  <option value="stacked">Sections pleine largeur</option>
                </select>
              </div>
            </div>

            {/* Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#E6E4DE] min-w-0">
              <div className="space-y-1 min-w-0">
                <label className="text-[11px] font-medium text-[#52525B] block">
                  Titre de la page
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <label className="text-[11px] font-medium text-[#52525B] block truncate">
                  Slug URL (/{sanitizeSlug(draftSlug || 'page')})
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={draftSlug}
                  onChange={(e) => setDraftSlug(e.target.value)}
                  className={`w-full min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#FAF9F6] border rounded-lg ${
                    slugConflict ? 'border-[#D97706]' : 'border-[#E6E4DE]'
                  }`}
                />
              </div>
            </div>

            {/* Interactive Block Outline & Resizer */}
            <div className="space-y-2 pt-3 border-t border-[#E6E4DE] min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#18181B]">
                  2. Architecture des blocs ({draftBlocks.length})
                </span>
                {mode === 'blueprint' && (
                  <button
                    type="button"
                    onClick={() => applyBlueprintDraft(blueprintId, tone, density)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#52525B] hover:text-[#18181B] cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Réinitialiser
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                {draftBlocks.map((blk, idx) => {
                  const colSpan = blk.settings?.layout?.colSpan ?? 12;
                  return (
                    <div
                      key={blk.id}
                      className="p-2.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-2 text-xs min-w-0"
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span className="font-mono text-[10px] font-semibold text-[#1B4332] shrink-0">
                            {BLOCK_LABELS[blk.type] || blk.type}
                          </span>
                          <span className="text-[#71717A]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[#18181B] truncate">
                            {blk.title || 'Section'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveDraftBlock(idx, -1)}
                            className="p-1 rounded hover:bg-white disabled:opacity-30 cursor-pointer"
                            title="Monter"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draftBlocks.length - 1}
                            onClick={() => moveDraftBlock(idx, 1)}
                            className="p-1 rounded hover:bg-white disabled:opacity-30 cursor-pointer"
                            title="Descendre"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeDraftBlock(idx)}
                            className="p-1 rounded text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                            title="Retirer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-0.5 bg-white border border-[#E6E4DE] rounded-md p-0.5">
                          {([4, 6, 8, 12] as const).map((span) => (
                            <button
                              key={span}
                              type="button"
                              onClick={() =>
                                updateDraftBlockLayout(idx, { colSpan: span })
                              }
                              className={`px-1.5 py-0.5 text-[10px] font-mono rounded cursor-pointer ${
                                colSpan === span
                                  ? 'bg-[#1B4332] text-white'
                                  : 'text-[#52525B] hover:text-[#18181B]'
                              }`}
                              title={`${span}/12 colonnes`}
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

                        <select
                          value={blk.settings?.layout?.tone ?? 'default'}
                          onChange={(e) =>
                            updateDraftBlockLayout(idx, {
                              tone: e.target.value as BlockLayout['tone'],
                            })
                          }
                          className="px-2 py-0.5 text-[11px] bg-white border border-[#E6E4DE] rounded-md"
                        >
                          <option value="default">Fond carte</option>
                          <option value="surface">Fond doux</option>
                          <option value="accent">Fond accent</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg text-xs text-[#DC2626] break-words">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Right Live Visual Preview */}
          <div className="lg:col-span-7 bg-[#EAE8E1] p-3 sm:p-5 flex flex-col min-w-0 lg:overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 min-w-0">
              <span className="text-xs font-medium text-[#52525B] truncate">
                Aperçu interactif · {draftTitle || 'Nouvelle page'}
              </span>
              <div className="flex items-center gap-1 p-1 bg-white border border-[#E6E4DE] rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md cursor-pointer ${
                    previewDevice === 'desktop'
                      ? 'bg-[#18181B] text-white font-medium'
                      : 'text-[#52525B]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Bureau</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md cursor-pointer ${
                    previewDevice === 'mobile'
                      ? 'bg-[#18181B] text-white font-medium'
                      : 'text-[#52525B]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
              </div>
            </div>

            <div className="flex-1 flex justify-center min-w-0">
              <div
                style={{
                  ...themeToCssVars(themeTokens),
                  backgroundColor: themeTokens.canvasBg,
                  color: themeTokens.textPrimary,
                  fontFamily: themeTokens.bodyFont,
                }}
                className={`border border-[#E6E4DE] rounded-xl overflow-x-hidden transition-all min-w-0 py-4 ${
                  previewDevice === 'mobile' ? 'w-full max-w-[375px]' : 'w-full'
                }`}
              >
                {draftBlocks.length === 0 ? (
                  <div className="p-12 text-center text-xs text-[#71717A]">
                    Sélectionnez un modèle ou générez une proposition pour afficher l’aperçu.
                  </div>
                ) : (
                  <div className="pointer-events-none min-w-0">
                    <PageRenderer
                      blocks={draftBlocks}
                      boutique={boutique}
                      products={products}
                      reviews={reviews}
                      pageSlug={draftSlug}
                      onlineOrderingEnabled={onlineOrderingEnabled}
                      stockBadgesEnabled={stockBadgesEnabled}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="bg-white border-t border-[#E6E4DE] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0 min-w-0">
          <span className="text-xs text-[#71717A]">
            La page est créée en brouillon par sécurité : vous pourrez la retoucher dans l’éditeur visuel avant publication.
          </span>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] cursor-pointer"
            >
              Annuler
            </button>
            {activePage && (
              <button
                type="button"
                disabled={submitting || draftBlocks.length === 0}
                onClick={handleConfirmApplyCurrent}
                className="px-3.5 py-2 text-xs font-semibold border border-[#1B4332] text-[#1B4332] rounded-lg hover:bg-[#1B4332]/5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Appliquer à « {activePage.title} »
              </button>
            )}
            <button
              type="button"
              disabled={submitting || draftBlocks.length === 0}
              onClick={() => void handleConfirmNewPage()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {submitting ? 'Création...' : 'Créer la page (Brouillon)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
