/**
 * Préférences d'affichage gardées sur l'appareil (docs/specs/2026-12-05-fondations-design.md).
 * Les chantiers suivants y ajouteront leurs réglages (appli GPS, style des pins…).
 */
export type ThemePreference = 'auto' | 'soleil' | 'lune' | 'systeme';
export type TextSize = 'normale' | 'grande' | 'tres-grande';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['auto', 'soleil', 'lune', 'systeme'];
export const TEXT_SIZES: readonly TextSize[] = ['normale', 'grande', 'tres-grande'];

export interface DisplayPreferences {
  readonly theme: ThemePreference;
  readonly textSize: TextSize;
}

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  theme: 'auto',
  textSize: 'normale',
};

export interface PreferencesStore {
  read(): DisplayPreferences;
  write(preferences: DisplayPreferences): void;
  /** Cache lu par le script de lancement de index.html, pour afficher le bon thème tout de suite. */
  cacheResolvedTheme(theme: 'soleil' | 'lune', until: Date | null): void;
}
