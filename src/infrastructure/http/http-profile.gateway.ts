import { InvalidResponseError, type GatewayError } from '@application/errors/gateway.errors';
import type {
  ProfileChanges,
  ProfileGateway,
  ProfileIdentity,
} from '@application/ports/profile.gateway';
import type { Leaderboard, YearMonth } from '@domain/leaderboard/leaderboard';
import { err, ok, type Result } from '@domain/shared/result';
import type { UserProfile } from '@domain/user/user-profile';
import { leaderboardDtoSchema, profileDtoSchema, updatedProfileDtoSchema } from './dto/profile.dto';
import { Endpoints } from './endpoints';
import type { FetchHttpClient } from './fetch-http-client';
import type { StartupProfileCache } from './startup-profile-cache';
import { ProfileMapper } from './mappers/profile.mapper';

export class HttpProfileGateway implements ProfileGateway {
  constructor(
    private readonly http: FetchHttpClient,
    private readonly startupProfile?: StartupProfileCache,
  ) {}

  async getMyProfile(signal?: AbortSignal): Promise<Result<UserProfile, GatewayError>> {
    // Lu à la reprise de session il y a peu : pas de second aller-retour.
    const cached = this.startupProfile?.take();
    const response = cached === undefined ? await this.http.getJson(Endpoints.users.me, { signal }) : ok(cached);
    if (!response.ok) return response;

    const parsed = profileDtoSchema.safeParse(response.value);
    if (!parsed.success) return err(new InvalidResponseError(parsed.error.message));
    return ok(ProfileMapper.toDomain(parsed.data));
  }

  async updateProfile(changes: ProfileChanges): Promise<Result<ProfileIdentity, GatewayError>> {
    const response = await this.http.patchJson(Endpoints.users.me, changes);
    if (!response.ok) return response;

    const parsed = updatedProfileDtoSchema.safeParse(response.value);
    if (!parsed.success) return err(new InvalidResponseError(parsed.error.message));
    return ok({ username: parsed.data.username, photoUrl: parsed.data.photoUrl });
  }

  async getLeaderboard(month: YearMonth, signal?: AbortSignal): Promise<Result<Leaderboard, GatewayError>> {
    const response = await this.http.getJson(Endpoints.users.leaderboard, {
      query: { month: month.toString() },
      signal,
    });
    if (!response.ok) return response;

    const parsed = leaderboardDtoSchema.safeParse(response.value);
    if (!parsed.success) return err(new InvalidResponseError(parsed.error.message));
    return ok(ProfileMapper.leaderboardToDomain(parsed.data));
  }
}
