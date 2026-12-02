const DAY_AND_TIME = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

const SHORT_DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** « 3 décembre à 14:30 ». */
export function formatDayAndTime(date: Date): string {
  return DAY_AND_TIME.format(date);
}

/** « 3 décembre 2026 ». */
export function formatDay(date: Date): string {
  return DAY.format(date);
}

/** « 3 déc. ». */
export function formatShortDay(date: Date): string {
  return SHORT_DAY.format(date);
}
