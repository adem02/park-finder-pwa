import type { OwnSanction } from '@domain/moderation/moderation';
import { formatDayAndTime } from '../../format/format-date';
import { PRIVACY_CONTACT } from '../legal/privacy-page';
import styles from './moderation.module.css';

/**
 * À la place du champ de commentaire (et de l'ajout de photos) quand la parole est coupée : le
 * motif, la date de fin et comment contester (decisions.md, P4 n° 4 et 5b).
 */
export function MuteNotice({ mute }: { mute: OwnSanction }) {
  const subject = encodeURIComponent(`Contestation de la sanction ${mute.id}`);
  return (
    <div className={styles.notice} role="status">
      <p className={styles.noticeTitle}>
        Vous ne pouvez plus commenter ni publier de photo
        {mute.endsAt ? ` jusqu’au ${formatDayAndTime(new Date(mute.endsAt))}` : ''}.
      </p>
      <p className={styles.noticeText}>Motif : {mute.reason}</p>
      <p className={styles.noticeHint}>
        Pour contester, écrivez à{' '}
        <a href={`mailto:${PRIVACY_CONTACT}?subject=${subject}`}>{PRIVACY_CONTACT}</a> en citant
        la référence <span className={styles.reference}>{mute.id}</span>.
      </p>
    </div>
  );
}
