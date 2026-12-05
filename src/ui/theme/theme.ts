import type { ThemePreference } from '@application/ports/preferences.port';
import type { CoordinatesSnapshot } from '@domain/geo/coordinates';
import { civilTwilight } from '@domain/geo/daylight';
import { DEFAULT_MAP_CENTER } from '@domain/geo/default-map-center';

/** Soleil le jour, Lune la nuit (docs/specs/2026-12-05-fondations-design.md). */
export type Theme = 'soleil' | 'lune';

export interface ResolvedTheme {
  readonly theme: Theme;
  /** Prochaine bascule automatique, ou null quand le thème ne change pas seul. */
  readonly until: Date | null;
}

export interface ResolveThemeInput {
  readonly preference: ThemePreference;
  readonly now: Date;
  /** Dernière position connue ; Reims sans position. */
  readonly position: CoordinatesSnapshot | null;
  readonly systemPrefersDark: boolean;
}

const DAY_MS = 86_400_000;

const nextUtcMidnight = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

/**
 * Aubes et crépuscules de la veille, du jour et du lendemain (en UTC), triés : loin de Greenwich,
 * une journée locale chevauche deux journées UTC (Nouméa, Papeete).
 */
function twilightEvents(now: Date, position: CoordinatesSnapshot) {
  const events: { at: Date; theme: Theme }[] = [];
  for (const offset of [-1, 0, 1]) {
    const day = civilTwilight(new Date(now.getTime() + offset * DAY_MS), position);
    if (day.kind !== 'normal') continue;
    events.push({ at: day.dawn, theme: 'soleil' }, { at: day.dusk, theme: 'lune' });
  }
  return events.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export function resolveTheme(input: ResolveThemeInput): ResolvedTheme {
  const { preference, now, systemPrefersDark } = input;
  if (preference === 'soleil' || preference === 'lune') return { theme: preference, until: null };
  if (preference === 'systeme')
    return { theme: systemPrefersDark ? 'lune' : 'soleil', until: null };

  const position = input.position ?? DEFAULT_MAP_CENTER.toSnapshot();
  const events = twilightEvents(now, position);
  const last = events.filter((event) => event.at <= now).at(-1);
  const next = events.find((event) => event.at > now);
  // Sans aube ni crépuscule récents (jour ou nuit polaire), le thème du jour, recalculé le lendemain.
  const theme =
    last?.theme ?? (civilTwilight(now, position).kind === 'polar-night' ? 'lune' : 'soleil');
  return { theme, until: next?.at ?? nextUtcMidnight(now) };
}
