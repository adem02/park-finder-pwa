import { PIN_STATES, type PinState } from '@domain/parking/pin-state';
import styles from './map-page.module.css';

const LABELS: Record<PinState, string> = {
  recent: 'Libre',
  stale: 'Info ancienne',
  full: 'Complet',
  unknown: 'Pas d’info',
};

/**
 * Légende courte, en pictos : la couleur dit la disponibilité, et chaque état a aussi un signe non
 * coloré (barre pour complet, pointillés sans info), comme les pins.
 */
export function PinLegend() {
  return (
    <ul className={styles.legend} aria-label="Légende des pins">
      {PIN_STATES.map((state) => (
        <li key={state} className={styles.legendItem}>
          <span className={`${styles.legendDot} ${styles[state]}`} aria-hidden="true" />
          {LABELS[state]}
        </li>
      ))}
      <li className={styles.legendItem}>
        <svg className={styles.legendClock} viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" />
          <path d="M8 4.5V8h2.5" />
        </svg>
        Sous conditions
      </li>
    </ul>
  );
}
