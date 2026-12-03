import type { ContentModeration } from '../moderation/moderation';
import { Author, type AuthorSnapshot } from '../user/author';

export interface CommentSnapshot {
  readonly id: string;
  readonly content: string;
  readonly author: AuthorSnapshot;
  readonly createdAt: string;
  /** Masqué par l'équipe : seuls l'auteur et l'équipe le reçoivent. Absent ou null : visible. */
  readonly moderation?: ContentModeration | null;
}

export class Comment {
  private constructor(
    readonly id: string,
    readonly content: string,
    readonly author: Author,
    readonly createdAt: Date,
    readonly moderation: ContentModeration | null = null,
  ) {}

  static create(props: {
    id: string;
    content: string;
    author: Author;
    createdAt: Date;
    moderation?: ContentModeration | null;
  }): Comment {
    return new Comment(
      props.id,
      props.content,
      props.author,
      props.createdAt,
      props.moderation ?? null,
    );
  }

  /** Masqué par la modération (on ne le reçoit que si on en est l'auteur, ou de l'équipe). */
  isHidden(): boolean {
    return this.moderation !== null;
  }

  static fromSnapshot(snapshot: CommentSnapshot): Comment {
    return new Comment(
      snapshot.id,
      snapshot.content,
      Author.fromSnapshot(snapshot.author),
      new Date(snapshot.createdAt),
      snapshot.moderation ?? null,
    );
  }

  toSnapshot(): CommentSnapshot {
    return {
      id: this.id,
      content: this.content,
      author: this.author.toSnapshot(),
      createdAt: this.createdAt.toISOString(),
      moderation: this.moderation,
    };
  }
}

/** Une page de commentaires, du plus récent au plus ancien. */
export interface CommentPage {
  readonly items: readonly Comment[];
  readonly nextCursor: string | null;
}
