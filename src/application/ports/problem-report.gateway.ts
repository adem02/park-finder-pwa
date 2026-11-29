import type { ProblemReport } from '@domain/report/problem-report';
import type { Result } from '@domain/shared/result';
import type { GatewayError } from '../errors/gateway.errors';

export interface ProblemReportGateway {
  /**
   * Transmet le signalement à la modération. Erreurs attendues : 404 (cible introuvable), 403 (son
   * propre contenu), 409 `AlreadyReportedException` (un signalement de cette personne est déjà en attente).
   */
  report(report: ProblemReport): Promise<Result<void, GatewayError>>;
}
