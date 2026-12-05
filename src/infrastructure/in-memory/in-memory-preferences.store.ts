import {
  DEFAULT_DISPLAY_PREFERENCES,
  type DisplayPreferences,
  type PreferencesStore,
} from '@application/ports/preferences.port';

/** Préférences en mémoire, pour les tests. */
export class InMemoryPreferencesStore implements PreferencesStore {
  private preferences: DisplayPreferences;
  cached: { theme: 'soleil' | 'lune'; until: Date | null } | null = null;

  constructor(initial: Partial<DisplayPreferences> = {}) {
    this.preferences = { ...DEFAULT_DISPLAY_PREFERENCES, ...initial };
  }

  read(): DisplayPreferences {
    return this.preferences;
  }

  write(preferences: DisplayPreferences): void {
    this.preferences = preferences;
  }

  cacheResolvedTheme(theme: 'soleil' | 'lune', until: Date | null): void {
    this.cached = { theme, until };
  }
}
