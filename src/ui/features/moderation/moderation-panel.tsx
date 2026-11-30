import { Link } from '@tanstack/react-router';
import type {
  ModerationPanel,
  OwnContentDecision,
  OwnSanction,
} from '@domain/moderation/moderation';
import { formatDay, formatDayAndTime } from '../../format/format-date';
import { PRIVACY_CONTACT } from '../legal/privacy-page';
import { PROBLEM_REASON_LABELS } from '../parking/problem-report-labels';
import styles from './moderation.module.css';
import profileStyles from '../profile/profile.module.css';

const DECISION_TITLE: Record<OwnContentDecision['kind'], string> = {
  comment: 'Commentaire masqué',
  photo: 'Photo masquée',
  parking: 'Parking marqué « à vérifier »',
};

/**
 * L'encart « Modération » du profil (decisions.md, P4 n° 4) : sanctions en cours, avertissements
 * récents et décisions sur ses contenus, chacun avec son motif. Absent quand il n'y a rien.
 */
export function ModerationPanelSection({ panel }: { panel: ModerationPanel }) {
  if (panel.isEmpty()) return null;

  return (
    <section className={profileStyles.card} aria-labelledby="moderation-title">
      <h2 id="moderation-title" className={profileStyles.cardTitle}>
        Modération
      </h2>
      <ul className={styles.panelList}>
        {panel.sanctions.map((sanction) => (
          <SanctionItem key={sanction.id} sanction={sanction} />
        ))}
        {panel.decisions.map((decision) => (
          <DecisionItem
            key={`${decision.kind}:${decision.commentId ?? decision.photoId ?? decision.parkingId}`}
            decision={decision}
          />
        ))}
      </ul>
    </section>
  );
}

function SanctionItem({ sanction }: { sanction: OwnSanction }) {
  const subject = encodeURIComponent(`Contestation de la sanction ${sanction.id}`);
  return (
    <li className={styles.panelItem}>
      <p className={styles.panelItemTitle}>
        {sanction.type === 'mute'
          ? `Parole coupée${sanction.endsAt ? ` jusqu’au ${formatDayAndTime(new Date(sanction.endsAt))}` : ''}`
          : `Avertissement du ${formatDay(new Date(sanction.startsAt))}`}
      </p>
      <p className={styles.noticeText}>Motif : {sanction.reason}</p>
      <p className={styles.noticeHint}>
        Pour contester : <a href={`mailto:${PRIVACY_CONTACT}?subject=${subject}`}>{PRIVACY_CONTACT}</a>,
        référence <span className={styles.reference}>{sanction.id}</span>.
      </p>
    </li>
  );
}

function DecisionItem({ decision }: { decision: OwnContentDecision }) {
  return (
    <li className={styles.panelItem}>
      <p className={styles.panelItemTitle}>{DECISION_TITLE[decision.kind]}</p>
      <p className={styles.noticeText}>
        {PROBLEM_REASON_LABELS[decision.reason]}
        {decision.note ? ` : ${decision.note}` : ''} · le {formatDay(new Date(decision.decidedAt))}
      </p>
      <Link
        to="/parking/$parkingId"
        params={{ parkingId: decision.parkingId }}
        className={styles.noticeHint}
      >
        Voir le parking
      </Link>
    </li>
  );
}
