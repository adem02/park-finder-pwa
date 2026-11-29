import { describe, expect, it, vi } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  NetworkError,
  type GatewayError,
} from '@application/errors/gateway.errors';
import type { ProblemReportGateway } from '@application/ports/problem-report.gateway';
import { ALREADY_REPORTED_CODE, ReportProblem } from '@application/report/report-problem.use-case';
import { InvalidProblemReportError, type ProblemReport } from '@domain/report/problem-report';
import { err, ok, type Result } from '@domain/shared/result';

const gatewayAnswering = (answer: Result<void, GatewayError>) => {
  const report = vi.fn<(report: ProblemReport) => Promise<Result<void, GatewayError>>>();
  report.mockResolvedValue(answer);
  const gateway: ProblemReportGateway = { report };
  return { useCase: new ReportProblem(gateway), report };
};

const target = { kind: 'comment', parkingId: 'p1', commentId: 'c1' } as const;

describe('ReportProblem', () => {
  it('transmet un signalement valide', async () => {
    const { useCase, report } = gatewayAnswering(ok(undefined));

    const result = await useCase.execute({
      target,
      reason: 'personal_data',
      details: ' Ma plaque ',
    });

    expect(result).toEqual(ok('filed'));
    expect(report.mock.calls[0]?.[0]).toMatchObject({
      target,
      reason: 'personal_data',
      details: 'Ma plaque',
    });
  });

  it('n’appelle pas le serveur si la règle métier refuse (« autre » sans précision)', async () => {
    const { useCase, report } = gatewayAnswering(ok(undefined));

    const result = await useCase.execute({ target, reason: 'other' });

    expect(!result.ok && result.error).toBeInstanceOf(InvalidProblemReportError);
    expect(report).not.toHaveBeenCalled();
  });

  it('traduit « déjà signalé » (409 AlreadyReportedException) en issue attendue, pas en erreur', async () => {
    const { useCase } = gatewayAnswering(
      err(new ConflictError('Already reported', ALREADY_REPORTED_CODE)),
    );

    expect(await useCase.execute({ target, reason: 'spam' })).toEqual(ok('already-pending'));
  });

  it('laisse passer un autre conflit comme une erreur', async () => {
    const conflict = new ConflictError('Autre chose', 'SomethingElseException');
    const { useCase } = gatewayAnswering(err(conflict));

    expect(await useCase.execute({ target, reason: 'spam' })).toEqual(err(conflict));
  });

  it.each([new ForbiddenError('Own content'), new NetworkError('offline')])(
    'renvoie les erreurs du serveur telles quelles (%s)',
    async (failure) => {
      const { useCase } = gatewayAnswering(err(failure));

      expect(await useCase.execute({ target, reason: 'spam' })).toEqual(err(failure));
    },
  );
});
