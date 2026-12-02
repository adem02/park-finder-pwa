import type { CSSProperties, ReactNode } from 'react';
import styles from './skeleton.module.css';

interface SkeletonProps {
  /** Largeur CSS (100 % par défaut), ex. `60%` ou `48`. */
  width?: CSSProperties['width'];
  /** Hauteur CSS (16 px par défaut). */
  height?: CSSProperties['height'];
  radius?: 'sm' | 'md' | 'full' | 'none';
  className?: string;
}

/** Un bloc de chargement, à la taille de ce qu'il remplace. Décoratif : le groupe porte le libellé. */
export function Skeleton({ width, height, radius = 'sm', className }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={[styles.skeleton, className].filter(Boolean).join(' ')}
      data-radius={radius}
      style={{ width, height }}
    />
  );
}

/** Un ensemble de blocs annoncé une fois aux lecteurs d'écran (« Chargement du profil »). */
export function SkeletonGroup({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={[styles.group, className].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  );
}

/** Une liste de cartes en chargement (résultats, file, journal…). */
export function SkeletonList({
  label,
  count = 3,
  height = 96,
}: {
  label: string;
  count?: number;
  height?: CSSProperties['height'];
}) {
  return (
    <ul className={styles.list} aria-busy="true" aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <li key={index}>
          <Skeleton height={height} radius="md" />
        </li>
      ))}
    </ul>
  );
}
