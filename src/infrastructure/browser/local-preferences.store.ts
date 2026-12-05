import { SEARCH_RADIUS_VALUES } from '@domain/geo/search-radius';
import {
  DEFAULT_DISPLAY_PREFERENCES,
  DEFAULT_PRICINGS,
  NAV_APPS,
  FREE_SCHEMAS,
  PIN_STYLES,
  TEXT_SIZES,
  THEME_PREFERENCES,
  type DisplayPreferences,
  type PreferencesStore,
} from '@application/ports/preferences.port';

const PREFERENCES_KEY = 'placegratos:preferences';
/** Lue aussi par le script de lancement de index.html : garder le même format. */
const THEME_CACHE_KEY = 'placegratos:theme';
const VERSION = 1;

const pick = <T>(allowed: readonly T[], value: unknown, fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/**
 * Préférences d'affichage dans le stockage local, au mieux : en navigation privée ou stockage
 * plein, l'app garde les valeurs par défaut sans erreur.
 */
export class LocalPreferencesStore implements PreferencesStore {
  /** `undefined` : le stockage du navigateur, lu à chaque fois dans un `try` (son accès peut lever). */
  constructor(private readonly injected?: Storage | null) {}

  private get storage(): Storage | null {
    try {
      return this.injected === undefined ? (globalThis.localStorage ?? null) : this.injected;
    } catch {
      return null; // données du site bloquées par le navigateur : SecurityError dès l'accès
    }
  }

  read(): DisplayPreferences {
    try {
      const raw = this.storage?.getItem(PREFERENCES_KEY);
      const value: unknown = raw ? JSON.parse(raw) : null;
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return DEFAULT_DISPLAY_PREFERENCES;
      }
      const record = value as Record<string, unknown>;
      if (record.v !== VERSION) return DEFAULT_DISPLAY_PREFERENCES;
      return {
        theme: pick(THEME_PREFERENCES, record.theme, DEFAULT_DISPLAY_PREFERENCES.theme),
        textSize: pick(TEXT_SIZES, record.textSize, DEFAULT_DISPLAY_PREFERENCES.textSize),
        pinStyle: pick(PIN_STYLES, record.pinStyle, DEFAULT_DISPLAY_PREFERENCES.pinStyle),
        freeSchema: pick(FREE_SCHEMAS, record.freeSchema, DEFAULT_DISPLAY_PREFERENCES.freeSchema),
        navApp: pick(NAV_APPS, record.navApp, DEFAULT_DISPLAY_PREFERENCES.navApp),
        defaultPricing: pick(
          DEFAULT_PRICINGS,
          record.defaultPricing,
          DEFAULT_DISPLAY_PREFERENCES.defaultPricing,
        ),
        defaultRadius: pick(
          SEARCH_RADIUS_VALUES as readonly number[],
          record.defaultRadius,
          DEFAULT_DISPLAY_PREFERENCES.defaultRadius,
        ),
        liveLocation:
          typeof record.liveLocation === 'boolean'
            ? record.liveLocation
            : DEFAULT_DISPLAY_PREFERENCES.liveLocation,
      };
    } catch {
      return DEFAULT_DISPLAY_PREFERENCES;
    }
  }

  write(preferences: DisplayPreferences): void {
    this.save(PREFERENCES_KEY, { v: VERSION, ...preferences });
  }

  cacheResolvedTheme(theme: 'soleil' | 'lune', until: Date | null): void {
    this.save(THEME_CACHE_KEY, { theme, until: until?.getTime() ?? null });
  }

  private save(key: string, value: object): void {
    try {
      this.storage?.setItem(key, JSON.stringify(value));
    } catch {
      // Stockage plein ou interdit : le réglage vaut pour cette visite seulement.
    }
  }
}
