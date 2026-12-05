import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { NotFoundError } from '@application/errors/gateway.errors';
import type { ParkingId } from '@domain/parking/parking-summary';
import type { ProblemReportTarget } from '@domain/report/problem-report';
import { useUseCases } from '../../app/container-context';
import { AvailabilityBadge } from '../../components/availability-badge';
import { BackButton } from '../../components/back-button';
import { Button } from '../../components/button';
import { Skeleton, SkeletonGroup } from '../../components/skeleton';
import {
  ChatIcon,
  CheckBadgeIcon,
  ChevronRightIcon,
  FlagIcon,
  NavigateIcon,
  ShieldIcon,
} from '../../components/icons';
import { useToast } from '../../components/toast';
import { formatDistance } from '../../format/format-distance';
import { useNow } from '../../hooks/use-now';
import { useSession } from '../auth/use-session';
import { useUserLocation } from '../location/use-user-location';
import { AddPhotos } from './add-photos';
import { CommentItem } from './comment-item';
import { DeleteParking } from './delete-parking';
import { DirectionsSheet } from './directions-sheet';
import { parkingErrorMessage } from './messages';
import { PhotosCarousel } from './photos-carousel';
import { ProblemReportSheet } from './problem-report-sheet';
import { ReportSheet } from './report-sheet';
import { useParkingDetails } from './use-parking-details';
import { useReportAvailability } from './use-report-availability';
import { useToggleVote } from './use-toggle-vote';
import { VoteButtons } from './vote-buttons';
import commentStyles from './comments.module.css';
import problemStyles from './problem-report.module.css';
import styles from './parking-details-page.module.css';
import { useHoldThemeSwitch } from '../../theme/theme-provider';
import { VerificationBanner } from '../moderation/moderation-labels';
import { ReportedPill, TeamDecisionNotice } from '../moderation/team-sheets';
import { weeklySchedule } from '@domain/parking/free-conditions';
import { useTheme } from '../../theme/theme-provider';
import { FreeNow } from './free-now/free-now';
import { PARKING_KIND_LABELS } from './parking-kind-labels';
import { useTeamView, type TeamContentView } from '../moderation/use-team-view';

export function ParkingDetailsPage({ parkingId }: { parkingId: ParkingId }) {
  const { getDirections } = useUseCases();
  // Pas de bascule Soleil / Lune pendant qu'on lit une fiche (docs/specs/2026-12-05-fondations-design.md).
  useHoldThemeSwitch();
  const details = useParkingDetails(parkingId);
  const location = useUserLocation();
  const now = useNow();
  const { preferences } = useTheme();
  const showToast = useToast();
  const toggleVote = useToggleVote();
  const report = useReportAvailability();
  const session = useSession();
  const [sheet, setSheet] = useState<'report' | 'directions' | null>(null);
  const [problemTarget, setProblemTarget] = useState<ProblemReportTarget | null>(null);
  const team = useTeamView(parkingId);

  const parking = details.data;
  const directions = useMemo(
    () =>
      parking
        ? getDirections.execute({ destination: parking.coordinates, label: parking.name })
        : [],
    [getDirections, parking],
  );

  if (details.isPending) {
    return (
      <main className={styles.page}>
        <div className={styles.headerBar}>
          <BackButton />
        </div>
        <SkeletonGroup label="Chargement du parking">
          <Skeleton height={200} radius="none" />
          <div className={styles.body}>
            <Skeleton width="70%" height={24} />
            <Skeleton width="45%" height={16} />
            <Skeleton height={56} radius="md" />
            <Skeleton height={96} radius="md" />
          </div>
        </SkeletonGroup>
      </main>
    );
  }

  if (!parking) {
    const isMissing = details.error instanceof NotFoundError;
    return (
      <main className={styles.state}>
        <h1 className={styles.stateTitle}>
          {isMissing ? 'Parking introuvable' : 'Chargement impossible'}
        </h1>
        <p className={styles.stateText}>
          {details.error ? parkingErrorMessage(details.error) : 'Une erreur est survenue.'}
        </p>
        {isMissing ? (
          <Link to="/" className={styles.stateLink}>
            Retour à la carte
          </Link>
        ) : (
          <Button onClick={() => void details.refetch()}>Réessayer</Button>
        )}
      </main>
    );
  }

  // « Signaler un problème » : jamais sur son propre contenu (docs/moderation-domain.md, section 6).
  const me = session.data?.id;
  const isOthers = (authorId: string) => me !== undefined && me !== authorId;

  const parkingTeam = team.viewOf({ kind: 'parking', id: parking.id });
  const schedule = weeklySchedule(parking.freeConditions);

  const distance =
    location.data?.source === 'device'
      ? location.data.position.distanceTo(parking.coordinates)
      : null;

  const submitReport = (spots: number) => {
    report.mutate(
      { parking, spots },
      {
        onSuccess: () => {
          setSheet(null);
          showToast('Merci ! Signalement enregistré (+5 points).');
        },
        onError: (error) => showToast(parkingErrorMessage(error), 'error'),
      },
    );
  };

  return (
    <main className={styles.page}>
      <div className={styles.headerBar}>
        <BackButton />
      </div>

      <PhotosCarousel
        parkingId={parking.id}
        photos={parking.photos}
        name={parking.name}
        onReport={
          me === undefined
            ? undefined
            : (photoId) => setProblemTarget({ kind: 'photo', parkingId: parking.id, photoId })
        }
        teamViewOf={(photoId) => team.viewOf({ kind: 'photo', id: photoId })}
      />

      <div className={styles.body}>
        <AddPhotos parking={parking} />

        <header className={styles.titleBlock}>
          <h1 className={styles.title}>{parking.name}</h1>
          <div className={styles.tags}>
            {parking.isVerified() && (
              <span className={styles.verified}>
                <CheckBadgeIcon />
                Vérifié
              </span>
            )}
            {distance !== null && <span className={styles.tag}>à {formatDistance(distance)}</span>}
            <span className={styles.tag}>{PARKING_KIND_LABELS[parking.kind]}</span>
          </div>
          <p className={styles.meta}>
            {parking.totalSpots} place{parking.totalSpots > 1 ? 's' : ''} au total · ajouté par{' '}
            {parking.addedBy.username}
          </p>
        </header>

        <section className={styles.card} aria-labelledby="free-title">
          <h2 id="free-title" className={styles.cardTitle}>
            Gratuité
          </h2>
          <FreeNow
            conditions={parking.freeConditions}
            now={now}
            schema={preferences.freeSchema}
            size="large"
          />
          {schedule.length > 0 && (
            <ul className={styles.week} aria-label="Horaires gratuits">
              {schedule.map((line) => (
                <li key={line.days} className={styles.weekLine}>
                  <span className={styles.weekDays}>{line.days}</span>
                  <span>{line.hours}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {parking.verification && <VerificationBanner verification={parking.verification} />}
        {parkingTeam && <ParkingTeamBar view={parkingTeam} />}

        <section className={styles.card} aria-labelledby="availability-title">
          <h2 id="availability-title" className={styles.cardTitle}>
            Disponibilité
          </h2>
          <AvailabilityBadge
            availability={parking.availability}
            totalSpots={parking.totalSpots}
            now={now}
          />
          <Button
            variant="secondary"
            block
            icon={<FlagIcon width={18} height={18} />}
            onClick={() => setSheet('report')}
          >
            Signaler la disponibilité
          </Button>
        </section>

        <section className={styles.card} aria-labelledby="votes-title">
          <h2 id="votes-title" className={styles.cardTitle}>
            Ce parking est-il fiable ?
          </h2>
          <VoteButtons
            votes={parking.votes}
            disabled={toggleVote.isPending}
            onToggle={(type) => toggleVote.mutate({ parking, type })}
          />
        </section>

        <section className={styles.section} aria-labelledby="comments-title">
          <div className={styles.sectionHeader}>
            <h2 id="comments-title" className={styles.cardTitle}>
              Derniers commentaires
            </h2>
            <Link
              to="/parking/$parkingId/comments"
              params={{ parkingId: parking.id }}
              className={styles.seeAll}
            >
              {parking.recentComments.length > 0 ? 'Tout voir' : 'Écrire'}
              <ChevronRightIcon width={16} height={16} />
            </Link>
          </div>
          {parking.recentComments.length > 0 ? (
            <ul className={commentStyles.list}>
              {parking.recentComments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  now={now}
                  team={team.viewOf({ kind: 'comment', id: comment.id })}
                  onReport={
                    isOthers(comment.author.id)
                      ? () =>
                          setProblemTarget({
                            kind: 'comment',
                            parkingId: parking.id,
                            commentId: comment.id,
                          })
                      : undefined
                  }
                />
              ))}
            </ul>
          ) : (
            <p className={commentStyles.empty}>
              <ChatIcon width={16} height={16} /> Aucun commentaire pour l’instant.
            </p>
          )}
        </section>

        {me === parking.addedBy.id && <DeleteParking parkingId={parking.id} />}
        {isOthers(parking.addedBy.id) && !parkingTeam?.onOpen && (
          <button
            type="button"
            className={problemStyles.reportLink}
            onClick={() => setProblemTarget({ kind: 'parking', parkingId: parking.id })}
          >
            <FlagIcon width={14} height={14} />
            Signaler un problème
          </button>
        )}
      </div>

      <footer className={styles.footer}>
        <Button
          block
          icon={<NavigateIcon width={20} height={20} />}
          onClick={() => setSheet('directions')}
        >
          Y aller
        </Button>
      </footer>

      <ReportSheet
        open={sheet === 'report'}
        parking={parking}
        now={now}
        submitting={report.isPending}
        onClose={() => setSheet(null)}
        onSubmit={submitReport}
      />
      <ProblemReportSheet target={problemTarget} onClose={() => setProblemTarget(null)} />
      {team.sheet}
      <DirectionsSheet
        open={sheet === 'directions'}
        links={directions}
        onClose={() => setSheet(null)}
      />
    </main>
  );
}

/** Ce que l'équipe voit du parking lui-même : signalements, décision, et le menu « Modérer ». */
function ParkingTeamBar({ view }: { view: TeamContentView }) {
  const { item, onOpen } = view;
  return (
    <div className={styles.teamBar} aria-label="Modération du parking">
      <ShieldIcon width={16} height={16} />
      <span>Équipe</span>
      <ReportedPill count={item.pendingReports.length} />
      {item.decision && <TeamDecisionNotice item={item} />}
      {onOpen ? (
        <Button variant="secondary" onClick={onOpen}>
          Modérer
        </Button>
      ) : (
        <span>Aucune action</span>
      )}
    </div>
  );
}
