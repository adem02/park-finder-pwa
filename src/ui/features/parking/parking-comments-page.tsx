import { useState } from 'react';
import { COMMENT_MAX_LENGTH } from '@domain/comment/comment-content';
import type { ParkingId } from '@domain/parking/parking-summary';
import type { ProblemReportTarget } from '@domain/report/problem-report';
import { BackButton } from '../../components/back-button';
import { Button } from '../../components/button';
import { Skeleton, SkeletonGroup } from '../../components/skeleton';
import { useToast } from '../../components/toast';
import { useNow } from '../../hooks/use-now';
import { useSession } from '../auth/use-session';
import { CommentItem } from './comment-item';
import { parkingErrorMessage } from './messages';
import { ProblemReportSheet } from './problem-report-sheet';
import { useParkingComments, usePostComment } from './use-parking-comments';
import { useParkingDetails } from './use-parking-details';
import styles from './comments.module.css';
import { MuteNotice } from '../moderation/mute-notice';
import { useMyModeration } from '../moderation/use-my-moderation';
import { useTeamView } from '../moderation/use-team-view';

export function ParkingCommentsPage({ parkingId }: { parkingId: ParkingId }) {
  const details = useParkingDetails(parkingId);
  const comments = useParkingComments(parkingId);
  const now = useNow();
  const session = useSession();
  const [problemTarget, setProblemTarget] = useState<ProblemReportTarget | null>(null);
  const me = session.data?.id;
  const team = useTeamView(parkingId);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <BackButton variant="plain" />
        <h1 className={styles.title}>
          Commentaires{details.data ? ` · ${details.data.name}` : ''}
        </h1>
      </header>

      <div className={styles.content}>
        {comments.isPending && (
          <SkeletonGroup label="Chargement des commentaires">
            {[0, 1, 2].map((index) => (
              <div key={index} className={styles.skeletonItem}>
                <Skeleton width="35%" height={14} />
                <Skeleton height={14} />
                <Skeleton width="70%" height={14} />
              </div>
            ))}
          </SkeletonGroup>
        )}
        {comments.isError && (
          <p className={styles.error} role="alert">
            {parkingErrorMessage(comments.error)}
          </p>
        )}
        {comments.data?.length === 0 && (
          <p className={styles.empty}>Aucun commentaire. Soyez le premier à aider la communauté.</p>
        )}
        {comments.data && comments.data.length > 0 && (
          <ul className={styles.list}>
            {comments.data.map((comment) => (
              <CommentItem
                key={comment.id}
                comment={comment}
                now={now}
                team={team.viewOf({ kind: 'comment', id: comment.id })}
                onReport={
                  me !== undefined && me !== comment.author.id
                    ? () => setProblemTarget({ kind: 'comment', parkingId, commentId: comment.id })
                    : undefined
                }
              />
            ))}
          </ul>
        )}
        {comments.hasNextPage && (
          <Button
            variant="ghost"
            loading={comments.isFetchingNextPage}
            onClick={() => void comments.fetchNextPage()}
          >
            Voir plus
          </Button>
        )}
      </div>

      <CommentComposer parkingId={parkingId} />
      <ProblemReportSheet target={problemTarget} onClose={() => setProblemTarget(null)} />
      {team.sheet}
    </main>
  );
}

function CommentComposer({ parkingId }: { parkingId: ParkingId }) {
  const { activeMute } = useMyModeration();
  if (activeMute) {
    return (
      <div className={styles.composer}>
        <MuteNotice mute={activeMute} />
      </div>
    );
  }
  return <CommentForm parkingId={parkingId} />;
}

function CommentForm({ parkingId }: { parkingId: ParkingId }) {
  const [content, setContent] = useState('');
  const post = usePostComment(parkingId);
  const showToast = useToast();
  const length = content.trim().length;
  const isOver = length > COMMENT_MAX_LENGTH;

  return (
    <form
      className={styles.composer}
      onSubmit={(event) => {
        event.preventDefault();
        post.mutate(content, {
          onSuccess: () => {
            setContent('');
            showToast('Commentaire publié.');
          },
        });
      }}
    >
      <div className={styles.composerRow}>
        <textarea
          id="comment-content"
          className={styles.textarea}
          aria-label="Votre commentaire"
          placeholder="Partagez une info utile (accès, affluence…)"
          rows={1}
          value={content}
          onChange={(event) => setContent(event.target.value)}
        />
        <Button type="submit" loading={post.isPending} disabled={length === 0 || isOver}>
          Publier
        </Button>
      </div>
      {post.isError && (
        <p className={styles.error} role="alert">
          {parkingErrorMessage(post.error)}
        </p>
      )}
      {length > COMMENT_MAX_LENGTH - 100 && (
        <p className={`${styles.counter} ${isOver ? styles.counterOver : ''}`}>
          {length} / {COMMENT_MAX_LENGTH}
        </p>
      )}
    </form>
  );
}
