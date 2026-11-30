import type { Comment } from '@domain/comment/comment';
import { Avatar } from '../../components/avatar';
import { IconButton } from '../../components/icon-button';
import { FlagIcon } from '../../components/icons';
import { formatTimeAgo } from '../../format/format-time-ago';
import styles from './comments.module.css';
import { HiddenNotice } from '../moderation/moderation-labels';

interface CommentItemProps {
  comment: Comment;
  now: Date;
  /** Absent : pas de drapeau (son propre commentaire). La page décide. */
  onReport?: () => void;
}

export function CommentItem({ comment, now, onReport }: CommentItemProps) {
  return (
    <li className={styles.comment} data-hidden={comment.isHidden() || undefined}>
      <Avatar author={comment.author} />
      <div className={styles.commentBody}>
        <p className={styles.commentMeta}>
          <strong>{comment.author.username}</strong>
          <span> · {formatTimeAgo(comment.createdAt, now)}</span>
        </p>
        <p className={styles.commentText}>{comment.content}</p>
        {comment.moderation && <HiddenNotice moderation={comment.moderation} />}
      </div>
      {onReport && (
        <IconButton
          variant="plain"
          className={styles.reportComment}
          label={`Signaler un problème avec le commentaire de ${comment.author.username}`}
          onClick={onReport}
        >
          <FlagIcon width={16} height={16} />
        </IconButton>
      )}
    </li>
  );
}
