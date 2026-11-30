import type { CSSProperties } from 'react';
import type { ThemePreset, ThemeTokens } from '../types';

export const DISPLAY_FONT_OPTIONS = [
  'Cormorant Garamond',
  'Playfair Display',
  'Fraunces',
  'Plus Jakarta Sans',
  'Outfit',
  'Manrope',
] as const;

export const BODY_FONT_OPTIONS = [
  'Plus Jakarta Sans',
  'DM Sans',
  'Manrope',
  'Public Sans',
  'Lora',
] as const;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && HEX_COLOR_RE.test(val.trim())) {
    return val.trim().toUpperCase();
  }
  return fallback;
}

export const BUILT_IN_THEMES: ThemePreset[] = [
  {
    id: 'theme_atelier_botanique',
    name: 'Atelier Botanique',
    description: 'Papier chaud, vert forêt profond et sérif éditoriale classique.',
    isBuiltIn: true,
    tokens: {
      canvasBg: '#FAF9F6',
      surfaceBg: '#FFFFFF',
      textPrimary: '#18181B',
      textMuted: '#52525B',
      accent: '#1B4332',
      accentText: '#FFFFFF',
      border: '#E6E4DE',
      displayFont: 'Cormorant Garamond',
      bodyFont: 'Plus Jakarta Sans',
      containerWidth: 'standard',
      sectionSpacing: 'comfortable',
      cardRadius: 'rounded',
      headerStyle: 'classic',
    },
  },
  {
    id: 'theme_galerie_lumiere',
    name: 'Galerie Lumière',
    description: 'Minimalisme architectural blanc pur, contraste noir encre et angles nets.',
    isBuiltIn: true,
    tokens: {
      canvasBg: '#FFFFFF',
      surfaceBg: '#F8FAFC',
      textPrimary: '#0F172A',
      textMuted: '#475569',
      accent: '#0F172A',
      accentText: '#FFFFFF',
      border: '#E2E8F0',
      displayFont: 'Outfit',
      bodyFont: 'DM Sans',
      containerWidth: 'wide',
      sectionSpacing: 'airy',
      cardRadius: 'sharp',
      headerStyle: 'minimal',
    },
  },
  {
    id: 'theme_boulangerie_doree',
    name: 'Maison Artisane',
    description: 'Palette lin naturel, brun cacao torréfié et typographie chaleureuse.',
    isBuiltIn: true,
    tokens: {
      canvasBg: '#FBF8F3',
      surfaceBg: '#FFFFFF',
      textPrimary: '#29201B',
      textMuted: '#6B5B52',
      accent: '#7C2D12',
      accentText: '#FFFFFF',
      border: '#E8DFD5',
      displayFont: 'Fraunces',
      bodyFont: 'Manrope',
      containerWidth: 'standard',
      sectionSpacing: 'comfortable',
      cardRadius: 'soft',
      headerStyle: 'centered',
    },
  },
  {
    id: 'theme_nocturne_precision',
    name: 'Échoppe Nocturne',
    description: 'Ardoise profonde, accents ambre doré et contraste haute lisibilité.',
    isBuiltIn: true,
    tokens: {
      canvasBg: '#111827',
      surfaceBg: '#1F2937',
      textPrimary: '#F9FAFB',
      textMuted: '#9CA3AF',
      accent: '#D97706',
      accentText: '#111827',
      border: '#374151',
      displayFont: 'Playfair Display',
      bodyFont: 'Plus Jakarta Sans',
      containerWidth: 'standard',
      sectionSpacing: 'comfortable',
      cardRadius: 'rounded',
      headerStyle: 'classic',
    },
  },
];

export const DEFAULT_THEME_TOKENS: ThemeTokens = BUILT_IN_THEMES[0].tokens;

export function sanitizeThemeTokens(
  raw?: Partial<ThemeTokens> | null,
  fallback: ThemeTokens = DEFAULT_THEME_TOKENS,
): ThemeTokens {
  if (!raw || typeof raw !== 'object') return fallback;
  const displayFont = DISPLAY_FONT_OPTIONS.includes(
    raw.displayFont as (typeof DISPLAY_FONT_OPTIONS)[number],
  )
    ? (raw.displayFont as string)
    : fallback.displayFont;
  const bodyFont = BODY_FONT_OPTIONS.includes(
    raw.bodyFont as (typeof BODY_FONT_OPTIONS)[number],
  )
    ? (raw.bodyFont as string)
    : fallback.bodyFont;

  return {
    canvasBg: sanitizeHexColor(raw.canvasBg, fallback.canvasBg),
    surfaceBg: sanitizeHexColor(raw.surfaceBg, fallback.surfaceBg),
    textPrimary: sanitizeHexColor(raw.textPrimary, fallback.textPrimary),
    textMuted: sanitizeHexColor(raw.textMuted, fallback.textMuted),
    accent: sanitizeHexColor(raw.accent, fallback.accent),
    accentText: sanitizeHexColor(raw.accentText, fallback.accentText),
    border: sanitizeHexColor(raw.border, fallback.border),
    displayFont,
    bodyFont,
    containerWidth:
      raw.containerWidth === 'narrow' || raw.containerWidth === 'wide'
        ? raw.containerWidth
        : 'standard',
    sectionSpacing:
      raw.sectionSpacing === 'compact' || raw.sectionSpacing === 'airy'
        ? raw.sectionSpacing
        : 'comfortable',
    cardRadius:
      raw.cardRadius === 'sharp' || raw.cardRadius === 'soft'
        ? raw.cardRadius
        : 'rounded',
    headerStyle:
      raw.headerStyle === 'centered' || raw.headerStyle === 'minimal'
        ? raw.headerStyle
        : 'classic',
  };
}

export function themeToCssVars(tokens: ThemeTokens): CSSProperties {
  const maxWidth =
    tokens.containerWidth === 'narrow'
      ? '1024px'
      : tokens.containerWidth === 'wide'
        ? '1440px'
        : '1280px';
  const radius =
    tokens.cardRadius === 'sharp'
      ? '0.25rem'
      : tokens.cardRadius === 'soft'
        ? '1.25rem'
        : '0.75rem';
  const py =
    tokens.sectionSpacing === 'compact'
      ? '1.75rem'
      : tokens.sectionSpacing === 'airy'
        ? '3.75rem'
        : '2.5rem';

  return {
    '--cms-bg': tokens.canvasBg,
    '--cms-surface': tokens.surfaceBg,
    '--cms-text': tokens.textPrimary,
    '--cms-muted': tokens.textMuted,
    '--cms-accent': tokens.accent,
    '--cms-accent-fg': tokens.accentText,
    '--cms-border': tokens.border,
    '--cms-container': maxWidth,
    '--cms-radius': radius,
    '--cms-section-py': py,
    '--cms-font-display': `"${tokens.displayFont}", Georgia, serif`,
    '--cms-font-body': `"${tokens.bodyFont}", system-ui, sans-serif`,
  } as CSSProperties;
}

export function parseImportedThemeJson(rawJson: string): {
  name: string;
  description: string;
  tokens: ThemeTokens;
} {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format JSON de thème invalide.');
  }
  const name =
    typeof parsed.name === 'string' && parsed.name.trim().length >= 2
      ? parsed.name.trim().slice(0, 80)
      : 'Thème importé';
  const description =
    typeof parsed.description === 'string'
      ? parsed.description.trim().slice(0, 200)
      : 'Thème personnalisé importé.';
  const rawTokens =
    parsed.tokens && typeof parsed.tokens === 'object'
      ? (parsed.tokens as Partial<ThemeTokens>)
      : (parsed as Partial<ThemeTokens>);
  return {
    name,
    description,
    tokens: sanitizeThemeTokens(rawTokens),
  };
}
