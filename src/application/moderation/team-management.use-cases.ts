import {
  PERSON_SEARCH_MIN_LENGTH,
  planCapabilityChanges,
  teamReason,
  type AppointableRole,
  type CapabilityChange,
  type CapabilityRow,
  type InvalidTeamReasonError,
  type PersonSearchResult,
  type TeamMember,
} from '@domain/moderation/team-members';
import type { CapabilityGrant } from '@domain/moderation/moderation';
import { err, ok, type Result } from '@domain/shared/result';
import type { GatewayError } from '../errors/gateway.errors';
import type { TeamGateway } from '../ports/team.gateway';

/*
 * L'onglet « Équipe » (PR 13). Les règles de rang et de capacité sont dans l'API ; les use cases
 * nettoient le motif (facultatif, 500 caractères au plus) et préparent les appels.
 */

export type TeamChangeError = InvalidTeamReasonError | GatewayError;

export class ListTeam {
  constructor(private readonly team: TeamGateway) {}

  execute(signal?: AbortSignal): Promise<Result<TeamMember[], GatewayError>> {
    return this.team.listTeam(signal);
  }
}

export class SearchPeople {
  constructor(private readonly team: TeamGateway) {}

  /** Moins de 2 caractères : rien à chercher (l'API refuserait). */
  execute(
    query: string,
    signal?: AbortSignal,
  ): Promise<Result<PersonSearchResult[], GatewayError>> {
    const trimmed = query.trim();
    if (trimmed.length < PERSON_SEARCH_MIN_LENGTH) return Promise.resolve(ok([]));
    return this.team.searchPeople(trimmed, signal);
  }
}

export class AppointTeamMember {
  constructor(private readonly team: TeamGateway) {}

  async execute(input: {
    userId: string;
    role: AppointableRole;
    reason: string;
  }): Promise<Result<void, TeamChangeError>> {
    const reason = teamReason(input.reason);
    if (!reason.ok) return reason;
    return this.team.appoint(input.userId, input.role, reason.value);
  }
}

export class RemoveTeamMember {
  constructor(private readonly team: TeamGateway) {}

  async execute(input: {
    userId: string;
    role: AppointableRole;
    reason: string;
  }): Promise<Result<void, TeamChangeError>> {
    const reason = teamReason(input.reason);
    if (!reason.ok) return reason;
    return this.team.remove(input.userId, input.role, reason.value);
  }
}

/** Un appel refusé au milieu de l'enregistrement : lequel, et pourquoi. Les précédents ont réussi. */
export class CapabilityUpdateFailure extends Error {
  constructor(
    readonly change: CapabilityChange,
    readonly error: GatewayError,
    readonly applied: number,
  ) {
    super(error.message);
    this.name = 'CapabilityUpdateFailure';
  }
}

export type UpdateCapabilitiesError = InvalidTeamReasonError | CapabilityUpdateFailure;

/**
 * « Enregistrer » le formulaire des capacités : un appel par case changée, l'un après l'autre,
 * arrêt au premier refus (decisions.md, PR 13). Renvoie le nombre de changements envoyés.
 */
export class UpdateCapabilities {
  constructor(private readonly team: TeamGateway) {}

  async execute(input: {
    userId: string;
    current: readonly CapabilityGrant[];
    rows: readonly CapabilityRow[];
    reason: string;
  }): Promise<Result<number, UpdateCapabilitiesError>> {
    const changes = planCapabilityChanges(input.current, input.rows);
    if (changes.length === 0) return ok(0);
    const reason = teamReason(input.reason);
    if (!reason.ok) return reason;

    let applied = 0;
    for (const change of changes) {
      const result =
        change.kind === 'grant'
          ? await this.team.grantCapability(
              input.userId,
              change.name,
              change.expiresAt,
              reason.value,
            )
          : await this.team.revokeCapability(input.userId, change.name, reason.value);
      if (!result.ok) return err(new CapabilityUpdateFailure(change, result.error, applied));
      applied += 1;
    }
    return ok(applied);
  }
}
