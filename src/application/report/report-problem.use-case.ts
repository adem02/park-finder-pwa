import { ConflictError, type GatewayError } from '../errors/gateway.errors';
import type { ProblemReportGateway } from '../ports/problem-report.gateway';
import {
  ProblemReport,
  type InvalidProblemReportError,
  type ProblemReason,
  type ProblemReportTarget,
} from '@domain/report/problem-report';
import { ok, type Result } from '@domain/shared/result';

/** Code renvoyé par l'API quand un signalement de cette personne sur cette cible est déjà en attente. */
export const ALREADY_REPORTED_CODE = 'AlreadyReportedException';

/**
 * `filed` : transmis. `already-pending` : déjà signalé et pas encore traité ; ce n'est pas un échec,
 * l'interface le dit franchement (docs/decisions.md, PR 5).
 */
export type ReportProblemOutcome = 'filed' | 'already-pending';

export type ReportProblemError = InvalidProblemReportError | GatewayError;

export class ReportProblem {
  constructor(private readonly reports: ProblemReportGateway) {}

  async execute(input: {
    target: ProblemReportTarget;
    reason: ProblemReason;
    details?: string;
  }): Promise<Result<ReportProblemOutcome, ReportProblemError>> {
    const report = ProblemReport.create(input);
    if (!report.ok) return report;

    const sent = await this.reports.report(report.value);
    if (sent.ok) return ok('filed');
    if (sent.error instanceof ConflictError && sent.error.code === ALREADY_REPORTED_CODE) {
      return ok('already-pending');
    }
    return sent;
  }
}
