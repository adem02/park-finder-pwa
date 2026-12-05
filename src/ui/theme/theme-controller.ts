import type { Clock } from '@application/ports/clock.port';
import type { DisplayPreferences, PreferencesStore } from '@application/ports/preferences.port';
import type { CoordinatesSnapshot } from '@domain/geo/coordinates';
import { PALETTES } from './colors';
import { resolveTheme, type Theme } from './theme';

export interface ThemeSnapshot {
  readonly theme: Theme;
  readonly preferences: DisplayPreferences;
  /** Le thème vient de basculer tout seul (Soleil et lune) : de quoi l'annoncer et proposer de garder l'autre. */
  readonly autoSwitchedTo: Theme | null;
}

/** Couleur de la barre du téléphone : la plaque bleue le jour, le bleu nuit la nuit. */
const BROWSER_BAR: Readonly<Record<Theme, string>> = {
  soleil: PALETTES.soleil.primary,
  lune: PALETTES.lune.background,
};
const FADE_MS = 1000;
const MAX_TIMEOUT_MS = 2_147_483_647;

const media = (query: string) => globalThis.matchMedia?.(query);

/**
 * Applique le thème Soleil ou Lune et la taille du texte sur <html>, et programme la bascule
 * automatique (docs/specs/2026-12-05-fondations-design.md). Hors de React pour garder la logique
 * (minuteur, veille, mode sombre du téléphone, fiches ouvertes) testable et sans effets imbriqués.
 */
export class ThemeController {
  private snapshot: ThemeSnapshot;
  private readonly listeners = new Set<() => void>();
  private holds = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private fadeTimer: ReturnType<typeof setTimeout> | undefined;
  /** « Garder Soleil » : ce thème jusqu'à la prochaine bascule, sans rien enregistrer. */
  private override: { theme: Theme; until: Date } | null = null;

  constructor(
    private readonly store: PreferencesStore,
    private readonly clock: Clock,
    private readonly lastPosition: () => CoordinatesSnapshot | null,
  ) {
    const preferences = store.read();
    this.snapshot = { preferences, theme: this.resolve(preferences).theme, autoSwitchedTo: null };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): ThemeSnapshot => this.snapshot;

  /** Branche les écouteurs et applique le thème ; renvoie de quoi tout débrancher. */
  start(): () => void {
    this.applyToDocument(false);
    this.refresh(true);
    const dark = media('(prefers-color-scheme: dark)');
    const onSystemChange = () => this.refresh(true);
    const onVisible = () => {
      if (document.visibilityState !== 'hidden') this.refresh(true);
    };
    dark?.addEventListener?.('change', onSystemChange);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      dark?.removeEventListener?.('change', onSystemChange);
      document.removeEventListener('visibilitychange', onVisible);
      clearTimeout(this.timer);
      clearTimeout(this.fadeTimer);
    };
  }

  /** Un choix de la personne s'applique tout de suite, même fiche ouverte. */
  readonly setPreferences = (preferences: DisplayPreferences): void => {
    this.store.write(preferences);
    // « Garder Soleil » tient jusqu'à la prochaine bascule, sauf si la personne change de thème.
    if (preferences.theme !== this.snapshot.preferences.theme) this.override = null;
    this.snapshot = { ...this.snapshot, preferences, autoSwitchedTo: null };
    this.refresh(false);
  };

  /** Garde le thème d'avant la bascule automatique, jusqu'à la prochaine bascule. */
  readonly keepPrevious = (): void => {
    const switched = this.snapshot.autoSwitchedTo;
    const resolved = this.resolve(this.snapshot.preferences);
    if (!switched || !resolved.until) return;
    this.override = { theme: switched === 'lune' ? 'soleil' : 'lune', until: resolved.until };
    this.snapshot = { ...this.snapshot, autoSwitchedTo: null };
    this.refresh(false);
  };

  /** Ferme l'annonce de la bascule sans rien changer. */
  readonly dismissAutoSwitch = (): void => {
    if (!this.snapshot.autoSwitchedTo) return;
    this.snapshot = { ...this.snapshot, autoSwitchedTo: null };
    this.listeners.forEach((listener) => listener());
  };

  /** Tant qu'une fiche est ouverte, la bascule automatique attend. */
  readonly hold = (): (() => void) => {
    this.holds += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.holds -= 1;
      if (this.holds === 0) this.refresh(true);
    };
  };

  private resolve(preferences: DisplayPreferences) {
    if (this.override) {
      if (this.clock.now() < this.override.until) return this.override;
      this.override = null;
    }
    return resolveTheme({
      preference: preferences.theme,
      now: this.clock.now(),
      position: this.lastPosition(),
      systemPrefersDark: media('(prefers-color-scheme: dark)')?.matches ?? false,
    });
  }

  private refresh(automatic: boolean): void {
    const resolved = this.resolve(this.snapshot.preferences);
    this.store.cacheResolvedTheme(resolved.theme, resolved.until);
    this.schedule(resolved.until);

    const themeChanges = resolved.theme !== this.snapshot.theme;
    if (themeChanges && automatic && this.holds > 0) return;
    if (themeChanges) {
      const announced = automatic && this.snapshot.preferences.theme === 'auto';
      this.snapshot = {
        ...this.snapshot,
        theme: resolved.theme,
        autoSwitchedTo: announced ? resolved.theme : null,
      };
    }
    this.applyToDocument(themeChanges);
    this.listeners.forEach((listener) => listener());
  }

  private schedule(until: Date | null): void {
    clearTimeout(this.timer);
    if (!until) return;
    const delay = Math.min(
      Math.max(until.getTime() - this.clock.now().getTime(), 0),
      MAX_TIMEOUT_MS,
    );
    this.timer = setTimeout(() => this.refresh(true), delay + 1000);
  }

  private applyToDocument(fade: boolean): void {
    const html = document.documentElement;
    const { theme, preferences } = this.snapshot;
    if (fade && !media('(prefers-reduced-motion: reduce)')?.matches) {
      html.classList.add('theme-fading');
      clearTimeout(this.fadeTimer);
      this.fadeTimer = setTimeout(() => html.classList.remove('theme-fading'), FADE_MS);
    }
    html.dataset.theme = theme;
    html.dataset.textSize = preferences.textSize;
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      meta.removeAttribute('media');
      meta.content = BROWSER_BAR[theme];
    }
  }
}
