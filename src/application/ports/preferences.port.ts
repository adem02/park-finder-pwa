/**
 * Préférences d'affichage gardées sur l'appareil (docs/specs/2026-12-05-fondations-design.md).
 * Les chantiers suivants y ajouteront leurs réglages (appli GPS, style des pins…).
 */
export type ThemePreference = 'auto' | 'soleil' | 'lune' | 'systeme';
export type TextSize = 'normale' | 'grande' | 'tres-grande';
/** Pins de la carte : « Halo » (forme et couleur) ou « Bulles » (nombre de places libres). */
export type PinStyle = 'halo' | 'bulles';
/** Schéma des horaires gratuits : cadran 24 h (défaut) ou frise 0–24 h. */
export type FreeSchema = 'cadran' | 'frise';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['auto', 'soleil', 'lune', 'systeme'];
export const TEXT_SIZES: readonly TextSize[] = ['normale', 'grande', 'tres-grande'];
export const PIN_STYLES: readonly PinStyle[] = ['halo', 'bulles'];
export const FREE_SCHEMAS: readonly FreeSchema[] = ['cadran', 'frise'];
/** Appli ouverte par « Y aller » : demander à chaque fois, ou toujours la même. */
export type NavApp = 'ask' | 'google-maps' | 'waze' | 'apple-plans';
export const NAV_APPS: readonly NavApp[] = ['ask', 'google-maps', 'waze', 'apple-plans'];
/** Gratuité recherchée par défaut dans les filtres. */
export type DefaultPricing = 'free' | 'all';
export const DEFAULT_PRICINGS: readonly DefaultPricing[] = ['free', 'all'];

export interface DisplayPreferences {
  readonly theme: ThemePreference;
  readonly textSize: TextSize;
  readonly pinStyle: PinStyle;
  readonly freeSchema: FreeSchema;
  readonly navApp: NavApp;
  readonly defaultPricing: DefaultPricing;
  /** Rayon de recherche par défaut, en mètres (une des valeurs de `SEARCH_RADIUS_VALUES`). */
  readonly defaultRadius: number;
  /** Suivre la position en direct quand l'app est à l'écran. */
  readonly liveLocation: boolean;
}

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  theme: 'auto',
  textSize: 'normale',
  pinStyle: 'halo',
  freeSchema: 'cadran',
  navApp: 'ask',
  defaultPricing: 'free',
  defaultRadius: 2000,
  liveLocation: true,
};

export interface PreferencesStore {
  read(): DisplayPreferences;
  write(preferences: DisplayPreferences): void;
  /** Cache lu par le script de lancement de index.html, pour afficher le bon thème tout de suite. */
  cacheResolvedTheme(theme: 'soleil' | 'lune', until: Date | null): void;
}
