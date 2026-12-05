import styles from './free-now.module.css';

export interface DaySegment {
  readonly from: number;
  readonly to: number;
}

interface FreeDialProps {
  segments: readonly DaySegment[];
  /** Minutes depuis minuit, heure de France. */
  nowMinutes: number;
  size: number;
  label: string;
  /** Repères 0, 6, 12, 18 autour du cadran (grand format). */
  ticks?: boolean;
}

const DAY = 1440;

/** Cadran 24 h : 0 h en haut, sens horaire ; arcs gratuits, aiguille sur l'heure, heure au centre. */
export function FreeDial({ segments, nowMinutes, size, label, ticks = false }: FreeDialProps) {
  const stroke = Math.max(8, Math.round(size / 11));
  const r = size / 2 - stroke / 2 - (ticks ? 18 : 2);
  const c = size / 2;
  const point = (minutes: number, radius: number): [number, number] => {
    const angle = (minutes / DAY) * Math.PI * 2;
    return [c + radius * Math.sin(angle), c - radius * Math.cos(angle)];
  };
  const arc = (from: number, to: number) => {
    const [x1, y1] = point(from, r);
    const [x2, y2] = point(to, r);
    return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > DAY / 2 ? 1 : 0} 1 ${x2} ${y2}`;
  };
  const [nx, ny] = point(nowMinutes, r - stroke);
  const hours = Math.floor(nowMinutes / 60);
  const time = `${String(hours).padStart(2, '0')}:${String(nowMinutes % 60).padStart(2, '0')}`;

  return (
    <svg
      className={styles.dial}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      data-schema="cadran"
    >
      <circle className={styles.track} cx={c} cy={c} r={r} strokeWidth={stroke} />
      {segments.map((segment) =>
        segment.to - segment.from >= DAY ? (
          <circle key="all" className={styles.free} cx={c} cy={c} r={r} strokeWidth={stroke} />
        ) : (
          <path
            key={segment.from}
            className={styles.free}
            d={arc(segment.from, segment.to)}
            strokeWidth={stroke}
          />
        ),
      )}
      {ticks &&
        [0, 6, 12, 18].map((hour) => {
          const [x, y] = point(hour * 60, r + stroke / 2 + 10);
          return (
            <text key={hour} className={styles.tick} x={x} y={y}>
              {hour}
            </text>
          );
        })}
      <line className={styles.needle} x1={c} y1={c} x2={nx} y2={ny} />
      <circle className={styles.needleDot} cx={c} cy={c} r={Math.max(3, size / 40)} />
      <text className={styles.dialTime} x={c} y={c + size * 0.2} style={{ fontSize: size * 0.17 }}>
        {time}
      </text>
    </svg>
  );
}
