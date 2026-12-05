import type { PinState } from '@domain/parking/pin-state';
import type { Theme } from './theme';

/**
 * Les deux palettes (Soleil le jour, Lune la nuit), pour les API qui ne lisent pas le CSS (styles
 * MapLibre, dessin des pins). Chaque clé correspond à la variable `--color-<clé>` de tokens.css,
 * qui doit porter la même valeur (vérifié par test/unit/ui/theme-tokens.test.ts).
 */
export interface Palette {
  readonly primary: string;
  readonly 'on-primary': string;
  readonly 'primary-text': string;
  readonly 'primary-surface': string;
  readonly success: string;
  readonly free: string;
  readonly 'on-free': string;
  readonly 'free-text': string;
  readonly warning: string;
  readonly 'warning-text': string;
  readonly 'warning-surface': string;
  readonly danger: string;
  readonly 'on-danger': string;
  readonly 'danger-text': string;
  readonly 'danger-surface': string;
  readonly background: string;
  readonly surface: string;
  readonly 'surface-2': string;
  readonly 'surface-floating': string;
  readonly 'text-primary': string;
  readonly 'text-secondary': string;
  readonly border: string;
  readonly line: string;
  readonly muted: string;
  readonly unknown: string;
  readonly scrim: string;
  /** Texte ou icône posé sur le voile (photos, feuilles). */
  readonly 'on-scrim': string;
  readonly 'map-placeholder': string;
}

export const PALETTES: Readonly<Record<Theme, Palette>> = {
  soleil: {
    primary: '#1756c8',
    'on-primary': '#ffffff',
    'primary-text': '#1756c8',
    'primary-surface': '#e8effc',
    success: '#12a150',
    free: '#12a150',
    'on-free': '#ffffff',
    'free-text': '#0e7f3f',
    warning: '#f2a900',
    'warning-text': '#8a5a00',
    'warning-surface': '#fff6db',
    danger: '#d93025',
    'on-danger': '#ffffff',
    'danger-text': '#c5221f',
    'danger-surface': 'rgb(217 48 37 / 0.1)',
    background: '#f3f5f8',
    surface: '#ffffff',
    'surface-2': '#eef1f5',
    'surface-floating': 'rgb(255 255 255 / 0.94)',
    'text-primary': '#0e1b2e',
    'text-secondary': '#5b6678',
    border: '#d5dbe3',
    line: 'rgb(14 27 46 / 0.08)',
    muted: '#8a94a6',
    unknown: '#8a94a6',
    scrim: 'rgb(14 27 46 / 0.45)',
    'on-scrim': '#ffffff',
    'map-placeholder': '#e7eaee',
  },
  lune: {
    primary: '#4c8dff',
    'on-primary': '#0b1630',
    'primary-text': '#7faeff',
    'primary-surface': 'rgb(76 141 255 / 0.22)',
    success: '#39ff88',
    free: '#39ff88',
    'on-free': '#0b1630',
    'free-text': '#39ff88',
    warning: '#ffc233',
    'warning-text': '#ffc233',
    'warning-surface': 'rgb(255 194 51 / 0.14)',
    danger: '#ff5a5f',
    'on-danger': '#0b1630',
    'danger-text': '#ff8a8e',
    'danger-surface': 'rgb(255 90 95 / 0.16)',
    background: '#101c36',
    surface: '#1a2a4d',
    'surface-2': '#22355c',
    'surface-floating': 'rgb(26 42 77 / 0.92)',
    'text-primary': '#f4f7ff',
    'text-secondary': '#a9b6cf',
    border: '#2c4170',
    line: 'rgb(160 185 255 / 0.14)',
    muted: '#7d8ba8',
    unknown: '#7d8ba8',
    scrim: 'rgb(0 0 0 / 0.6)',
    'on-scrim': '#ffffff',
    'map-placeholder': '#0c162d',
  },
};

/**
 * Couleurs des pins et du halo de sélection, encore en Soleil seulement : la carte suivra le thème
 * au chantier 4 (fond grisé ou sombre, pins « Halo »).
 */
export const Colors = {
  primary: PALETTES.soleil.primary,
  success: PALETTES.soleil.success,
  warning: PALETTES.soleil.warning,
  danger: PALETTES.soleil.danger,
  muted: PALETTES.soleil.muted,
  surface: PALETTES.soleil.surface,
} as const;

export const PIN_COLORS: Readonly<Record<PinState, string>> = {
  recent: Colors.success,
  stale: Colors.warning,
  full: Colors.danger,
  unknown: Colors.muted,
};
