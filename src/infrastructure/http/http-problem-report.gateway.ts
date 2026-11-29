import type { GatewayError } from '@application/errors/gateway.errors';
import type { ProblemReportGateway } from '@application/ports/problem-report.gateway';
import type { ProblemReport, ProblemReportTarget } from '@domain/report/problem-report';
import { ok, type Result } from '@domain/shared/result';
import { Endpoints } from './endpoints';
import type { FetchHttpClient } from './fetch-http-client';

export class HttpProblemReportGateway implements ProblemReportGateway {
  constructor(private readonly http: FetchHttpClient) {}

  async report(report: ProblemReport): Promise<Result<void, GatewayError>> {
    // L'API refuse les champs inconnus et n'attend `details` que s'il y a quelque chose à dire.
    const body =
      report.details === null
        ? { reason: report.reason }
        : { reason: report.reason, details: report.details };
    const response = await this.http.postJson(this.pathOf(report.target), body);
    return response.ok ? ok(undefined) : response;
  }

  private pathOf(target: ProblemReportTarget): string {
    switch (target.kind) {
      case 'parking':
        return Endpoints.parkings.problemReports(target.parkingId);
      case 'comment':
        return Endpoints.parkings.commentProblemReports(target.parkingId, target.commentId);
      case 'photo':
        return Endpoints.parkings.photoProblemReports(target.parkingId, target.photoId);
    }
  }
}
