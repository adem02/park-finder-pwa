import type { ActiveMute } from '@domain/moderation/team';
import { SkeletonList } from '../../components/skeleton';
import { Button } from '../../components/button';
import { formatDayAndTime } from '../../format/format-date';
import { ROLE_LABELS, teamErrorMessage } from './team-sheets';
import { useActiveMutes, useLiftSanction } from './use-team-moderation';
import styles from './moderation-page.module.css';

/** Les paroles coupées en cours, dans la limite du rang ; « Lever » seulement si l'API le permet. */
export function ActiveMutes() {
  const mutes = useActiveMutes();

  if (mutes.isPending)
    return <SkeletonList label="Chargement des sanctions" count={3} height={96} />;
  if (mutes.isError) {
    return (
      <p className={styles.error} role="alert">
        {teamErrorMessage(mutes.error)}
      </p>
    );
  }
  if (mutes.data.length === 0)
    return <p className={styles.empty}>Aucune parole coupée en ce moment.</p>;

  return (
    <ul className={styles.list} aria-label="Paroles coupées en cours">
      {mutes.data.map((mute) => (
        <MuteCard key={mute.id} mute={mute} />
      ))}
    </ul>
  );
}

function MuteCard({ mute }: { mute: ActiveMute }) {
  const lift = useLiftSanction();
  return (
    <li className={styles.card}>
      <p className={styles.cardHeader}>
        <strong>{mute.person.username}</strong> ({ROLE_LABELS[mute.person.role]})
      </p>
      <p className={styles.meta}>
        Parole coupée{' '}
        {mute.endsAt ? `jusqu’au ${formatDayAndTime(new Date(mute.endsAt))}` : 'sans date de fin'} ·
        par {mute.issuedBy.username ?? 'un compte supprimé'} ({ROLE_LABELS[mute.issuedBy.role]})
      </p>
      <p className={styles.reason}>« {mute.reason} »</p>
      {mute.canLift ? (
        <Button variant="secondary" loading={lift.isPending} onClick={() => lift.mutate(mute.id)}>
          Lever
        </Button>
      ) : (
        <p className={styles.meta}>Décidée par un rang égal ou supérieur au vôtre.</p>
      )}
      {lift.isError && (
        <p className={styles.error} role="alert">
          {teamErrorMessage(lift.error)}
        </p>
      )}
    </li>
  );
}
