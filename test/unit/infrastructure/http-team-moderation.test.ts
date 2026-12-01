import { describe, expect, it, vi } from 'vitest';
import { ConflictError, ForbiddenError } from '@application/errors/gateway.errors';
import { ModerationDecisionDraft, SanctionDraft } from '@domain/moderation/team';
import { FetchHttpClient } from '@infrastructure/http/fetch-http-client';
import { HttpModerationGateway } from '@infrastructure/http/http-moderation.gateway';

const BASE = 'https://api.parkfinder.test';

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const emptyResponse = (status = 204): Response => new Response(null, { status });

const gatewayWith = (response: Response) => {
  const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(response);
  const gateway = new HttpModerationGateway(
    new FetchHttpClient({ baseUrl: BASE, fetchFn, isOnline: () => true }),
  );
  const call = () => {
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    return { url, method: init?.method, body: init?.body };
  };
  return { gateway, call };
};

const draft = (input: Parameters<typeof ModerationDecisionDraft.create>[0]) => {
  const result = ModerationDecisionDraft.create(input);
  if (!result.ok) throw result.error;
  return result.value;
};

const sanction = (input: Parameters<typeof SanctionDraft.create>[0]) => {
  const result = SanctionDraft.create(input);
  if (!result.ok) throw result.error;
  return result.value;
};

const person = { id: 'u1', username: 'troll', role: 'user' };

/** Format exact de GET /moderation/parkings/:id (park-finder-api, PR #80). */
const item = (kind: string, id: string, extra: Record<string, unknown> = {}) => ({
  kind,
  id,
  author: person,
  decision: null,
  pendingReports: [],
  canModerate: true,
  canUndo: false,
  canSanctionAuthor: true,
  ...extra,
});

describe('HttpModerationGateway', () => {
  it('lit la fiche vue par l’équipe : décision, rang du décideur, signalements (motif inconnu → « autre »)', async () => {
    const { gateway, call } = gatewayWith(
      jsonResponse({
        parking: item('parking', 'p1'),
        comments: [
          item('comment', 'c1', {
            decision: {
              state: 'hidden',
              reason: 'spam',
              note: null,
              decidedAt: '2026-11-20T10:00:00.000Z',
              decidedBy: { id: 'm1', username: 'modo', role: 'moderator' },
            },
            canUndo: true,
            pendingReports: [
              {
                id: 'r1',
                reason: 'a_future_reason',
                details: null,
                reportedAt: '2026-11-20T09:00:00.000Z',
                reporter: { id: 'sys', username: 'PlaceGratos', isSystem: true },
              },
            ],
          }),
        ],
        photos: [item('photo', 'ph1')],
      }),
    );

    const result = await gateway.getParking('p 1');

    expect(call().url).toBe(`${BASE}/moderation/parkings/p%201`);
    const view = result.ok ? result.value : null;
    expect(view?.comment('c1')).toMatchObject({
      decision: { decidedBy: { username: 'modo', role: 'moderator' } },
      canUndo: true,
      pendingReports: [{ reason: 'other', reporter: { isSystem: true } }],
    });
    expect(view?.photo('ph1')?.canModerate).toBe(true);
    expect(view?.comment('unknown')).toBeNull();
  });

  it('demande la page suivante de la file avec le curseur', async () => {
    const { gateway, call } = gatewayWith(jsonResponse({ items: [], nextCursor: null }));

    await gateway.listReports('abc');

    expect(call().url).toBe(`${BASE}/moderation/reports?cursor=abc`);
  });

  it.each([
    ['comment', 'c1', `${BASE}/moderation/comments/c1/hidden`],
    ['photo', 'ph1', `${BASE}/moderation/photos/ph1/hidden`],
    ['parking', 'p1', `${BASE}/moderation/parkings/p1/to-verify`],
  ] as const)(
    'décide sur un %s par PUT, et défait par DELETE, au même chemin',
    async (kind, id, path) => {
      const reason = kind === 'parking' ? 'paying' : 'spam';
      const decided = gatewayWith(emptyResponse());
      await decided.gateway.applyDecision({ kind, id }, draft({ kind, reason }));
      expect(decided.call()).toEqual({
        url: path,
        method: 'PUT',
        body: JSON.stringify({ reason }),
      });

      const undone = gatewayWith(emptyResponse());
      await undone.gateway.undoDecision({ kind, id });
      expect(undone.call()).toMatchObject({ url: path, method: 'DELETE' });
    },
  );

  it('n’envoie la note que si elle existe', async () => {
    const { gateway, call } = gatewayWith(emptyResponse());

    await gateway.applyDecision(
      { kind: 'comment', id: 'c1' },
      draft({ kind: 'comment', reason: 'other', note: '  Lien de paris  ' }),
    );

    expect(call().body).toBe(JSON.stringify({ reason: 'other', note: 'Lien de paris' }));
  });

  it('classe des signalements par leurs identifiants', async () => {
    const { gateway, call } = gatewayWith(emptyResponse());

    await gateway.dismissReports(['r1', 'r2']);

    expect(call()).toEqual({
      url: `${BASE}/moderation/reports/dismissals`,
      method: 'POST',
      body: JSON.stringify({ reportIds: ['r1', 'r2'] }),
    });
  });

  it('coupe la parole avec la durée, avertit sans durée, et renvoie la référence', async () => {
    const muted = gatewayWith(jsonResponse({ id: 'ref-1' }, 201));
    const result = await muted.gateway.sanction(
      'u1',
      sanction({ type: 'mute', reason: 'Pubs', duration: '7d' }),
    );
    expect(muted.call()).toEqual({
      url: `${BASE}/moderation/users/u1/mutes`,
      method: 'POST',
      body: JSON.stringify({ reason: 'Pubs', duration: '7d' }),
    });
    expect(result.ok && result.value.id).toBe('ref-1');

    const warned = gatewayWith(jsonResponse({ id: 'ref-2' }, 201));
    await warned.gateway.sanction('u1', sanction({ type: 'warning', reason: 'Ton' }));
    expect(warned.call()).toMatchObject({
      url: `${BASE}/moderation/users/u1/warnings`,
      body: JSON.stringify({ reason: 'Ton' }),
    });
  });

  it('remonte le refus de rang (403) et la parole déjà coupée (409) avec le code de l’API', async () => {
    const forbidden = gatewayWith(
      jsonResponse(
        { statusCode: 403, message: 'Not allowed', error: 'MuteDurationNotAllowedException' },
        403,
      ),
    );
    const refused = await forbidden.gateway.sanction(
      'u1',
      sanction({ type: 'mute', reason: 'x', duration: 'indefinite' }),
    );
    expect(!refused.ok && refused.error).toBeInstanceOf(ForbiddenError);

    const conflict = gatewayWith(
      jsonResponse({ statusCode: 409, message: 'Muted', error: 'AlreadyMutedException' }, 409),
    );
    const again = await conflict.gateway.sanction(
      'u1',
      sanction({ type: 'mute', reason: 'x', duration: '24h' }),
    );
    expect(!again.ok && again.error).toBeInstanceOf(ConflictError);
    expect(!again.ok && again.error instanceof ConflictError && again.error.code).toBe(
      'AlreadyMutedException',
    );
  });

  it('lève une sanction par PUT, et lit les paroles coupées avec qui peut les lever', async () => {
    const lifted = gatewayWith(emptyResponse());
    await lifted.gateway.liftSanction('ref-1');
    expect(lifted.call()).toMatchObject({
      url: `${BASE}/moderation/sanctions/ref-1/lifted`,
      method: 'PUT',
    });

    const listed = gatewayWith(
      jsonResponse([
        {
          id: 'ref-1',
          person,
          reason: 'Pubs',
          startsAt: '2026-11-20T09:00:00.000Z',
          endsAt: null,
          issuedBy: { id: 'a1', username: null, role: 'admin' },
          canLift: false,
        },
      ]),
    );
    const result = await listed.gateway.activeMutes();
    expect(listed.call().url).toBe(`${BASE}/moderation/sanctions`);
    expect(result.ok && result.value).toEqual([
      expect.objectContaining({
        endsAt: null,
        canLift: false,
        issuedBy: expect.objectContaining({ username: null }) as unknown,
      }),
    ]);
  });

  it('lit le journal avec ses filtres : détails à plat, action inconnue lue comme « unknown »', async () => {
    const { gateway, call } = gatewayWith(
      jsonResponse({
        items: [
          {
            id: 'log-1',
            action: 'comment.hidden',
            actor: { id: 'm1', username: 'modo', role: 'moderator' },
            target: {
              type: 'comment',
              id: 'c1',
              username: null,
              parkingId: 'p1',
              parkingName: 'Parking Erlon',
            },
            reason: null,
            metadata: { reasonCode: 'spam', closedReports: '2' },
            createdAt: '2026-11-30T10:00:00.000Z',
          },
          {
            id: 'log-2',
            action: 'user.frozen',
            actor: { id: 'github:ahmed', username: null, role: 'workflow' },
            target: {
              type: 'user',
              id: 'u1',
              username: 'troll',
              parkingId: null,
              parkingName: null,
            },
            reason: null,
            metadata: null,
            createdAt: '2026-11-30T09:00:00.000Z',
          },
        ],
        nextCursor: 'next',
      }),
    );

    const result = await gateway.listLog({ person: 'u1', action: 'user.muted' }, 'abc');

    expect(call().url).toBe(`${BASE}/moderation/log?person=u1&action=user.muted&cursor=abc`);
    const page = result.ok ? result.value : null;
    expect(page?.nextCursor).toBe('next');
    expect(page?.items[0]).toMatchObject({
      action: 'comment.hidden',
      details: { reasonCode: 'spam', closedReports: '2' },
      target: { parkingName: 'Parking Erlon' },
    });
    expect(page?.items[1]).toMatchObject({ action: 'unknown', details: {} });
  });
});
