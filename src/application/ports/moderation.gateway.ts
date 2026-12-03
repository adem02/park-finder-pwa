import type {
  ActiveMute,
  ModeratedTarget,
  ModerationDecisionDraft,
  ParkingModeration,
  QueuePage,
  SanctionDraft,
  SanctionHistoryItem,
} from '@domain/moderation/team';
import type { LogAction, ModerationLogPage } from '@domain/moderation/log';
import type { Result } from '@domain/shared/result';
import type { GatewayError } from '../errors/gateway.errors';

/** Les routes de l'équipe (/moderation) : l'API vérifie chaque droit, ici on ne fait qu'appeler. */
export interface ModerationGateway {
  getParking(parkingId: string, signal?: AbortSignal): Promise<Result<ParkingModeration, GatewayError>>;
  listReports(cursor: string | null, signal?: AbortSignal): Promise<Result<QueuePage, GatewayError>>;
  /** Classe sans suite les signalements vus (un seul contenu). */
  dismissReports(reportIds: readonly string[]): Promise<Result<void, GatewayError>>;
  /** Masque un commentaire ou une photo, ou marque un parking « à vérifier ». */
  applyDecision(target: ModeratedTarget, draft: ModerationDecisionDraft): Promise<Result<void, GatewayError>>;
  /** Restaure, ou retire « à vérifier ». */
  undoDecision(target: ModeratedTarget): Promise<Result<void, GatewayError>>;
  sanction(userId: string, draft: SanctionDraft): Promise<Result<{ id: string }, GatewayError>>;
  liftSanction(sanctionId: string): Promise<Result<void, GatewayError>>;
  userSanctions(userId: string, signal?: AbortSignal): Promise<Result<SanctionHistoryItem[], GatewayError>>;
  activeMutes(signal?: AbortSignal): Promise<Result<ActiveMute[], GatewayError>>;
  /** Le journal, du plus récent au plus ancien ; `person` : un identifiant de compte. */
  listLog(
    filters: { person: string | null; action: LogAction | null },
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<Result<ModerationLogPage, GatewayError>>;
}
