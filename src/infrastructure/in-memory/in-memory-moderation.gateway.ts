import {
  ConflictError,
  NotFoundError,
  type GatewayError,
} from '@application/errors/gateway.errors';
import type { ModerationGateway } from '@application/ports/moderation.gateway';
import type { Clock } from '@application/ports/clock.port';
import { Comment } from '@domain/comment/comment';
import type { LogAction, ModerationLogEntry, ModerationLogPage } from '@domain/moderation/log';
import type { ContentModeration, TeamRole } from '@domain/moderation/moderation';
import {
  ParkingModeration,
  type ActiveMute,
  type ModeratedItem,
  type ModeratedTarget,
  type ModerationDecisionDraft,
  type QueueItem,
  type QueuePage,
  type SanctionDraft,
  type SanctionHistoryItem,
  type TeamDecision,
} from '@domain/moderation/team';
import { err, ok, type Result } from '@domain/shared/result';
import type { Author } from '@domain/user/author';
import {
  DEMO_USER,
  type DemoParkingRecord,
  type InMemoryParkingStore,
} from './in-memory-parking.store';

const RANK: Record<TeamRole, number> = { user: 0, moderator: 1, admin: 2, super_admin: 3 };
const HOURS: Record<string, number | null> = { '24h': 24, '7d': 168, '30d': 720, indefinite: null };
const APPLIED: Record<ModeratedTarget['kind'], LogAction> = {
  comment: 'comment.hidden',
  photo: 'photo.hidden',
  parking: 'parking.flagged',
};
const UNDONE: Record<ModeratedTarget['kind'], LogAction> = {
  comment: 'comment.restored',
  photo: 'photo.restored',
  parking: 'parking.unflagged',
};

/**
 * Reproduit les routes /moderation pour la démo et les tests : DEMO_USER a le rôle réglé dans le
 * store, les autres auteurs sont des utilisateurs. Mêmes règles que l'API (rang, règle 10).
 */
export class InMemoryModerationGateway implements ModerationGateway {
  private sequence = 0;

  constructor(
    private readonly store: InMemoryParkingStore,
    private readonly clock: Clock,
  ) {}

  private get role(): TeamRole {
    return this.store.teamAccess.role;
  }

  private roleOf(author: Author): TeamRole {
    return author.id === DEMO_USER.id ? this.role : 'user';
  }

  private item(
    kind: ModeratedItem['kind'],
    id: string,
    key: string,
    author: Author,
    record: DemoParkingRecord,
  ): ModeratedItem {
    const authorRole = this.roleOf(author);
    const canModerate = author.id !== DEMO_USER.id && RANK[this.role] > RANK[authorRole];
    const decision = record.teamDecisions?.[key] ?? null;
    return {
      kind,
      id,
      author: { id: author.id, username: author.username, role: authorRole },
      decision,
      pendingReports: canModerate ? (record.pendingReports?.[key] ?? []) : [],
      canModerate,
      canUndo:
        decision !== null &&
        (decision.decidedBy.id === DEMO_USER.id || RANK[this.role] > RANK[decision.decidedBy.role]),
      canSanctionAuthor: canModerate,
    };
  }

  getParking(parkingId: string): Promise<Result<ParkingModeration, GatewayError>> {
    const record = this.store.find(parkingId);
    if (!record) return Promise.resolve(err(new NotFoundError()));
    return Promise.resolve(
      ok(
        ParkingModeration.fromSnapshot({
          parking: this.item('parking', record.id, 'parking', record.addedBy, record),
          comments: record.comments.map((comment) =>
            this.item('comment', comment.id, `comment:${comment.id}`, comment.author, record),
          ),
          photos: record.photos.map((url) =>
            this.item(
              'photo',
              url,
              `photo:${url}`,
              record.myPhotos?.includes(url) ? DEMO_USER : record.addedBy,
              record,
            ),
          ),
        }),
      ),
    );
  }

  listReports(): Promise<Result<QueuePage, GatewayError>> {
    const items: QueueItem[] = this.store.all().flatMap((record) =>
      Object.entries(record.pendingReports ?? {}).flatMap(([key, reports]): QueueItem[] => {
        if (reports.length === 0) return [];
        const [kind, id] =
          key === 'parking' ? ['parking', record.id] : (key.split(/:(.*)/s) as [string, string]);
        const comment = kind === 'comment' ? record.comments.find((c) => c.id === id) : undefined;
        const author = comment?.author ?? record.addedBy;
        if (author.id === DEMO_USER.id || RANK[this.role] <= RANK[this.roleOf(author)]) return [];
        return [
          {
            target: {
              kind: kind as QueueItem['target']['kind'],
              parkingId: record.id,
              parkingName: record.name,
              commentId: kind === 'comment' ? id : null,
              commentContent: comment?.content ?? null,
              photoId: kind === 'photo' ? id : null,
              photoUrl: kind === 'photo' ? id : null,
            },
            author: { id: author.id, username: author.username, role: this.roleOf(author) },
            access: 'actionable',
            reports,
            oldestReportedAt: reports[0]?.reportedAt ?? this.clock.now().toISOString(),
          },
        ];
      }),
    );
    items.sort((a, b) => a.oldestReportedAt.localeCompare(b.oldestReportedAt));
    return Promise.resolve(ok({ items, nextCursor: null }));
  }

  dismissReports(reportIds: readonly string[]): Promise<Result<void, GatewayError>> {
    for (const record of this.store.all()) {
      if (!record.pendingReports) continue;
      for (const [key, reports] of Object.entries(record.pendingReports)) {
        const count = reports.filter((report) => reportIds.includes(report.id)).length;
        if (count === 0) continue;
        const [kind, id] =
          key === 'parking' ? ['parking', record.id] : (key.split(/:(.*)/s) as [string, string]);
        this.recordLog('reports.dismissed', this.contentTarget(record, kind, id), null, {
          count: String(count),
        });
      }
      const pendingReports = Object.fromEntries(
        Object.entries(record.pendingReports).map(([key, reports]) => [
          key,
          reports.filter((report) => !reportIds.includes(report.id)),
        ]),
      );
      this.store.update(record.id, { pendingReports });
    }
    return Promise.resolve(ok(undefined));
  }

  applyDecision(
    target: ModeratedTarget,
    draft: ModerationDecisionDraft,
  ): Promise<Result<void, GatewayError>> {
    const found = this.locate(target);
    if (!found) return Promise.resolve(err(new NotFoundError()));
    const { record, key } = found;
    if (record.teamDecisions?.[key]) return Promise.resolve(ok(undefined));

    const now = this.clock.now().toISOString();
    const decision: TeamDecision = {
      state: target.kind === 'parking' ? 'to_verify' : 'hidden',
      reason: draft.reason,
      note: draft.note,
      decidedAt: now,
      decidedBy: { id: DEMO_USER.id, username: DEMO_USER.username, role: this.role },
    };
    const moderation = { reason: draft.reason, note: draft.note };
    this.recordLog(
      APPLIED[target.kind],
      this.contentTarget(record, target.kind, target.id),
      draft.note,
      {
        reasonCode: draft.reason,
        closedReports: String(record.pendingReports?.[key]?.length ?? 0),
      },
    );
    this.store.update(record.id, {
      teamDecisions: { ...record.teamDecisions, [key]: decision },
      pendingReports: { ...record.pendingReports, [key]: [] },
      ...(target.kind === 'comment' && {
        comments: this.withCommentModeration(record, target.id, moderation),
      }),
      ...(target.kind === 'photo' && {
        photoModeration: { ...record.photoModeration, [target.id]: moderation },
      }),
      ...(target.kind === 'parking' && { verification: { ...moderation, since: now } }),
    });
    return Promise.resolve(ok(undefined));
  }

  undoDecision(target: ModeratedTarget): Promise<Result<void, GatewayError>> {
    const found = this.locate(target);
    if (!found) return Promise.resolve(err(new NotFoundError()));
    const { record, key } = found;
    const without = <T>(map: Readonly<Record<string, T>> | undefined, removed: string) =>
      Object.fromEntries(Object.entries(map ?? {}).filter(([entry]) => entry !== removed));
    const teamDecisions = without(record.teamDecisions, key);
    this.recordLog(
      UNDONE[target.kind],
      this.contentTarget(record, target.kind, target.id),
      null,
      {},
    );
    const photoModeration = without(record.photoModeration, target.id);
    this.store.update(record.id, {
      teamDecisions,
      ...(target.kind === 'comment' && {
        comments: this.withCommentModeration(record, target.id, null),
      }),
      ...(target.kind === 'photo' && { photoModeration }),
      ...(target.kind === 'parking' && { verification: null }),
    });
    return Promise.resolve(ok(undefined));
  }

  sanction(userId: string, draft: SanctionDraft): Promise<Result<{ id: string }, GatewayError>> {
    const now = this.clock.now();
    const existing = this.store.sanctionsOf(userId);
    if (draft.type === 'mute' && existing.some((s) => s.type === 'mute' && this.inForce(s, now))) {
      return Promise.resolve(err(new ConflictError('Déjà muet', 'AlreadyMutedException')));
    }
    const hours = draft.duration ? HOURS[draft.duration] : null;
    const sanction: SanctionHistoryItem = {
      id: `sanction-${(this.sequence += 1)}`,
      type: draft.type,
      reason: draft.reason,
      startsAt: now.toISOString(),
      endsAt:
        draft.type === 'mute' && hours !== null
          ? new Date(now.getTime() + (hours ?? 0) * 3_600_000).toISOString()
          : null,
      inForce: true,
      issuedBy: { id: DEMO_USER.id, username: DEMO_USER.username, role: this.role },
      lifted: null,
    };
    this.store.setSanctionsOf(userId, [sanction, ...existing]);
    this.recordLog(
      draft.type === 'mute' ? 'user.muted' : 'user.warned',
      this.personTarget(userId),
      draft.reason,
      { sanctionId: sanction.id, endsAt: sanction.endsAt ?? 'none' },
    );
    return Promise.resolve(ok({ id: sanction.id }));
  }

  liftSanction(sanctionId: string): Promise<Result<void, GatewayError>> {
    const found = this.store.allSanctions().find(({ sanction }) => sanction.id === sanctionId);
    if (!found) return Promise.resolve(err(new NotFoundError()));
    this.recordLog('sanction.lifted', this.personTarget(found.userId), null, {
      sanctionId: sanctionId,
    });
    this.store.setSanctionsOf(
      found.userId,
      this.store
        .sanctionsOf(found.userId)
        .map((s) =>
          s.id === sanctionId
            ? { ...s, inForce: false, lifted: { at: this.clock.now().toISOString(), reason: null } }
            : s,
        ),
    );
    return Promise.resolve(ok(undefined));
  }

  userSanctions(userId: string): Promise<Result<SanctionHistoryItem[], GatewayError>> {
    return Promise.resolve(ok(this.store.sanctionsOf(userId)));
  }

  activeMutes(): Promise<Result<ActiveMute[], GatewayError>> {
    const now = this.clock.now();
    return Promise.resolve(
      ok(
        this.store
          .allSanctions()
          .filter(({ sanction }) => sanction.type === 'mute' && this.inForce(sanction, now))
          .map(({ userId, sanction }) => ({
            id: sanction.id,
            person: { id: userId, username: this.usernameOf(userId), role: 'user' as const },
            reason: sanction.reason,
            startsAt: sanction.startsAt,
            endsAt: sanction.endsAt,
            issuedBy: sanction.issuedBy,
            canLift:
              sanction.issuedBy.id === DEMO_USER.id ||
              RANK[this.role] > RANK[sanction.issuedBy.role],
          })),
      ),
    );
  }

  /** Même portée que l'API : le modérateur lit ses entrées, l'admin et le super-admin tout. */
  listLog(filters: {
    person: string | null;
    action: LogAction | null;
  }): Promise<Result<ModerationLogPage, GatewayError>> {
    const items = this.store
      .logEntries()
      .filter((entry) => this.role !== 'moderator' || entry.actor.id === DEMO_USER.id)
      .filter(
        (entry) =>
          filters.person === null ||
          entry.actor.id === filters.person ||
          (entry.target.type === 'user' && entry.target.id === filters.person),
      )
      .filter((entry) => filters.action === null || entry.action === filters.action);
    return Promise.resolve(ok({ items, nextCursor: null }));
  }

  private recordLog(
    action: LogAction,
    target: ModerationLogEntry['target'],
    reason: string | null,
    details: Record<string, string>,
  ): void {
    this.store.appendLog({
      id: `log-${(this.sequence += 1)}`,
      action,
      actor: { id: DEMO_USER.id, username: DEMO_USER.username, role: this.role },
      target,
      reason,
      details,
      createdAt: this.clock.now().toISOString(),
    });
  }

  private contentTarget(
    record: DemoParkingRecord,
    kind: string,
    id: string,
  ): ModerationLogEntry['target'] {
    return {
      type: kind as ModeratedTarget['kind'],
      id,
      username: null,
      parkingId: record.id,
      parkingName: record.name,
    };
  }

  private personTarget(userId: string): ModerationLogEntry['target'] {
    return {
      type: 'user',
      id: userId,
      username: this.usernameOf(userId),
      parkingId: null,
      parkingName: null,
    };
  }

  private inForce(sanction: SanctionHistoryItem, now: Date): boolean {
    return (
      sanction.lifted === null && (sanction.endsAt === null || new Date(sanction.endsAt) > now)
    );
  }

  private usernameOf(userId: string): string {
    for (const record of this.store.all()) {
      if (record.addedBy.id === userId) return record.addedBy.username;
      const comment = record.comments.find((c) => c.author.id === userId);
      if (comment) return comment.author.username;
    }
    return userId;
  }

  private locate(target: ModeratedTarget): { record: DemoParkingRecord; key: string } | null {
    for (const record of this.store.all()) {
      if (target.kind === 'parking' && record.id === target.id) return { record, key: 'parking' };
      if (target.kind === 'comment' && record.comments.some((c) => c.id === target.id)) {
        return { record, key: `comment:${target.id}` };
      }
      if (target.kind === 'photo' && record.photos.includes(target.id)) {
        return { record, key: `photo:${target.id}` };
      }
    }
    return null;
  }

  private withCommentModeration(
    record: DemoParkingRecord,
    commentId: string,
    moderation: ContentModeration | null,
  ): Comment[] {
    return record.comments.map((comment) =>
      comment.id === commentId
        ? Comment.create({
            id: comment.id,
            content: comment.content,
            author: comment.author,
            createdAt: comment.createdAt,
            moderation,
          })
        : comment,
    );
  }
}
