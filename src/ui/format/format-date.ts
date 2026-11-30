const DAY_AND_TIME = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** « 3 décembre à 14:30 ». */
export function formatDayAndTime(date: Date): string {
  return DAY_AND_TIME.format(date);
}

/** « 3 décembre 2026 ». */
export function formatDay(date: Date): string {
  return DAY.format(date);
}
