import { CONTENT_ITEM_PROBLEM_REASONS, PARKING_PROBLEM_REASONS } from '../report/problem-report';
import { DomainError } from '../shared/domain-error';
import { err, ok, type Result } from '../shared/result';
import type { ModerationReason, TeamAccess, TeamRole } from './moderation';

/**
 * Ce que l'équipe voit et peut faire (PR 10a). Les droits (`canModerate`, `canUndo`,
 * `canSanctionAuthor`, `canLift`) viennent de l'API : la PWA ne recalcule jamais le rang ni la
 * règle 10, elle montre seulement les boutons que l'API accepterait (decisions.md, PR 10a).
 */
export type ModeratedKind = 'parking' | 'comment' | 'photo';

export interface ModeratedTarget {
  readonly kind: ModeratedKind;
  /** L'id du parking, du commentaire ou de la photo. */
  readonly id: string;
}

export interface TeamPerson {
  readonly id: string;
  readonly username: string;
  readonly role: TeamRole;
}

export interface PendingReportView {
  readonly id: string;
  readonly reason: ModerationReason | 'downvoted';
  readonly details: string | null;
  /** ISO 8601. */
  readonly reportedAt: string;
  readonly reporter: { readonly id: string; readonly username: string; readonly isSystem: boolean };
}

export interface TeamDecision {
  readonly state: 'hidden' | 'to_verify';
  readonly reason: ModerationReason;
  readonly note: string | null;
  /** ISO 8601. */
  readonly decidedAt: string;
  /** Avec le rang qu'il avait en décidant (règle 10). */
  readonly decidedBy: {
    readonly id: string;
    readonly username: string | null;
    readonly role: TeamRole;
  };
}

/** Un contenu d'une fiche (le parking, un commentaire, une photo) vu par l'équipe. */
export interface ModeratedItem {
  readonly kind: ModeratedKind;
  readonly id: string;
  readonly author: TeamPerson;
  readonly decision: TeamDecision | null;
  readonly pendingReports: readonly PendingReportView[];
  readonly canModerate: boolean;
  readonly canUndo: boolean;
  readonly canSanctionAuthor: boolean;
}

export interface ParkingModerationSnapshot {
  readonly parking: ModeratedItem;
  readonly comments: readonly ModeratedItem[];
  readonly photos: readonly ModeratedItem[];
}

/** La fiche d'un parking vue par l'équipe : à superposer à la fiche publique. */
export class ParkingModeration {
  private constructor(private readonly snapshot: ParkingModerationSnapshot) {}

  static fromSnapshot(snapshot: ParkingModerationSnapshot): ParkingModeration {
    return new ParkingModeration(snapshot);
  }

  get parking(): ModeratedItem {
    return this.snapshot.parking;
  }

  comment(id: string): ModeratedItem | null {
    return this.snapshot.comments.find((item) => item.id === id) ?? null;
  }

  photo(id: string): ModeratedItem | null {
    return this.snapshot.photos.find((item) => item.id === id) ?? null;
  }

  toSnapshot(): ParkingModerationSnapshot {
    return this.snapshot;
  }
}

/** Ce qu'on peut proposer sur un contenu : il y a au moins une action, ou des signalements à lire. */
export const hasTeamActions = (item: ModeratedItem): boolean =>
  item.pendingReports.length > 0 ||
  (item.canModerate && item.decision === null) ||
  item.canUndo ||
  item.canSanctionAuthor;

// --- Décision (masquer, « à vérifier ») ---------------------------------------------------------

/** La note qui accompagne un motif : 500 caractères au plus, obligatoire pour « autre ». */
export const MODERATION_NOTE_MAX_LENGTH = 500;

export class InvalidModerationDecisionError extends DomainError {
  readonly kind = 'InvalidModerationDecision';

  constructor(readonly reason: 'reason-not-allowed' | 'note-required' | 'note-too-long') {
    super(
      reason === 'reason-not-allowed'
        ? 'Ce motif ne correspond pas à ce contenu.'
        : reason === 'note-required'
          ? 'Une note est nécessaire avec « autre ».'
          : `La note dépasse ${MODERATION_NOTE_MAX_LENGTH} caractères.`,
    );
  }
}

/** Une décision prête à envoyer : motif de la liste du type de contenu, note facultative. */
export class ModerationDecisionDraft {
  private constructor(
    readonly reason: ModerationReason,
    readonly note: string | null,
  ) {}

  /** Mêmes listes que les signalements (decisions.md, PR 7). */
  static reasonsFor(kind: ModeratedKind): readonly ModerationReason[] {
    return kind === 'parking' ? PARKING_PROBLEM_REASONS : CONTENT_ITEM_PROBLEM_REASONS;
  }

  static create(input: {
    kind: ModeratedKind;
    reason: ModerationReason;
    note?: string;
  }): Result<ModerationDecisionDraft, InvalidModerationDecisionError> {
    if (!ModerationDecisionDraft.reasonsFor(input.kind).includes(input.reason)) {
      return err(new InvalidModerationDecisionError('reason-not-allowed'));
    }
    const note = input.note?.trim() ?? '';
    if (note.length > MODERATION_NOTE_MAX_LENGTH) {
      return err(new InvalidModerationDecisionError('note-too-long'));
    }
    if (input.reason === 'other' && note.length === 0) {
      return err(new InvalidModerationDecisionError('note-required'));
    }
    return ok(new ModerationDecisionDraft(input.reason, note.length > 0 ? note : null));
  }
}

// --- Sanctions ----------------------------------------------------------------------------------

export const MUTE_DURATIONS = ['24h', '7d', '30d', 'indefinite'] as const;
export type MuteDuration = (typeof MUTE_DURATIONS)[number];

/**
 * Indication d'affichage seulement (durées barrées dans la feuille) : reflet des plafonds de
 * l'API (`MAX_MUTE_HOURS`). L'API tranche ; une durée au-delà du rang y est refusée (403).
 */
export const MUTE_DURATIONS_BY_ROLE: Record<TeamRole, readonly MuteDuration[]> = {
  user: [],
  moderator: ['24h', '7d'],
  admin: ['24h', '7d', '30d'],
  super_admin: MUTE_DURATIONS,
};

/**
 * Les durées que la feuille propose : le plafond du rang, ou toutes avec `sanctions.long` (le
 * super-admin d'office, un admin par capacité). Indication seulement : l'API tranche.
 */
export const allowedMuteDurations = (access: TeamAccess): readonly MuteDuration[] =>
  access.can('sanctions.long') ? MUTE_DURATIONS : MUTE_DURATIONS_BY_ROLE[access.role];

export const SANCTION_REASON_MAX_LENGTH = 500;

export class InvalidSanctionError extends DomainError {
  readonly kind = 'InvalidSanction';

  constructor() {
    super(`Un motif est nécessaire, ${SANCTION_REASON_MAX_LENGTH} caractères au plus.`);
  }
}

/** Une sanction prête à envoyer : avertir, ou couper la parole pour une durée. */
export class SanctionDraft {
  private constructor(
    readonly type: 'warning' | 'mute',
    readonly reason: string,
    readonly duration: MuteDuration | null,
  ) {}

  static create(
    input:
      | { type: 'warning'; reason: string }
      | { type: 'mute'; reason: string; duration: MuteDuration },
  ): Result<SanctionDraft, InvalidSanctionError> {
    const reason = input.reason.trim();
    if (reason.length === 0 || reason.length > SANCTION_REASON_MAX_LENGTH) {
      return err(new InvalidSanctionError());
    }
    return ok(new SanctionDraft(input.type, reason, input.type === 'mute' ? input.duration : null));
  }
}

export interface SanctionHistoryItem {
  readonly id: string;
  readonly type: 'warning' | 'mute';
  readonly reason: string;
  /** ISO 8601. */
  readonly startsAt: string;
  readonly endsAt: string | null;
  readonly inForce: boolean;
  readonly issuedBy: {
    readonly id: string;
    readonly username: string | null;
    readonly role: TeamRole;
  };
  readonly lifted: { readonly at: string; readonly reason: string | null } | null;
}

export interface ActiveMute {
  readonly id: string;
  readonly person: TeamPerson;
  readonly reason: string;
  readonly startsAt: string;
  readonly endsAt: string | null;
  readonly issuedBy: {
    readonly id: string;
    readonly username: string | null;
    readonly role: TeamRole;
  };
  readonly canLift: boolean;
}

// --- File des signalements ----------------------------------------------------------------------

export interface QueueItem {
  readonly target: {
    readonly kind: ModeratedKind;
    readonly parkingId: string;
    readonly parkingName: string;
    readonly commentId: string | null;
    readonly commentContent: string | null;
    readonly photoId: string | null;
    readonly photoUrl: string | null;
  };
  readonly author: TeamPerson;
  /** `read_only` : contenu d'un super-admin vu par un super-admin, sans action. */
  readonly access: 'actionable' | 'read_only';
  readonly reports: readonly PendingReportView[];
  /** ISO 8601. */
  readonly oldestReportedAt: string;
}

export interface QueuePage {
  readonly items: readonly QueueItem[];
  readonly nextCursor: string | null;
}

/** La cible d'une carte de la file, pour agir dessus comme depuis la fiche. */
export const targetOfQueueItem = ({ target }: QueueItem): ModeratedTarget => ({
  kind: target.kind,
  id:
    target.kind === 'comment'
      ? (target.commentId ?? '')
      : target.kind === 'photo'
        ? (target.photoId ?? '')
        : target.parkingId,
});
