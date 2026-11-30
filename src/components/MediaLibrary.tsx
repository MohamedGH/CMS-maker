import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Link as LinkIcon,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { MediaAsset, MediaType, ShopType } from '../types';
import { SHOP_TYPE_PRESETS } from '../data/seedData';
import { isSafeUrl } from '../utils/cms';
import {
  deleteMediaAssetRecord,
  registerExternalMediaAsset,
  updateMediaAssetMeta,
  uploadMediaToCloud,
} from '../lib/mediaStorage';
import { ProductImage } from './ProductImage';

interface MediaLibraryProps {
  siteId: string;
  ownerUid: string;
  activeShopType: ShopType;
  assets: MediaAsset[];
  canEdit: boolean;
  onSelectAsset?: (asset: MediaAsset) => void;
  onFeedback?: (msg: string) => void;
}

const DEFAULT_FOLDERS = ['produits', 'bannieres', 'galerie', 'documents'];

export function MediaLibrary({
  siteId,
  ownerUid,
  activeShopType,
  assets,
  canEdit,
  onSelectAsset,
  onFeedback,
}: MediaLibraryProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | MediaType>('all');
  const [uploadFolder, setUploadFolder] = useState('produits');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // External URL quick add
  const [showUrlModal, setShowUrlModal] = useState(false);
  const [extUrl, setExtUrl] = useState('');
  const [extTitle, setExtTitle] = useState('');
  const [extAlt, setExtAlt] = useState('');
  const [extFolder, setExtFolder] = useState('galerie');
  const [extTags, setExtTags] = useState('');

  // Preview & metadata edit modal
  const [inspectAsset, setInspectAsset] = useState<MediaAsset | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAlt, setEditAlt] = useState('');
  const [editFolder, setEditFolder] = useState('produits');
  const [editTags, setEditTags] = useState('');

  const folders = useMemo(() => {
    const set = new Set<string>(DEFAULT_FOLDERS);
    for (const a of assets) {
      if (a.folder) set.add(a.folder);
    }
    return Array.from(set);
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (folderFilter !== 'all' && a.folder !== folderFilter) return false;
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.altText || '').toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [assets, folderFilter, typeFilter, search]);

  const studioSuggestions = SHOP_TYPE_PRESETS[activeShopType].studioImages;

  const handleFilesUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !canEdit) return;
    setErrorMsg(null);
    setBusy(true);
    let uploadedCount = 0;
    try {
      for (const file of Array.from(files)) {
        await uploadMediaToCloud({
          siteId,
          ownerUid,
          file,
          folder: uploadFolder,
        });
        uploadedCount += 1;
      }
      onFeedback?.(
        `${uploadedCount} fichier(s) optimisé(s) et importé(s) dans le stockage cloud.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible d’importer le fichier dans le stockage cloud.',
      );
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRegisterUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!isSafeUrl(extUrl)) {
      setErrorMsg('URL invalide (utilisez https:// ou /...).');
      return;
    }
    setBusy(true);
    try {
      await registerExternalMediaAsset({
        siteId,
        ownerUid,
        url: extUrl.trim(),
        title: extTitle.trim() || 'Média externe',
        altText: extAlt.trim(),
        folder: extFolder,
        tags: extTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setShowUrlModal(false);
      setExtUrl('');
      setExtTitle('');
      setExtAlt('');
      setExtTags('');
      onFeedback?.('Média ajouté à la bibliothèque.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur d’enregistrement.');
    } finally {
      setBusy(false);
    }
  };

  const openInspector = (asset: MediaAsset) => {
    setInspectAsset(asset);
    setEditTitle(asset.title);
    setEditAlt(asset.altText || '');
    setEditFolder(asset.folder || 'produits');
    setEditTags((asset.tags || []).join(', '));
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectAsset) return;
    setBusy(true);
    try {
      await updateMediaAssetMeta(inspectAsset.id, {
        title: editTitle.trim() || inspectAsset.title,
        altText: editAlt.trim(),
        folder: editFolder.trim() || 'produits',
        tags: editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setInspectAsset(null);
      onFeedback?.('Métadonnées du média mises à jour.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de mise à jour.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (asset: MediaAsset) => {
    setBusy(true);
    try {
      await deleteMediaAssetRecord(asset);
      if (inspectAsset?.id === asset.id) setInspectAsset(null);
      onFeedback?.(`Média « ${asset.title} » supprimé.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setBusy(false);
    }
  };

  const formatBytes = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-5 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#18181B]">
              Médiathèque Cloud ({assets.length})
            </h2>
            <p className="text-xs text-[#71717A] break-words">
              Images optimisées automatiquement en WebP avant stockage cloud persistant, vidéos et documents PDF.
            </p>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <select
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
                aria-label="Dossier de destination"
                className="px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg max-w-full"
              >
                {folders.map((f) => (
                  <option key={f} value={f}>
                    Dossier : {f}
                  </option>
                ))}
              </select>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,video/*,.pdf,.doc,.docx"
                className="hidden"
                onChange={(e) => void handleFilesUpload(e.target.files)}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {busy ? 'Import en cours...' : 'Importer des fichiers'}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => setShowUrlModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] cursor-pointer"
              >
                <LinkIcon className="w-3.5 h-3.5" />
                Ajouter par URL
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="p-3 bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg text-xs text-[#DC2626] flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-[#E6E4DE] min-w-0">
          <div className="relative flex-1 min-w-0 w-full md:max-w-sm">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par titre, alt ou tag..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <div className="flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg overflow-x-auto max-w-full min-w-0">
              {(
                [
                  { id: 'all', label: 'Tous types' },
                  { id: 'image', label: 'Images' },
                  { id: 'video', label: 'Vidéos' },
                  { id: 'document', label: 'Docs' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTypeFilter(t.id)}
                  className={`px-2.5 py-1 text-xs rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                    typeFilter === t.id
                      ? 'bg-white text-[#18181B] font-medium shadow-sm'
                      : 'text-[#52525B]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <select
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
            >
              <option value="all">Tous les dossiers</option>
              {folders.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Studio quick presets when picking or empty */}
        {studioSuggestions.length > 0 && (
          <div className="p-3 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-2">
            <p className="text-[11px] font-medium text-[#71717A]">
              Visuels atelier haute définition ({SHOP_TYPE_PRESETS[activeShopType].shortLabel})
            </p>
            <div className="flex flex-wrap gap-2">
              {studioSuggestions.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => {
                    if (onSelectAsset) {
                      onSelectAsset({
                        id: `studio_${img.label}`,
                        siteId,
                        ownerUid,
                        title: img.label,
                        altText: img.label,
                        type: 'image',
                        mimeType: 'image/jpeg',
                        url: img.url,
                        folder: 'studio',
                        tags: [img.category],
                      });
                    } else if (canEdit) {
                      void registerExternalMediaAsset({
                        siteId,
                        ownerUid,
                        url: img.url,
                        title: img.label,
                        altText: img.label,
                        folder: 'produits',
                        tags: [img.category],
                      }).then(() =>
                        onFeedback?.(`Visuel « ${img.label} » ajouté à la médiathèque.`),
                      );
                    }
                  }}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs bg-white border border-[#E6E4DE] rounded-lg hover:border-[#1B4332] cursor-pointer"
                >
                  <Plus className="w-3 h-3 text-[#1B4332]" />
                  <span>{img.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Asset Grid */}
        {filteredAssets.length === 0 ? (
          <div className="py-12 text-center bg-[#FAF9F6] border border-dashed border-[#E6E4DE] rounded-xl space-y-2">
            <FolderOpen className="w-8 h-8 text-[#71717A] mx-auto stroke-[1.5]" />
            <p className="text-sm font-medium text-[#18181B]">
              Aucun média dans cette sélection
            </p>
            <p className="text-xs text-[#71717A]">
              Importez vos photos, vidéos ou fiches PDF ou ajoutez un média par URL.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredAssets.map((asset) => (
              <div
                key={asset.id}
                className="bg-white border border-[#E6E4DE] rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() =>
                    onSelectAsset ? onSelectAsset(asset) : openInspector(asset)
                  }
                  className="aspect-[4/3] w-full bg-[#F1F0EC] overflow-hidden relative cursor-pointer group"
                >
                  {asset.type === 'image' ? (
                    <ProductImage
                      src={asset.url}
                      alt={asset.altText || asset.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                    />
                  ) : asset.type === 'video' ? (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#52525B]">
                      <Film className="w-7 h-7" />
                      <span className="text-[11px] font-mono">VIDÉO</span>
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#52525B]">
                      <FileText className="w-7 h-7" />
                      <span className="text-[11px] font-mono">DOCUMENT</span>
                    </div>
                  )}
                </button>

                <div className="p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#18181B] truncate">
                        {asset.title}
                      </p>
                      <p className="text-[11px] text-[#71717A] font-mono truncate">
                        {asset.folder}
                        {asset.width && asset.height
                          ? ` · ${asset.width}×${asset.height}`
                          : ''}
                        {asset.sizeBytes ? ` · ${formatBytes(asset.sizeBytes)}` : ''}
                      </p>
                    </div>
                    {asset.type === 'image' && (
                      <ImageIcon className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#E6E4DE] flex items-center justify-between gap-2">
                    {onSelectAsset ? (
                      <button
                        type="button"
                        onClick={() => onSelectAsset(asset)}
                        className="flex-1 py-1.5 text-xs font-semibold bg-[#1B4332] text-white rounded-md hover:bg-[#143326] cursor-pointer"
                      >
                        Sélectionner
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openInspector(asset)}
                        className="flex-1 py-1.5 text-xs font-medium border border-[#E6E4DE] rounded-md hover:bg-[#FAF9F6] cursor-pointer"
                      >
                        Détails / SEO
                      </button>
                    )}

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(asset)}
                        aria-label={`Supprimer ${asset.title}`}
                        className="p-1.5 text-[#71717A] hover:text-[#DC2626] rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add external URL Modal */}
      {showUrlModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-[#E6E4DE] rounded-xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#18181B] min-w-0 truncate">
                Ajouter un média par URL
              </h3>
              <button type="button" onClick={() => setShowUrlModal(false)} className="shrink-0">
                <X className="w-4 h-4 text-[#71717A]" />
              </button>
            </div>
            <form onSubmit={(e) => void handleRegisterUrl(e)} className="space-y-3">
              <input
                type="text"
                required
                value={extUrl}
                onChange={(e) => setExtUrl(e.target.value)}
                placeholder="https://... ou /src/assets/images/..."
                className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              />
              <input
                type="text"
                required
                value={extTitle}
                onChange={(e) => setExtTitle(e.target.value)}
                placeholder="Titre du média"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              />
              <input
                type="text"
                value={extAlt}
                onChange={(e) => setExtAlt(e.target.value)}
                placeholder="Texte alternatif (accessibilité & SEO)"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={extFolder}
                  onChange={(e) => setExtFolder(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                >
                  {folders.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={extTags}
                  onChange={(e) => setExtTags(e.target.value)}
                  placeholder="Tags (séparés par virgules)"
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUrlModal(false)}
                  className="px-3 py-1.5 text-xs border border-[#E6E4DE] rounded-lg"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#1B4332] text-white rounded-lg cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect & Edit Metadata Modal */}
      {inspectAsset && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-[#E6E4DE] rounded-xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#18181B] min-w-0 truncate">
                Prévisualisation & Métadonnées
              </h3>
              <button type="button" onClick={() => setInspectAsset(null)} className="shrink-0">
                <X className="w-4 h-4 text-[#71717A]" />
              </button>
            </div>
            {inspectAsset.type === 'image' && (
              <div className="aspect-[16/9] bg-[#F1F0EC] rounded-lg overflow-hidden border border-[#E6E4DE]">
                <ProductImage
                  src={inspectAsset.url}
                  alt={inspectAsset.altText || inspectAsset.title}
                />
              </div>
            )}
            <p className="text-[11px] font-mono text-[#71717A] break-all bg-[#FAF9F6] p-2 rounded border border-[#E6E4DE]">
              {inspectAsset.url}
            </p>
            <form onSubmit={(e) => void handleSaveMeta(e)} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">Titre</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">
                  Texte alternatif (SEO / Lecteurs d’écran)
                </label>
                <input
                  type="text"
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={editFolder}
                  onChange={(e) => setEditFolder(e.target.value)}
                  placeholder="Dossier"
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="Tags"
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInspectAsset(null)}
                  className="px-3 py-1.5 text-xs border border-[#E6E4DE] rounded-lg"
                >
                  Fermer
                </button>
                {canEdit && (
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-1.5 text-xs font-semibold bg-[#1B4332] text-white rounded-lg cursor-pointer"
                  >
                    Enregistrer
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function MediaPickerModal({
  open,
  onClose,
  onSelectUrl,
  ...rest
}: Omit<MediaLibraryProps, 'onSelectAsset'> & {
  open: boolean;
  onClose: () => void;
  onSelectUrl: (url: string) => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl max-w-5xl w-full max-h-[92vh] overflow-y-auto p-3 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-semibold text-[#18181B] min-w-0 truncate">
            Choisir un média depuis la médiathèque
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#52525B] hover:text-[#18181B] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <MediaLibrary
          {...rest}
          onSelectAsset={(asset) => {
            onSelectUrl(asset.url);
            onClose();
          }}
        />
      </div>
    </div>
  );
}
