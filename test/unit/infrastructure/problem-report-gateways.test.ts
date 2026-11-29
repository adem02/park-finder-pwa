import { describe, expect, it, vi } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError } from '@application/errors/gateway.errors';
import { ALREADY_REPORTED_CODE } from '@application/report/report-problem.use-case';
import {
  ProblemReport,
  type ProblemReason,
  type ProblemReportTarget,
} from '@domain/report/problem-report';
import { FetchHttpClient } from '@infrastructure/http/fetch-http-client';
import { HttpProblemReportGateway } from '@infrastructure/http/http-problem-report.gateway';
import { InMemoryProblemReportGateway } from '@infrastructure/in-memory/in-memory-problem-report.gateway';
import { DEMO_USER, InMemoryParkingStore } from '@infrastructure/in-memory/in-memory-parking.store';
import { aComment, aRecord } from '../../support/parking.builder';

const BASE = 'https://api.parkfinder.test';

const reportOf = (target: ProblemReportTarget, reason: ProblemReason, details?: string) => {
  const report = ProblemReport.create({ target, reason, details });
  if (!report.ok) throw report.error;
  return report.value;
};

const jsonResponse = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const httpGateway = (response: Response) => {
  const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(response);
  const http = new FetchHttpClient({ baseUrl: BASE, fetchFn, isOnline: () => true });
  return { gateway: new HttpProblemReportGateway(http), fetchFn };
};

const sentBody = (fetchFn: ReturnType<typeof vi.fn<typeof fetch>>) =>
  JSON.parse(fetchFn.mock.calls[0]?.[1]?.body as string) as unknown;

describe('HttpProblemReportGateway', () => {
  it.each([
    [{ kind: 'parking', parkingId: 'p 1' }, 'paying', '/parkings/p%201/problem-reports'],
    [
      { kind: 'comment', parkingId: 'p1', commentId: 'c1' },
      'spam',
      '/parkings/p1/comments/c1/problem-reports',
    ],
    [
      { kind: 'photo', parkingId: 'p1', photoId: 'ph1' },
      'personal_data',
      '/parkings/p1/photos/ph1/problem-reports',
    ],
  ] as const)('envoie un POST sur la route de la cible (%o)', async (target, reason, path) => {
    const { gateway, fetchFn } = httpGateway(new Response(null, { status: 204 }));

    const result = await gateway.report(reportOf(target, reason));

    expect(result.ok).toBe(true);
    expect(fetchFn.mock.calls[0]?.[0]).toBe(`${BASE}${path}`);
    expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('POST');
  });

  it('n’envoie `details` que s’il y a une précision (l’API refuse les champs inattendus)', async () => {
    const withoutDetails = httpGateway(new Response(null, { status: 204 }));
    const withDetails = httpGateway(new Response(null, { status: 204 }));
    const target = { kind: 'parking', parkingId: 'p1' } as const;

    await withoutDetails.gateway.report(reportOf(target, 'paying'));
    await withDetails.gateway.report(reportOf(target, 'other', 'Barrière posée'));

    expect(sentBody(withoutDetails.fetchFn)).toEqual({ reason: 'paying' });
    expect(sentBody(withDetails.fetchFn)).toEqual({ reason: 'other', details: 'Barrière posée' });
  });

  it('renvoie un ConflictError avec le code AlreadyReportedException sur un 409', async () => {
    const { gateway } = httpGateway(
      jsonResponse({ message: 'Already reported', error: ALREADY_REPORTED_CODE }, 409),
    );

    const result = await gateway.report(reportOf({ kind: 'parking', parkingId: 'p1' }, 'paying'));

    expect(!result.ok && result.error).toBeInstanceOf(ConflictError);
    expect(!result.ok && result.error instanceof ConflictError && result.error.code).toBe(
      ALREADY_REPORTED_CODE,
    );
  });

  it('renvoie un ForbiddenError sur un 403 (son propre contenu)', async () => {
    const { gateway } = httpGateway(
      jsonResponse({ message: 'Own content', error: 'CannotReportOwnContentException' }, 403),
    );

    const result = await gateway.report(reportOf({ kind: 'parking', parkingId: 'p1' }, 'paying'));

    expect(!result.ok && result.error).toBeInstanceOf(ForbiddenError);
  });
});

describe('InMemoryProblemReportGateway', () => {
  const store = () =>
    new InMemoryParkingStore([
      aRecord({
        id: 'others',
        photos: ['https://cdn/a.jpg', 'https://cdn/mine.jpg'],
        myPhotos: ['https://cdn/mine.jpg'],
        comments: [aComment({ id: 'c-other' }), aComment({ id: 'c-mine', author: DEMO_USER })],
      }),
      aRecord({ id: 'mine', addedBy: DEMO_USER }),
    ]);

  it('accepte un premier signalement, refuse le second sur la même cible (409), pas sur une autre', async () => {
    const gateway = new InMemoryProblemReportGateway(store());
    const parking = reportOf({ kind: 'parking', parkingId: 'others' }, 'paying');

    expect((await gateway.report(parking)).ok).toBe(true);
    const second = await gateway.report(parking);
    expect(!second.ok && second.error instanceof ConflictError && second.error.code).toBe(
      ALREADY_REPORTED_CODE,
    );
    const comment = reportOf(
      { kind: 'comment', parkingId: 'others', commentId: 'c-other' },
      'spam',
    );
    expect((await gateway.report(comment)).ok).toBe(true);
  });

  it.each([
    [{ kind: 'parking', parkingId: 'mine' }, 'paying'],
    [{ kind: 'comment', parkingId: 'others', commentId: 'c-mine' }, 'spam'],
    [{ kind: 'photo', parkingId: 'others', photoId: 'https://cdn/mine.jpg' }, 'spam'],
  ] as const)('refuse son propre contenu (403) : %o', async (target, reason) => {
    const result = await new InMemoryProblemReportGateway(store()).report(reportOf(target, reason));

    expect(!result.ok && result.error).toBeInstanceOf(ForbiddenError);
  });

  it.each([
    [{ kind: 'parking', parkingId: 'inconnu' }, 'paying'],
    [{ kind: 'comment', parkingId: 'others', commentId: 'inconnu' }, 'spam'],
    [{ kind: 'photo', parkingId: 'others', photoId: 'https://cdn/inconnue.jpg' }, 'spam'],
  ] as const)('répond 404 pour une cible introuvable : %o', async (target, reason) => {
    const result = await new InMemoryProblemReportGateway(store()).report(reportOf(target, reason));

    expect(!result.ok && result.error).toBeInstanceOf(NotFoundError);
  });
});
