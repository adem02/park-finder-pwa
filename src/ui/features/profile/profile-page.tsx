import { Link } from '@tanstack/react-router';
import type { CurrentUser } from '@domain/user/current-user';
import type { UserProfile } from '@domain/user/user-profile';
import { Avatar } from '../../components/avatar';
import { Button } from '../../components/button';
import { ChevronRightIcon, ShieldIcon, TrophyIcon } from '../../components/icons';
import { Skeleton, SkeletonGroup } from '../../components/skeleton';
import { formatPoints, formatRank } from '../../format/format-rank';
import { useCountUp } from '../../hooks/use-count-up';
import { useLogout } from '../auth/use-session';
import { nearbyErrorMessage } from '../search/messages';
import { formatDay } from '../../format/format-date';
import { CAPABILITY_LABELS } from '../moderation/capability-labels';
import { ModerationPanelSection } from '../moderation/moderation-panel';
import { DeleteAccount } from './delete-account';
import { EditProfile } from './edit-profile';
import { useMyProfile } from './use-profile';
import styles from './profile.module.css';
import { DisplaySettings } from './display-settings';

interface ProfilePageProps {
  /** Utilisateur de la session : l'en-tête s'affiche avant que le profil complet arrive. */
  user: CurrentUser;
}

/** Onglet « Profil » (US6, DS P8) : niveau, stats, badges, rang du mois, parkings ajoutés. */
export function ProfilePage({ user }: ProfilePageProps) {
  const profile = useMyProfile();
  const logout = useLogout();

  return (
    <main className={styles.page}>
      <header className={styles.identityCard}>
        <Avatar author={user} size={64} />
        <div className={styles.identity}>
          <h1 className={styles.username}>{user.username}</h1>
          {user.email && <p className={styles.email}>{user.email}</p>}
          {profile.data && <p className={styles.levelBadge}>Niveau {profile.data.level.level}</p>}
        </div>
        <EditProfile user={user} />
      </header>

      {profile.isPending && <ProfileSkeleton />}

      {profile.isError && (
        <p className={styles.error} role="alert">
          {nearbyErrorMessage(profile.error).replace('les parkings', 'votre profil')}{' '}
          <button type="button" className={styles.retry} onClick={() => void profile.refetch()}>
            Réessayer
          </button>
        </p>
      )}

      {profile.data && <ProfileContent profile={profile.data} />}

      <DisplaySettings />

      <Button variant="secondary" block loading={logout.isPending} onClick={() => logout.mutate()}>
        Se déconnecter
      </Button>

      <DeleteAccount />

      <Link to="/confidentialite" className={styles.legal}>
        Politique de confidentialité
      </Link>
      <Link to="/sources" className={styles.legal}>
        Sources des données
      </Link>
    </main>
  );
}

/** La forme du profil pendant le chargement : progression, 3 compteurs, rang, badges. */
function ProfileSkeleton() {
  return (
    <SkeletonGroup label="Chargement du profil">
      <div className={styles.card}>
        <Skeleton width="40%" height={20} />
        <Skeleton height={10} radius="full" />
        <Skeleton width="55%" height={14} />
      </div>
      <div className={styles.skeletonStats}>
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} height={76} radius="md" />
        ))}
      </div>
      <Skeleton height={64} radius="md" />
      <div className={styles.card}>
        <Skeleton width="30%" height={20} />
        <Skeleton height={48} radius="md" />
        <Skeleton height={48} radius="md" />
      </div>
    </SkeletonGroup>
  );
}

function ProfileContent({ profile }: { profile: UserProfile }) {
  const { level, stats, monthlyRank } = profile;

  return (
    <>
      {profile.access.hasModerationView() && (
        <Link to="/moderation" className={`${styles.card} ${styles.rankCard}`}>
          <ShieldIcon className={styles.teamIcon} width={28} height={28} />
          <span className={styles.rankText}>
            <strong>Modération</strong>
            <span className={styles.caption}>
              {profile.pendingReports
                ? `${profile.pendingReports} signalement${profile.pendingReports > 1 ? 's' : ''} en attente`
                : 'Aucun signalement en attente'}
            </span>
          </span>
          <ChevronRightIcon width={18} height={18} />
        </Link>
      )}
      {profile.access.role === 'admin' && profile.access.capabilities.length > 0 && (
        <section className={styles.card} aria-labelledby="capabilities-title">
          <h2 id="capabilities-title" className={styles.cardTitle}>
            Mes capacités
          </h2>
          <ul className={styles.capabilities}>
            {profile.access.capabilities.map((grant) => (
              <li key={grant.name}>
                {CAPABILITY_LABELS[grant.name]}{' '}
                <span className={styles.caption}>
                  {grant.expiresAt
                    ? `jusqu’au ${formatDay(new Date(grant.expiresAt))}`
                    : 'sans fin'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ModerationPanelSection panel={profile.moderation} />

      <section className={styles.card} aria-labelledby="level-title">
        <div className={styles.levelHeader}>
          <h2 id="level-title" className={styles.cardTitle}>
            Progression
          </h2>
          <span className={styles.points}>{formatPoints(level.points)}</span>
        </div>
        <div
          className={styles.levelBar}
          role="progressbar"
          aria-label={`Progression vers le niveau ${level.level + 1}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(profile.levelProgress * 100)}
        >
          <span style={{ width: `${profile.levelProgress * 100}%` }} />
        </div>
        <p className={styles.caption}>
          {level.pointsToNextLevel} point{level.pointsToNextLevel > 1 ? 's' : ''} avant le niveau{' '}
          {level.level + 1}
        </p>
      </section>

      <section aria-label="Mes contributions">
        <ul className={styles.stats}>
          <Stat label="Parkings ajoutés" value={stats.parkingsAdded} />
          <Stat label="Signalements" value={stats.reportsCount} />
          <Stat label="Votes" value={stats.votesCount} />
        </ul>
        {!profile.hasContributed() && (
          <p className={styles.caption}>
            Signalez une place libre (+5), votez (+1) ou ajoutez un parking (+20) pour gagner vos
            premiers points.
          </p>
        )}
      </section>

      <Link to="/leaderboard" className={`${styles.card} ${styles.rankCard}`}>
        <TrophyIcon className={styles.rankIcon} width={28} height={28} />
        <span className={styles.rankText}>
          {monthlyRank ? (
            <>
              <strong>{formatRank(monthlyRank.rank)} ce mois-ci</strong>
              <span className={styles.caption}>
                Top {monthlyRank.percentile} · {formatPoints(monthlyRank.monthlyPoints)}
              </span>
            </>
          ) : (
            <>
              <strong>Classement du mois</strong>
              <span className={styles.caption}>Gagnez des points pour y figurer.</span>
            </>
          )}
        </span>
        <ChevronRightIcon width={18} height={18} />
      </Link>

      <section className={styles.card} aria-labelledby="badges-title">
        <h2 id="badges-title" className={styles.cardTitle}>
          Badges
        </h2>
        {profile.badges.length > 0 ? (
          <ul className={styles.badges}>
            {profile.badges.map((badge) => (
              <li key={badge.id} className={styles.badge}>
                {badge.iconUrl ? (
                  <img src={badge.iconUrl} alt="" width={40} height={40} />
                ) : (
                  <TrophyIcon width={40} height={40} />
                )}
                <span>
                  <strong>{badge.name}</strong>
                  <span className={styles.caption}>{badge.description}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.caption}>
            Aucun badge pour l’instant. <strong>Explorer</strong> : 10 parkings ajoutés.{' '}
            <strong>Precise</strong> : 90 % de votes positifs sur vos parkings.
          </p>
        )}
      </section>

      <section className={styles.card} aria-labelledby="parkings-title">
        <h2 id="parkings-title" className={styles.cardTitle}>
          Mes parkings
        </h2>
        {profile.recentParkings.length > 0 ? (
          <ul className={styles.contributions}>
            {profile.recentParkings.map((parking) => (
              <li key={parking.id}>
                <Link
                  to="/parking/$parkingId"
                  params={{ parkingId: parking.id }}
                  className={styles.contribution}
                >
                  <span className={styles.contributionName}>{parking.name}</span>
                  <span className={styles.caption}>
                    Score {parking.score > 0 ? `+${parking.score}` : parking.score} ·{' '}
                    {parking.votesCount} vote
                    {parking.votesCount > 1 ? 's' : ''}
                  </span>
                  <ChevronRightIcon width={16} height={16} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.caption}>
            Vous n’avez pas encore ajouté de parking.{' '}
            <Link to="/add" className={styles.inlineLink}>
              En ajouter un
            </Link>
          </p>
        )}
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  const shown = useCountUp(value);
  return (
    <li className={styles.stat}>
      <span className={styles.statValue} aria-hidden="true">
        {shown}
      </span>
      <span className={styles.statLabel}>
        <span className={styles.visuallyHidden}>{value} </span>
        {label}
      </span>
    </li>
  );
}
