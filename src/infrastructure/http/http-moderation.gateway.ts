import { InvalidResponseError, type GatewayError } from '@application/errors/gateway.errors';
import type { ModerationGateway } from '@application/ports/moderation.gateway';
import {
  ParkingModeration,
  type ActiveMute,
  type ModeratedTarget,
  type ModerationDecisionDraft,
  type QueuePage,
  type SanctionDraft,
  type SanctionHistoryItem,
} from '@domain/moderation/team';
import type { LogAction, ModerationLogPage } from '@domain/moderation/log';
import { err, ok, type Result } from '@domain/shared/result';
import type { z } from 'zod';
import {
  activeMutesDtoSchema,
  moderationLogDtoSchema,
  issuedSanctionDtoSchema,
  parkingModerationDtoSchema,
  reportQueueDtoSchema,
  sanctionHistoryDtoSchema,
} from './dto/moderation.dto';
import { Endpoints } from './endpoints';
import type { FetchHttpClient } from './fetch-http-client';

const parse = <T>(schema: z.ZodType<T>, body: unknown): Result<T, GatewayError> => {
  const parsed = schema.safeParse(body);
  return parsed.success ? ok(parsed.data) : err(new InvalidResponseError(parsed.error.message));
};

const decisionPath = (target: ModeratedTarget): string => {
  switch (target.kind) {
    case 'comment':
      return Endpoints.moderation.hiddenComment(target.id);
    case 'photo':
      return Endpoints.moderation.hiddenPhoto(target.id);
    case 'parking':
      return Endpoints.moderation.parkingToVerify(target.id);
  }
};

export class HttpModerationGateway implements ModerationGateway {
  constructor(private readonly http: FetchHttpClient) {}

  async getParking(
    parkingId: string,
    signal?: AbortSignal,
  ): Promise<Result<ParkingModeration, GatewayError>> {
    const response = await this.http.getJson(Endpoints.moderation.parking(parkingId), { signal });
    if (!response.ok) return response;
    const dto = parse(parkingModerationDtoSchema, response.value);
    return dto.ok ? ok(ParkingModeration.fromSnapshot(dto.value)) : dto;
  }

  async listReports(
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<Result<QueuePage, GatewayError>> {
    const response = await this.http.getJson(Endpoints.moderation.reports, {
      query: { cursor: cursor ?? undefined },
      signal,
    });
    if (!response.ok) return response;
    const dto = parse(reportQueueDtoSchema, response.value);
    return dto.ok ? ok(dto.value) : dto;
  }

  async dismissReports(reportIds: readonly string[]): Promise<Result<void, GatewayError>> {
    const response = await this.http.postJson(Endpoints.moderation.dismissals, { reportIds });
    return response.ok ? ok(undefined) : response;
  }

  async applyDecision(
    target: ModeratedTarget,
    draft: ModerationDecisionDraft,
  ): Promise<Result<void, GatewayError>> {
    // L'API refuse les champs inconnus et n'attend `note` que s'il y a quelque chose à dire.
    const body =
      draft.note === null ? { reason: draft.reason } : { reason: draft.reason, note: draft.note };
    const response = await this.http.putJson(decisionPath(target), body);
    return response.ok ? ok(undefined) : response;
  }

  async undoDecision(target: ModeratedTarget): Promise<Result<void, GatewayError>> {
    const response = await this.http.delete(decisionPath(target));
    return response.ok ? ok(undefined) : response;
  }

  async sanction(
    userId: string,
    draft: SanctionDraft,
  ): Promise<Result<{ id: string }, GatewayError>> {
    const response =
      draft.type === 'mute'
        ? await this.http.postJson(Endpoints.moderation.mutes(userId), {
            reason: draft.reason,
            duration: draft.duration,
          })
        : await this.http.postJson(Endpoints.moderation.warnings(userId), { reason: draft.reason });
    if (!response.ok) return response;
    return parse(issuedSanctionDtoSchema, response.value);
  }

  async liftSanction(sanctionId: string): Promise<Result<void, GatewayError>> {
    const response = await this.http.putJson(Endpoints.moderation.liftSanction(sanctionId), {});
    return response.ok ? ok(undefined) : response;
  }

  async userSanctions(
    userId: string,
    signal?: AbortSignal,
  ): Promise<Result<SanctionHistoryItem[], GatewayError>> {
    const response = await this.http.getJson(Endpoints.moderation.userSanctions(userId), {
      signal,
    });
    if (!response.ok) return response;
    const dto = parse(sanctionHistoryDtoSchema, response.value);
    return dto.ok
      ? ok(
          dto.value.map((item) => ({
            ...item,
            lifted: item.lifted ? { at: item.lifted.at, reason: item.lifted.reason } : null,
          })),
        )
      : dto;
  }

  async activeMutes(signal?: AbortSignal): Promise<Result<ActiveMute[], GatewayError>> {
    const response = await this.http.getJson(Endpoints.moderation.activeMutes, { signal });
    if (!response.ok) return response;
    return parse(activeMutesDtoSchema, response.value);
  }

  async listLog(
    filters: { person: string | null; action: LogAction | null },
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<Result<ModerationLogPage, GatewayError>> {
    const response = await this.http.getJson(Endpoints.moderation.log, {
      query: {
        person: filters.person ?? undefined,
        action: filters.action ?? undefined,
        cursor: cursor ?? undefined,
      },
      signal,
    });
    if (!response.ok) return response;
    const dto = parse(moderationLogDtoSchema, response.value);
    return dto.ok
      ? ok({
          items: dto.value.items.map(({ metadata, ...entry }) => ({
            ...entry,
            details: metadata ?? {},
          })),
          nextCursor: dto.value.nextCursor,
        })
      : dto;
  }
}
