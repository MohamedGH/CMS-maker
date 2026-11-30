import React, { useEffect, useState } from 'react';
import { Check, Download, Palette, Plus, Trash2, Upload } from 'lucide-react';
import type { BoutiqueConfig, ThemePreset, ThemeTokens } from '../types';
import {
  BODY_FONT_OPTIONS,
  BUILT_IN_THEMES,
  DEFAULT_THEME_TOKENS,
  DISPLAY_FONT_OPTIONS,
  parseImportedThemeJson,
  sanitizeHexColor,
  sanitizeThemeTokens,
  themeToCssVars,
} from '../utils/themes';

interface ThemeCustomizerProps {
  boutique: BoutiqueConfig;
  customThemes: ThemePreset[];
  canEdit: boolean;
  onApplyTheme: (themeId: string, tokens: ThemeTokens) => Promise<void>;
  onSaveCustomTheme: (payload: {
    name: string;
    description: string;
    tokens: ThemeTokens;
  }) => Promise<void>;
  onDeleteCustomTheme: (themeId: string) => Promise<void>;
  onFeedback?: (msg: string) => void;
}

export function ThemeCustomizer({
  boutique,
  customThemes,
  canEdit,
  onApplyTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  onFeedback,
}: ThemeCustomizerProps) {
  const [selectedThemeId, setSelectedThemeId] = useState(
    boutique.themeId || BUILT_IN_THEMES[0].id,
  );
  const [draftTokens, setDraftTokens] = useState<ThemeTokens>(() =>
    sanitizeThemeTokens(boutique.themeTokens || DEFAULT_THEME_TOKENS),
  );
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSelectedThemeId(boutique.themeId || BUILT_IN_THEMES[0].id);
    setDraftTokens(
      sanitizeThemeTokens(boutique.themeTokens || DEFAULT_THEME_TOKENS),
    );
  }, [boutique.id, boutique.themeId, boutique.themeTokens]);

  const allThemes = [...BUILT_IN_THEMES, ...customThemes];

  const handleApplyCurrent = async () => {
    setBusy(true);
    try {
      await onApplyTheme(selectedThemeId, sanitizeThemeTokens(draftTokens));
      onFeedback?.('Thème appliqué sur la vitrine publique.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAsPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    setBusy(true);
    try {
      await onSaveCustomTheme({
        name: customName.trim().slice(0, 80),
        description:
          customDesc.trim().slice(0, 240) || 'Thème personnalisé sans code',
        tokens: sanitizeThemeTokens(draftTokens),
      });
      setCustomName('');
      setCustomDesc('');
      onFeedback?.('Nouveau thème enregistré dans votre bibliothèque.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      name: customName.trim() || `Thème ${boutique.name}`,
      description: customDesc.trim() || 'Export configuration CMS',
      tokens: sanitizeThemeTokens(draftTokens),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `theme-${boutique.id || 'main'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async () => {
    setImportError(null);
    try {
      const parsed = parseImportedThemeJson(importText);
      setDraftTokens(parsed.tokens);
      setCustomName(parsed.name);
      setCustomDesc(parsed.description);
      setImportText('');
      onFeedback?.('Thème importé dans l’éditeur. Cliquez sur « Publier » ou enregistrez-le.');
    } catch {
      setImportError('JSON de thème invalide. Vérifiez le format exporté.');
    }
  };

  const colorFields: { key: keyof ThemeTokens; label: string }[] = [
    { key: 'canvasBg', label: 'Fond général' },
    { key: 'surfaceBg', label: 'Surface cartes' },
    { key: 'textPrimary', label: 'Texte principal' },
    { key: 'textMuted', label: 'Texte secondaire' },
    { key: 'accent', label: 'Couleur d’accent' },
    { key: 'accentText', label: 'Texte sur accent' },
    { key: 'border', label: 'Bordures' },
  ];

  return (
    <div className="space-y-6 min-w-0">
      {/* Presets Gallery */}
      <div className="bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#18181B] flex items-center gap-2 break-words">
              <Palette className="w-4 h-4 text-[#1B4332] shrink-0" />
              <span>Thèmes & Identité Visuelle sans code</span>
            </h2>
            <p className="text-xs text-[#71717A] break-words">
              Sélectionnez un modèle ou personnalisez couleurs, typographies et mise en page en temps réel.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleApplyCurrent()}
              className="px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 cursor-pointer w-full sm:w-auto shrink-0"
            >
              {busy ? 'Application...' : 'Publier le thème sur la vitrine'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {allThemes.map((preset) => {
            const isSelected = selectedThemeId === preset.id;
            return (
              <div
                key={preset.id}
                className={`border rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors min-w-0 ${
                  isSelected
                    ? 'border-[#1B4332] bg-[#FAF9F6]'
                    : 'border-[#E6E4DE] bg-white'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {[
                        preset.tokens.canvasBg,
                        preset.tokens.surfaceBg,
                        preset.tokens.accent,
                        preset.tokens.textPrimary,
                      ].map((hex, idx) => (
                        <span
                          key={idx}
                          className="w-4 h-4 rounded-full border border-black/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] font-mono text-[#71717A]">
                      {preset.isBuiltIn ? 'Intégré' : 'Personnalisé'}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#18181B]">
                    {preset.name}
                  </h3>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    {preset.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#E6E4DE]">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedThemeId(preset.id);
                      setDraftTokens(sanitizeThemeTokens(preset.tokens));
                    }}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1 ${
                      isSelected
                        ? 'bg-[#1B4332] text-white'
                        : 'bg-[#FAF9F6] border border-[#E6E4DE] text-[#18181B] hover:bg-[#F1F0EC]'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                    {isSelected ? 'Chargé' : 'Charger ce thème'}
                  </button>
                  {!preset.isBuiltIn && canEdit && (
                    <button
                      type="button"
                      onClick={() => void onDeleteCustomTheme(preset.id)}
                      aria-label={`Supprimer ${preset.name}`}
                      className="p-1.5 text-[#71717A] hover:text-[#DC2626] rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Token Customizer + Live Preview Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 min-w-0 bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-6">
          <h3 className="text-sm font-semibold text-[#18181B]">
            Personnalisation détaillée
          </h3>

          {/* Colors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {colorFields.map((field) => {
              const val = String(draftTokens[field.key]);
              return (
                <div key={field.key} className="space-y-1 min-w-0">
                  <label className="text-xs font-medium text-[#52525B]">
                    {field.label}
                  </label>
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={sanitizeHexColor(val, '#18181B')}
                      onChange={(e) =>
                        setDraftTokens((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="w-10 h-9 rounded border border-[#E6E4DE] cursor-pointer bg-white shrink-0"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={val}
                      onChange={(e) =>
                        setDraftTokens((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Fonts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E6E4DE]">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#52525B]">
                Typographie des titres
              </label>
              <select
                disabled={!canEdit}
                value={draftTokens.displayFont}
                onChange={(e) =>
                  setDraftTokens((prev) => ({ ...prev, displayFont: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              >
                {DISPLAY_FONT_OPTIONS.map((fontName) => (
                  <option key={fontName} value={fontName}>
                    {fontName}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#52525B]">
                Typographie du corps
              </label>
              <select
                disabled={!canEdit}
                value={draftTokens.bodyFont}
                onChange={(e) =>
                  setDraftTokens((prev) => ({ ...prev, bodyFont: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              >
                {BODY_FONT_OPTIONS.map((fontName) => (
                  <option key={fontName} value={fontName}>
                    {fontName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Layout tokens */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-[#E6E4DE]">
            <div className="space-y-1 min-w-0">
              <label className="text-[11px] font-medium text-[#52525B]">
                Largeur max
              </label>
              <select
                disabled={!canEdit}
                value={draftTokens.containerWidth}
                onChange={(e) =>
                  setDraftTokens((prev) => ({
                    ...prev,
                    containerWidth: e.target.value as ThemeTokens['containerWidth'],
                  }))
                }
                className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              >
                <option value="narrow">Étroite (1080px)</option>
                <option value="standard">Standard (1280px)</option>
                <option value="wide">Large (1440px)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#52525B]">
                Espacement
              </label>
              <select
                disabled={!canEdit}
                value={draftTokens.sectionSpacing}
                onChange={(e) =>
                  setDraftTokens((prev) => ({
                    ...prev,
                    sectionSpacing: e.target.value as ThemeTokens['sectionSpacing'],
                  }))
                }
                className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              >
                <option value="compact">Compact</option>
                <option value="comfortable">Confortable</option>
                <option value="airy">Aéré</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#52525B]">
                Angles cartes
              </label>
              <select
                disabled={!canEdit}
                value={draftTokens.cardRadius}
                onChange={(e) =>
                  setDraftTokens((prev) => ({
                    ...prev,
                    cardRadius: e.target.value as ThemeTokens['cardRadius'],
                  }))
                }
                className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              >
                <option value="sharp">Vif (4px)</option>
                <option value="rounded">Équilibré (12px)</option>
                <option value="soft">Doux (20px)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#52525B]">
                En-tête
              </label>
              <select
                disabled={!canEdit}
                value={draftTokens.headerStyle}
                onChange={(e) =>
                  setDraftTokens((prev) => ({
                    ...prev,
                    headerStyle: e.target.value as ThemeTokens['headerStyle'],
                  }))
                }
                className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              >
                <option value="classic">Classique 3 zones</option>
                <option value="centered">Centré éditorial</option>
                <option value="minimal">Minimal</option>
              </select>
            </div>
          </div>
        </div>

        {/* Live Preview + Save / Import / Export */}
        <div className="lg:col-span-5 min-w-0 space-y-6">
          <div
            className="border rounded-xl p-4 sm:p-6 space-y-4 min-w-0"
            style={{
              ...themeToCssVars(draftTokens),
              backgroundColor: draftTokens.canvasBg,
              color: draftTokens.textPrimary,
              borderColor: draftTokens.border,
              fontFamily: draftTokens.bodyFont,
            }}
          >
            <p className="text-[11px] uppercase tracking-wider break-words" style={{ color: draftTokens.textMuted }}>
              Aperçu visuel en direct · {boutique.name}
            </p>
            <div
              className="p-4 sm:p-5 border space-y-3 min-w-0"
              style={{
                backgroundColor: draftTokens.surfaceBg,
                borderColor: draftTokens.border,
                borderRadius:
                  draftTokens.cardRadius === 'sharp'
                    ? '4px'
                    : draftTokens.cardRadius === 'soft'
                      ? '20px'
                      : '12px',
              }}
            >
              <h4
                className="text-xl sm:text-2xl font-semibold break-words"
                style={{ fontFamily: draftTokens.displayFont }}
              >
                Titre éditorial de votre boutique
              </h4>
              <p className="text-xs leading-relaxed break-words" style={{ color: draftTokens.textMuted }}>
                {boutique.tagline}
              </p>
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold rounded-lg max-w-full"
                style={{
                  backgroundColor: draftTokens.accent,
                  color: draftTokens.accentText,
                }}
              >
                Bouton d’action principal
              </button>
            </div>
          </div>

          {canEdit && (
            <div className="bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-5 space-y-4 min-w-0">
              <form onSubmit={(e) => void handleSaveAsPreset(e)} className="space-y-3">
                <p className="text-xs font-semibold text-[#18181B]">
                  Enregistrer comme nouveau thème réutilisable
                </p>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Nom du thème (ex. Maison Automne)"
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
                <input
                  type="text"
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  placeholder="Courte description"
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold bg-[#18181B] text-white rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Enregistrer le thème
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    JSON
                  </button>
                </div>
              </form>

              <div className="pt-3 border-t border-[#E6E4DE] space-y-2">
                <label className="text-xs font-medium text-[#52525B] block">
                  Installer / Importer un thème JSON
                </label>
                <textarea
                  rows={2}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='Collez le JSON du thème ici...'
                  className="w-full px-3 py-2 text-[11px] font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg resize-none"
                />
                {importError && (
                  <p className="text-xs text-[#DC2626]">{importError}</p>
                )}
                <button
                  type="button"
                  disabled={!importText.trim()}
                  onClick={() => void handleImportJson()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E6E4DE] rounded-lg hover:bg-[#FAF9F6] disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importer dans l’éditeur
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
