import type { DaySegment } from './free-dial';
import styles from './free-now.module.css';

const DAY = 1440;
const percent = (minutes: number) => `${(minutes / DAY) * 100}%`;

/** Frise 0–24 h : plages gratuites pleines, curseur sur l'heure (option des Réglages). */
export function FreeTimeline({
  segments,
  nowMinutes,
  label,
}: {
  segments: readonly DaySegment[];
  nowMinutes: number;
  label: string;
}) {
  return (
    <div className={styles.timeline} role="img" aria-label={label} data-schema="frise">
      <div className={styles.timelineBar}>
        {segments.map((segment) => (
          <span
            key={segment.from}
            className={styles.timelineFree}
            style={{ left: percent(segment.from), width: percent(segment.to - segment.from) }}
          />
        ))}
        <span className={styles.timelineNow} style={{ left: percent(nowMinutes) }} />
      </div>
      <div className={styles.timelineHours} aria-hidden="true">
        <span>0 h</span>
        <span>6 h</span>
        <span>12 h</span>
        <span>18 h</span>
        <span>24 h</span>
      </div>
    </div>
  );
}
