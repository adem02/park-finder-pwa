import type {
  AppointableRole,
  PersonSearchResult,
  TeamMember,
} from '@domain/moderation/team-members';
import type { Capability } from '@domain/moderation/moderation';
import type { Result } from '@domain/shared/result';
import type { GatewayError } from '../errors/gateway.errors';

/**
 * Les routes de l'onglet « Équipe » (/admin) : l'API vérifie chaque droit, ici on ne fait qu'appeler.
 * `reason` : le motif écrit au journal, ou null (facultatif).
 */
export interface TeamGateway {
  listTeam(signal?: AbortSignal): Promise<Result<TeamMember[], GatewayError>>;
  searchPeople(
    query: string,
    signal?: AbortSignal,
  ): Promise<Result<PersonSearchResult[], GatewayError>>;
  appoint(
    userId: string,
    role: AppointableRole,
    reason: string | null,
  ): Promise<Result<void, GatewayError>>;
  remove(
    userId: string,
    role: AppointableRole,
    reason: string | null,
  ): Promise<Result<void, GatewayError>>;
  /** Accorde, ou change la date de fin (null : sans fin). */
  grantCapability(
    userId: string,
    capability: Capability,
    expiresAt: string | null,
    reason: string | null,
  ): Promise<Result<void, GatewayError>>;
  revokeCapability(
    userId: string,
    capability: Capability,
    reason: string | null,
  ): Promise<Result<void, GatewayError>>;
}
