import {
  ModerationDecisionDraft,
  SanctionDraft,
  type ActiveMute,
  type InvalidModerationDecisionError,
  type InvalidSanctionError,
  type ModeratedTarget,
  type MuteDuration,
  type ParkingModeration,
  type QueuePage,
  type SanctionHistoryItem,
} from '@domain/moderation/team';
import type { ModerationLogFilters, ModerationLogPage } from '@domain/moderation/log';
import type { ModerationReason } from '@domain/moderation/moderation';
import type { Result } from '@domain/shared/result';
import type { GatewayError } from '../errors/gateway.errors';
import type { ModerationGateway } from '../ports/moderation.gateway';

/*
 * Les actions de l'équipe (PR 10a). Les règles de rang sont dans l'API ; les use cases valident
 * seulement ce qui se juge sans elle (motif, note) avant d'envoyer, comme `ReportProblem`.
 */

export class GetParkingModeration {
  constructor(private readonly moderation: ModerationGateway) {}

  execute(
    parkingId: string,
    signal?: AbortSignal,
  ): Promise<Result<ParkingModeration, GatewayError>> {
    return this.moderation.getParking(parkingId, signal);
  }
}

export class ListReportQueue {
  constructor(private readonly moderation: ModerationGateway) {}

  execute(cursor: string | null, signal?: AbortSignal): Promise<Result<QueuePage, GatewayError>> {
    return this.moderation.listReports(cursor, signal);
  }
}

export class DismissReports {
  constructor(private readonly moderation: ModerationGateway) {}

  execute(reportIds: readonly string[]): Promise<Result<void, GatewayError>> {
    return this.moderation.dismissReports(reportIds);
  }
}

export type ModerateContentError = InvalidModerationDecisionError | GatewayError;

export class ModerateContent {
  constructor(private readonly moderation: ModerationGateway) {}

  async execute(input: {
    target: ModeratedTarget;
    reason: ModerationReason;
    note?: string;
  }): Promise<Result<void, ModerateContentError>> {
    const draft = ModerationDecisionDraft.create({
      kind: input.target.kind,
      reason: input.reason,
      note: input.note,
    });
    if (!draft.ok) return draft;
    return this.moderation.applyDecision(input.target, draft.value);
  }
}

export class UndoModeration {
  constructor(private readonly moderation: ModerationGateway) {}

  execute(target: ModeratedTarget): Promise<Result<void, GatewayError>> {
    return this.moderation.undoDecision(target);
  }
}

export type SanctionPersonError = InvalidSanctionError | GatewayError;

export class SanctionPerson {
  constructor(private readonly moderation: ModerationGateway) {}

  async execute(input: {
    userId: string;
    type: 'warning' | 'mute';
    reason: string;
    duration: MuteDuration;
  }): Promise<Result<{ id: string }, SanctionPersonError>> {
    const draft =
      input.type === 'mute'
        ? SanctionDraft.create({ type: 'mute', reason: input.reason, duration: input.duration })
        : SanctionDraft.create({ type: 'warning', reason: input.reason });
    if (!draft.ok) return draft;
    return this.moderation.sanction(input.userId, draft.value);
  }
}

export class LiftSanction {
  constructor(private readonly moderation: ModerationGateway) {}

  execute(sanctionId: string): Promise<Result<void, GatewayError>> {
    return this.moderation.liftSanction(sanctionId);
  }
}

export class GetUserSanctions {
  constructor(private readonly moderation: ModerationGateway) {}

  execute(
    userId: string,
    signal?: AbortSignal,
  ): Promise<Result<SanctionHistoryItem[], GatewayError>> {
    return this.moderation.userSanctions(userId, signal);
  }
}

export class ListActiveMutes {
  constructor(private readonly moderation: ModerationGateway) {}

  execute(signal?: AbortSignal): Promise<Result<ActiveMute[], GatewayError>> {
    return this.moderation.activeMutes(signal);
  }
}

export class ListModerationLog {
  constructor(private readonly moderation: ModerationGateway) {}

  execute(
    filters: ModerationLogFilters,
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<Result<ModerationLogPage, GatewayError>> {
    return this.moderation.listLog(
      { person: filters.person?.id ?? null, action: filters.action },
      cursor,
      signal,
    );
  }
}
