import type { Leaderboard, YearMonth } from '@domain/leaderboard/leaderboard';
import type { Result } from '@domain/shared/result';
import type { UserProfile } from '@domain/user/user-profile';
import type { GatewayError } from '../errors/gateway.errors';

/** Ce qu'on peut changer de soi (decisions.md, 2026-12-02). */
export interface ProfileChanges {
  readonly username?: string;
  readonly removePhoto?: true;
}

/** Ce que l'API renvoie après le changement : de quoi mettre la session à jour. */
export interface ProfileIdentity {
  readonly username: string;
  readonly photoUrl: string | null;
}

export interface ProfileGateway {
  getMyProfile(signal?: AbortSignal): Promise<Result<UserProfile, GatewayError>>;
  getLeaderboard(month: YearMonth, signal?: AbortSignal): Promise<Result<Leaderboard, GatewayError>>;
  updateProfile(changes: ProfileChanges): Promise<Result<ProfileIdentity, GatewayError>>;
}
