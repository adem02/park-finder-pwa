import { formatMinutes } from '@domain/parking/free-conditions';
import styles from './free-now.module.css';

/** Échelle du chrono : trois heures font le tour complet. */
const SCALE = 180;

/** Chrono : une durée gratuite comptée depuis l'arrivée (premières minutes, durée maximale). */
export function FreeChrono({
  minutes,
  size,
  label,
}: {
  minutes: number;
  size: number;
  label: string;
}) {
  const stroke = Math.max(8, Math.round(size / 11));
  const r = size / 2 - stroke / 2 - 2;
  const c = size / 2;
  const share = Math.min(minutes / SCALE, 1);
  const angle = share * Math.PI * 2;
  const end: [number, number] = [c + r * Math.sin(angle), c - r * Math.cos(angle)];

  return (
    <svg
      className={styles.dial}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      data-schema="chrono"
    >
      <circle className={styles.track} cx={c} cy={c} r={r} strokeWidth={stroke} />
      {share >= 1 ? (
        <circle className={styles.free} cx={c} cy={c} r={r} strokeWidth={stroke} />
      ) : (
        <path
          className={styles.free}
          d={`M ${c} ${c - r} A ${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${end[0]} ${end[1]}`}
          strokeWidth={stroke}
        />
      )}
      {/* Sablier : la durée part de l'arrivée. */}
      <path className={styles.hourglass} d={`M ${c - 6} ${c - size * 0.22} h 12 l -12 14 h 12 Z`} />
      <text className={styles.dialTime} x={c} y={c + size * 0.12} style={{ fontSize: size * 0.17 }}>
        {formatMinutes(minutes)}
      </text>
    </svg>
  );
}
