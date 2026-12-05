import type { FreeSchema } from '@application/ports/preferences.port';
import {
  formatMinutes,
  freeSegmentsOfDay,
  freeStatusAt,
  parisClock,
  type FreeConditions,
} from '@domain/parking/free-conditions';
import { describeFreeStatus } from '../free-status-text';
import { FreeChrono } from './free-chrono';
import { FreeDial, type DaySegment } from './free-dial';
import { FreeTimeline } from './free-timeline';
import styles from './free-now.module.css';

interface FreeNowProps {
  conditions: FreeConditions;
  now: Date;
  schema: FreeSchema;
  /** Aperçu (schéma à côté du texte) ou fiche (grand schéma dessous). */
  size: 'compact' | 'large';
}

const clock = (minutes: number) => {
  if (minutes >= 1440) return 'minuit';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`;
};

const list = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} et ${items.at(-1)}`;

/** Ce que dit le cadran ou la frise, pour les lecteurs d'écran. */
function dayLabel(segments: readonly DaySegment[], nowMinutes: number): string {
  const now = ` Il est ${clock(nowMinutes)}.`;
  if (segments.some((s) => s.from === 0 && s.to >= 1440)) return `Gratuit toute la journée.${now}`;
  if (segments.length === 0) return `Payant toute la journée.${now}`;
  return `Gratuit aujourd’hui ${list(segments.map((s) => `de ${clock(s.from)} à ${clock(s.to)}`))}.${now}`;
}

/**
 * Gratuité à l'instant : plaque GRATUIT / PAYANT, ce qu'il faut retenir, le schéma (cadran, frise
 * ou chrono) et les panonceaux (docs/specs/2026-12-05-gratuite-maintenant-design.md).
 */
export function FreeNow({ conditions, now, schema, size }: FreeNowProps) {
  const status = freeStatusAt(conditions, now);
  const text = describeFreeStatus(status, now);
  const today = parisClock(now);
  const segments = freeSegmentsOfDay(conditions, today.day);
  const dimension = size === 'compact' ? 104 : 248;

  let diagram;
  if (status.kind === 'first-minutes' || status.kind === 'max-stay') {
    diagram = (
      <FreeChrono
        minutes={status.minutes}
        size={dimension}
        label={`${formatMinutes(status.minutes)} gratuites à partir de votre arrivée`}
      />
    );
  } else if (schema === 'frise') {
    diagram = (
      <FreeTimeline
        segments={segments}
        nowMinutes={today.minutes}
        label={dayLabel(segments, today.minutes)}
      />
    );
  } else {
    diagram = (
      <FreeDial
        segments={segments}
        nowMinutes={today.minutes}
        size={dimension}
        label={dayLabel(segments, today.minutes)}
        ticks={size === 'large'}
      />
    );
  }

  // La frise est large : dans l'aperçu, elle passe sous le texte au lieu de l'écraser.
  const stacked =
    size === 'large' ||
    (schema === 'frise' && status.kind !== 'first-minutes' && status.kind !== 'max-stay');
  const layout = stacked ? 'stacked' : 'compact';

  const signs: { label: string; tone: 'plain' | 'disc' | 'thenPaid' }[] = [];
  if (conditions.maxStayMinutes !== null && status.kind !== 'max-stay') {
    signs.push({ label: `${formatMinutes(conditions.maxStayMinutes)} max`, tone: 'plain' });
  }
  if (conditions.discRequired) signs.push({ label: 'Disque obligatoire', tone: 'disc' });
  if (status.kind === 'first-minutes') signs.push({ label: 'Puis payant', tone: 'thenPaid' });
  else if (conditions.freeFirstMinutes !== null) {
    signs.push({ label: `${formatMinutes(conditions.freeFirstMinutes)} gratuites`, tone: 'plain' });
  }

  return (
    <div className={`${styles.freeNow} ${styles[layout] ?? ''}`} data-layout={layout}>
      <div className={styles.status}>
        <span className={`${styles.plate} ${text.paid ? styles.paid : ''}`}>
          {text.paid ? 'PAYANT' : 'GRATUIT'}
        </span>
        <p className={styles.main}>{text.main}</p>
        {text.detail && <p className={styles.detail}>{text.detail}</p>}
      </div>
      <div className={styles.diagram}>{diagram}</div>
      {signs.length > 0 && (
        <ul className={styles.signs} aria-label="Conditions">
          {signs.map((sign) => (
            <li key={sign.label} className={`${styles.sign} ${styles[sign.tone] ?? ''}`}>
              {sign.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
