import type { Comment } from '@domain/comment/comment';
import { Avatar } from '../../components/avatar';
import { IconButton } from '../../components/icon-button';
import { FlagIcon, ShieldIcon } from '../../components/icons';
import { formatTimeAgo } from '../../format/format-time-ago';
import styles from './comments.module.css';
import { HiddenNotice } from '../moderation/moderation-labels';
import { ReportedPill, TeamDecisionNotice } from '../moderation/team-sheets';
import type { TeamContentView } from '../moderation/use-team-view';

interface CommentItemProps {
  comment: Comment;
  now: Date;
  /** Absent : pas de drapeau (son propre commentaire). La page décide. */
  onReport?: () => void;
  /** La vue de l'équipe sur ce commentaire (membre de l'équipe seulement). */
  team?: TeamContentView | null;
}

export function CommentItem({ comment, now, onReport, team }: CommentItemProps) {
  return (
    <li className={styles.comment} data-hidden={comment.isHidden() || undefined}>
      <Avatar author={comment.author} />
      <div className={styles.commentBody}>
        <p className={styles.commentMeta}>
          <strong>{comment.author.username}</strong>
          <span> · {formatTimeAgo(comment.createdAt, now)}</span>
          {team && (
            <>
              {' '}
              <ReportedPill count={team.item.pendingReports.length} />
            </>
          )}
        </p>
        <p className={styles.commentText}>{comment.content}</p>
        {team ? (
          <TeamDecisionNotice item={team.item} />
        ) : (
          comment.moderation && <HiddenNotice moderation={comment.moderation} />
        )}
      </div>
      {team?.onOpen ? (
        <IconButton
          variant="plain"
          className={styles.reportComment}
          label={`Modérer le commentaire de ${comment.author.username}`}
          onClick={team.onOpen}
        >
          <ShieldIcon width={16} height={16} />
        </IconButton>
      ) : (
        onReport && (
          <IconButton
            variant="plain"
            className={styles.reportComment}
            label={`Signaler un problème avec le commentaire de ${comment.author.username}`}
            onClick={onReport}
          >
            <FlagIcon width={16} height={16} />
          </IconButton>
        )
      )}
    </li>
  );
}
