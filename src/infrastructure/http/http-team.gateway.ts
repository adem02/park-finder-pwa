import { InvalidResponseError, type GatewayError } from '@application/errors/gateway.errors';
import type { TeamGateway } from '@application/ports/team.gateway';
import type { Capability } from '@domain/moderation/moderation';
import type {
  AppointableRole,
  PersonSearchResult,
  TeamMember,
} from '@domain/moderation/team-members';
import { err, ok, type Result } from '@domain/shared/result';
import type { z } from 'zod';
import { peopleDtoSchema, teamDtoSchema } from './dto/team.dto';
import { Endpoints } from './endpoints';
import type { FetchHttpClient } from './fetch-http-client';

const parse = <T>(schema: z.ZodType<T>, body: unknown): Result<T, GatewayError> => {
  const parsed = schema.safeParse(body);
  return parsed.success ? ok(parsed.data) : err(new InvalidResponseError(parsed.error.message));
};

const rolePath = (userId: string, role: AppointableRole): string =>
  role === 'admin' ? Endpoints.admin.admin(userId) : Endpoints.admin.moderator(userId);

const done = (response: Result<unknown, GatewayError>): Result<void, GatewayError> =>
  response.ok ? ok(undefined) : response;

export class HttpTeamGateway implements TeamGateway {
  constructor(private readonly http: FetchHttpClient) {}

  async listTeam(signal?: AbortSignal): Promise<Result<TeamMember[], GatewayError>> {
    const response = await this.http.getJson(Endpoints.admin.team, { signal });
    if (!response.ok) return response;
    const dto = parse(teamDtoSchema, response.value);
    return dto.ok ? ok(dto.value.members) : dto;
  }

  async searchPeople(
    query: string,
    signal?: AbortSignal,
  ): Promise<Result<PersonSearchResult[], GatewayError>> {
    const response = await this.http.getJson(Endpoints.admin.users, {
      query: { q: query },
      signal,
    });
    if (!response.ok) return response;
    const dto = parse(peopleDtoSchema, response.value);
    return dto.ok ? ok(dto.value.users) : dto;
  }

  async appoint(
    userId: string,
    role: AppointableRole,
    reason: string,
  ): Promise<Result<void, GatewayError>> {
    return done(await this.http.putJson(rolePath(userId, role), { reason }));
  }

  async remove(
    userId: string,
    role: AppointableRole,
    reason: string,
  ): Promise<Result<void, GatewayError>> {
    return done(await this.http.deleteJson(rolePath(userId, role), { reason }));
  }

  async grantCapability(
    userId: string,
    capability: Capability,
    expiresAt: string | null,
    reason: string,
  ): Promise<Result<void, GatewayError>> {
    // L'API refuse les champs inconnus et n'attend `expiresAt` que s'il y a une date de fin.
    const body = expiresAt === null ? { reason } : { reason, expiresAt };
    return done(await this.http.putJson(Endpoints.admin.capability(userId, capability), body));
  }

  async revokeCapability(
    userId: string,
    capability: Capability,
    reason: string,
  ): Promise<Result<void, GatewayError>> {
    return done(
      await this.http.deleteJson(Endpoints.admin.capability(userId, capability), { reason }),
    );
  }
}
