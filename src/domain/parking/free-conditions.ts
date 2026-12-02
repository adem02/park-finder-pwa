/**
 * Gratuité d'un lieu (decisions.md, 2026-12-02) : totalement gratuit, ou partiellement gratuit sous
 * des conditions structurées et combinables, calquées sur OSM (`fee:conditional`, `maxstay`) :
 * créneaux gratuits, premières minutes gratuites, durée maximale avec ou sans disque.
 * Mêmes bornes que l'API (`FreeConditionsVO`).
 */
export type ParkingPricing = 'free' | 'partial';

export const WEEK_DAYS = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

/** Un créneau gratuit. `to` avant `from` : il passe minuit (19:00 → 09:00). */
export interface FreeWindow {
  readonly days: readonly WeekDay[];
  readonly from: string;
  readonly to: string;
}

export interface FreeConditions {
  readonly pricing: ParkingPricing;
  readonly freeFirstMinutes: number | null;
  readonly maxStayMinutes: number | null;
  readonly discRequired: boolean;
  readonly freeWindows: readonly FreeWindow[];
}

export const FREE_FIRST_MINUTES = { min: 5, max: 240 } as const;
export const MAX_STAY_MINUTES = { min: 15, max: 1440 } as const;
export const FREE_WINDOWS_MAX = 3;
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

export const TOTALLY_FREE: FreeConditions = {
  pricing: 'free',
  freeFirstMinutes: null,
  maxStayMinutes: null,
  discRequired: false,
  freeWindows: [],
};

export type FreeConditionsProblem =
  | 'no-condition'
  | 'first-minutes-out-of-range'
  | 'max-stay-out-of-range'
  | 'disc-without-max-stay'
  | 'invalid-window'
  | 'too-many-windows';

const inRange = (value: number, { min, max }: { min: number; max: number }) =>
  Number.isInteger(value) && value >= min && value <= max;

/** Ce qui empêche d'envoyer ces conditions, ou null. Un lieu totalement gratuit n'en a aucune. */
export function freeConditionsProblem(conditions: FreeConditions): FreeConditionsProblem | null {
  if (conditions.pricing === 'free') return null;
  const { freeFirstMinutes, maxStayMinutes, discRequired, freeWindows } = conditions;
  if (freeFirstMinutes === null && maxStayMinutes === null && freeWindows.length === 0) {
    return 'no-condition';
  }
  if (freeFirstMinutes !== null && !inRange(freeFirstMinutes, FREE_FIRST_MINUTES)) {
    return 'first-minutes-out-of-range';
  }
  if (maxStayMinutes !== null && !inRange(maxStayMinutes, MAX_STAY_MINUTES)) {
    return 'max-stay-out-of-range';
  }
  if (discRequired && maxStayMinutes === null) return 'disc-without-max-stay';
  if (freeWindows.length > FREE_WINDOWS_MAX) return 'too-many-windows';
  const badWindow = freeWindows.some(
    (window) =>
      window.days.length === 0 ||
      !TIME_OF_DAY.test(window.from) ||
      !TIME_OF_DAY.test(window.to) ||
      window.from === window.to,
  );
  return badWindow ? 'invalid-window' : null;
}

/** Ce que l'on envoie : les jours dans l'ordre de la semaine, rien pour un lieu totalement gratuit. */
export function normalizeFreeConditions(conditions: FreeConditions): FreeConditions {
  if (conditions.pricing === 'free') return TOTALLY_FREE;
  return {
    ...conditions,
    discRequired: conditions.maxStayMinutes !== null && conditions.discRequired,
    freeWindows: conditions.freeWindows.map((window) => ({
      ...window,
      days: WEEK_DAYS.filter((day) => window.days.includes(day)),
    })),
  };
}

const DAY_LABELS: Record<WeekDay, string> = {
  mo: 'lun',
  tu: 'mar',
  we: 'mer',
  th: 'jeu',
  fr: 'ven',
  sa: 'sam',
  su: 'dim',
};

/** « lun-sam », « dim », « lun, mer, ven », « tous les jours ». */
function formatDays(days: readonly WeekDay[]): string {
  const indexes = WEEK_DAYS.map((day, index) => (days.includes(day) ? index : -1)).filter(
    (index) => index >= 0,
  );
  if (indexes.length === 7) return 'tous les jours';
  const runs: number[][] = [];
  for (const index of indexes) {
    const last = runs.at(-1);
    if (last && last.at(-1) === index - 1) last.push(index);
    else runs.push([index]);
  }
  const label = (index: number) => DAY_LABELS[WEEK_DAYS[index] ?? 'mo'];
  return runs
    .map((run) =>
      run.length >= 3
        ? `${label(run[0] ?? 0)}-${label(run.at(-1) ?? 0)}`
        : run.map(label).join(', '),
    )
    .join(', ');
}

/** « 12 h », « 12 h 30 ». */
function formatTime(time: string): string {
  const [hours = '0', minutes = '00'] = time.split(':');
  return minutes === '00' ? `${Number(hours)} h` : `${Number(hours)} h ${minutes}`;
}

/** « 30 min », « 1 h », « 1 h 30 ». */
export function formatMinutes(total: number): string {
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${String(minutes).padStart(2, '0')}`;
}

/**
 * Le résumé lisible, ex. « Gratuit lun-sam 12 h-14 h et 19 h-9 h, dim toute la journée ·
 * 30 min gratuites · 2 h max avec disque ». « Gratuit » pour un lieu totalement gratuit.
 */
export function summarizeFreeConditions(conditions: FreeConditions): string {
  if (conditions.pricing === 'free') return 'Gratuit';
  const parts: string[] = [];

  if (conditions.freeWindows.length > 0) {
    // Les créneaux qui ont les mêmes jours sont regroupés : « lun-sam 12 h-14 h et 19 h-9 h ».
    const byDays = new Map<string, string[]>();
    for (const window of conditions.freeWindows) {
      const days = formatDays(window.days);
      const hours =
        window.from === '00:00' && window.to === '23:59'
          ? 'toute la journée'
          : `${formatTime(window.from)}-${formatTime(window.to)}`;
      byDays.set(days, [...(byDays.get(days) ?? []), hours]);
    }
    const windows = [...byDays].map(([days, hours]) => `${days} ${hours.join(' et ')}`);
    parts.push(`Gratuit ${windows.join(', ')}`);
  }
  if (conditions.freeFirstMinutes !== null) {
    parts.push(`${formatMinutes(conditions.freeFirstMinutes)} gratuites`);
  }
  if (conditions.maxStayMinutes !== null) {
    parts.push(
      `${formatMinutes(conditions.maxStayMinutes)} max${conditions.discRequired ? ' avec disque' : ''}`,
    );
  }
  return parts.join(' · ');
}

/** Le badge : « Gratuit » ou « Partiellement gratuit ». */
export const PRICING_LABELS: Record<ParkingPricing, string> = {
  free: 'Gratuit',
  partial: 'Partiellement gratuit',
};
