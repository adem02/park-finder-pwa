import type { TeamRole } from './moderation';

/**
 * Le journal de modération tel que le lit l'équipe (GET /moderation/log, PR 10b). L'API décide qui
 * lit quoi (le modérateur ses entrées, l'admin et le super-admin tout) et ne renvoie jamais le
 * texte d'un contenu : seulement des personnes, un parking, un motif.
 */
export const LOG_ACTIONS = [
  'comment.hidden',
  'comment.restored',
  'photo.hidden',
  'photo.restored',
  'parking.flagged',
  'parking.unflagged',
  'reports.dismissed',
  'user.warned',
  'user.muted',
  'sanction.lifted',
  'moderator.appointed',
  'moderator.removed',
  'admin.appointed',
  'admin.removed',
  'capability.granted',
  'capability.revoked',
  'super_admin.granted',
  'super_admin.revoked',
] as const;
export type LogAction = (typeof LOG_ACTIONS)[number];

export interface ModerationLogEntry {
  readonly id: string;
  /** `unknown` : une action ajoutée côté API que cette version ne connaît pas encore. */
  readonly action: LogAction | 'unknown';
  /** `id` : un compte, ou `github:<login>` pour le workflow (alors sans pseudo). */
  readonly actor: {
    readonly id: string;
    readonly username: string | null;
    readonly role: TeamRole | 'workflow';
  };
  readonly target: {
    readonly type: 'user' | 'parking' | 'comment' | 'photo';
    readonly id: string;
    /** Le pseudo, quand la cible est une personne. */
    readonly username: string | null;
    readonly parkingId: string | null;
    readonly parkingName: string | null;
  };
  readonly reason: string | null;
  /** Identifiants et valeurs courtes : reasonCode, closedReports, count, endsAt… */
  readonly details: Readonly<Record<string, string>>;
  /** ISO 8601. */
  readonly createdAt: string;
}

/** Restreindre le journal : à une personne (qui agit ou qui est visée), à une action. */
export interface ModerationLogFilters {
  readonly person: { readonly id: string; readonly username: string } | null;
  readonly action: LogAction | null;
}

export const NO_LOG_FILTER: ModerationLogFilters = { person: null, action: null };

export interface ModerationLogPage {
  readonly items: readonly ModerationLogEntry[];
  readonly nextCursor: string | null;
}

const WORKFLOW_PREFIX = 'github:';

/** Le login GitHub du workflow qui a agi, ou null pour une personne de l'équipe. */
export const workflowLoginOf = (entry: ModerationLogEntry): string | null =>
  entry.actor.id.startsWith(WORKFLOW_PREFIX) ? entry.actor.id.slice(WORKFLOW_PREFIX.length) : null;
