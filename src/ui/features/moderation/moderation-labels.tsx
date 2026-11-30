import type {
  ContentModeration,
  ParkingVerification,
} from '@domain/moderation/moderation';
import { formatDay } from '../../format/format-date';
import { PROBLEM_REASON_LABELS } from '../parking/problem-report-labels';
import styles from './moderation.module.css';

/** Bandeau de la fiche d'un parking « à vérifier » : motif et note, pour tous (decisions.md, PR 7b). */
export function VerificationBanner({ verification }: { verification: ParkingVerification }) {
  return (
    <div className={styles.banner} role="note" aria-label="Parking à vérifier">
      <p className={styles.bannerTitle}>
        À vérifier : {PROBLEM_REASON_LABELS[verification.reason].toLowerCase()}
      </p>
      {verification.note && <p className={styles.bannerText}>{verification.note}</p>}
      <p className={styles.bannerText}>
        Signalé par l’équipe le {formatDay(new Date(verification.since))}. Vérifiez sur place avant
        de vous garer.
      </p>
    </div>
  );
}

/** Sur son propre contenu masqué : il n'est visible que de soi et de l'équipe, avec le motif. */
export function HiddenNotice({ moderation }: { moderation: ContentModeration }) {
  return (
    <p className={styles.hiddenLabel}>
      Masqué par la modération : {PROBLEM_REASON_LABELS[moderation.reason].toLowerCase()}
      {moderation.note ? ` (${moderation.note})` : ''}. Visible seulement par vous et l’équipe.
    </p>
  );
}

/** Pastille de la liste pour un parking « à vérifier ». */
export function ToVerifyPill() {
  return <span className={styles.toVerifyPill}>À vérifier</span>;
}
