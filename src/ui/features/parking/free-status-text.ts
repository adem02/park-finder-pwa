import {
  WEEK_DAYS,
  formatMinutes,
  parisClock,
  type FreeStatus,
  type WeekDay,
} from '@domain/parking/free-conditions';

const DAY_NAMES: Record<WeekDay, string> = {
  mo: 'lundi',
  tu: 'mardi',
  we: 'mercredi',
  th: 'jeudi',
  fr: 'vendredi',
  sa: 'samedi',
  su: 'dimanche',
};

export interface FreeStatusText {
  /** Payant à cet instant : la plaque passe au rouge, « PAYANT ». */
  readonly paid: boolean;
  /** Ce qu'il faut retenir, en gros. */
  readonly main: string;
  readonly detail: string | null;
}

const clockText = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`;
};

/**
 * « 14 h », « 9 h demain », « jeudi 19 h », « samedi prochain 14 h », « dimanche minuit » : l'heure
 * de France atteinte `minutes` (minutes « murales ») après `now`. Calculée en heure murale, elle
 * reste juste le jour du changement d'heure.
 */
function moment(now: Date, minutes: number): string {
  const clock = parisClock(now);
  const target = clock.minutes + minutes;
  const minutesOfDay = target % 1440;
  // Minuit pile se dit du jour qui finit : « dimanche minuit » plutôt que « lundi 0 h ».
  const midnight = minutesOfDay === 0 && minutes > 0;
  const days = Math.floor(target / 1440) - (midnight ? 1 : 0);
  const time = midnight ? 'minuit' : clockText(minutesOfDay);
  if (days === 0) return time;
  if (days === 1 && !midnight) return `${time} demain`;
  const day = DAY_NAMES[WEEK_DAYS[(WEEK_DAYS.indexOf(clock.day) + days) % 7] ?? 'mo'];
  return days >= 7 ? `${day} prochain ${time}` : `${day} ${time}`;
}

/** « 1 h 20 », puis en jours au-delà de 24 h : « 1 j 4 h », « 5 j 14 h ». */
function duration(minutes: number): string {
  if (minutes < 1440) return formatMinutes(minutes);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return hours === 0 ? `${days} j` : `${days} j ${hours} h`;
}

/** Les mots de la plaque d'état (docs/specs/2026-12-05-gratuite-maintenant-design.md). */
export function describeFreeStatus(status: FreeStatus, now: Date): FreeStatusText {
  switch (status.kind) {
    case 'always':
      return { paid: false, main: '24 h/24', detail: 'sans limite de durée' };
    case 'free-now':
      return {
        paid: false,
        main: `encore ${duration(status.remainingMinutes)}`,
        detail: `jusqu’à ${moment(now, status.remainingMinutes)}`,
      };
    case 'paid-now':
      return {
        paid: true,
        main: `gratuit dès ${moment(now, status.inMinutes)}`,
        detail: `dans ${duration(status.inMinutes)}`,
      };
    case 'first-minutes':
      return { paid: false, main: formatMinutes(status.minutes), detail: 'puis payant' };
    case 'max-stay':
      return {
        paid: false,
        main: `${formatMinutes(status.minutes)} max`,
        detail: status.disc ? 'avec disque' : 'sans disque',
      };
  }
}
