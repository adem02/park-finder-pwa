import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  InvalidResponseError,
} from '@application/errors/gateway.errors';
import { FetchHttpClient } from '@infrastructure/http/fetch-http-client';
import { HttpTeamGateway } from '@infrastructure/http/http-team.gateway';

const BASE = 'https://api.parkfinder.test';

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const emptyResponse = (status = 204): Response => new Response(null, { status });

const gatewayWith = (response: Response) => {
  const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(response);
  const gateway = new HttpTeamGateway(
    new FetchHttpClient({ baseUrl: BASE, fetchFn, isOnline: () => true }),
  );
  const call = () => {
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    return {
      // FetchHttpClient passe toujours l'URL en texte.
      url: url as string,
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body,
    };
  };
  return { gateway, call };
};

/** Format exact de GET /admin/team (park-finder-api, PR #82 et #83). */
const member = (extra: Record<string, unknown> = {}) => ({
  userId: 'u-chef',
  username: 'chef',
  role: 'admin',
  grantedAt: '2026-11-01T10:00:00.000Z',
  grantedBy: { kind: 'user', id: 'u-patron', username: 'patron' },
  canRemove: true,
  capabilities: [],
  ...extra,
});

describe('HttpTeamGateway', () => {
  it('lit l’équipe : qui a nommé (membre ou workflow), capacités (inconnues ignorées)', async () => {
    const { gateway, call } = gatewayWith(
      jsonResponse({
        members: [
          member({
            userId: 'u-patron',
            username: 'patron',
            role: 'super_admin',
            grantedBy: { kind: 'workflow', login: 'ahmed' },
            canRemove: false,
          }),
          member({
            capabilities: [
              { name: 'sanctions.long', expiresAt: '2026-12-31T22:59:59.000Z' },
              { name: 'parkings.act_without_approval', expiresAt: null },
            ],
          }),
          // Un modérateur vu par un admin : pas de champ capabilities.
          member({
            userId: 'u-modo',
            username: 'modo',
            role: 'moderator',
            capabilities: undefined,
          }),
        ],
      }),
    );

    const result = await gateway.listTeam();

    expect(call()).toMatchObject({ url: `${BASE}/admin/team`, method: 'GET' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((item) => item.grantedBy)).toEqual([
      { kind: 'workflow', login: 'ahmed' },
      { kind: 'user', id: 'u-patron', username: 'patron' },
      { kind: 'user', id: 'u-patron', username: 'patron' },
    ]);
    expect(result.value[1]?.capabilities).toEqual([
      { name: 'sanctions.long', expiresAt: '2026-12-31T22:59:59.000Z' },
    ]);
    expect(result.value[2]?.capabilities).toEqual([]);
  });

  it('une réponse d’équipe malformée devient InvalidResponseError', async () => {
    const { gateway } = gatewayWith(jsonResponse({ members: [member({ role: 'user' })] }));

    const result = await gateway.listTeam();

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeInstanceOf(InvalidResponseError);
  });

  it('cherche par le paramètre q (encodé) et ne garde que les rôles connus à donner', async () => {
    const { gateway, call } = gatewayWith(
      jsonResponse({
        users: [
          {
            userId: 'u-karim',
            username: 'karim',
            role: 'user',
            isMuted: false,
            canAppointAs: ['moderator', 'admin', 'super_admin'],
          },
        ],
      }),
    );

    const result = await gateway.searchPeople('ka&r');

    const { url } = call();
    expect(new URL(url).pathname).toBe('/admin/users');
    expect(new URL(url).searchParams.get('q')).toBe('ka&r');
    expect(result.ok && result.value[0]?.canAppointAs).toEqual(['moderator', 'admin']);
  });

  it.each([
    ['moderator', '/admin/moderators/u%2F1'],
    ['admin', '/admin/admins/u%2F1'],
  ] as const)('nomme %s par PUT avec le motif', async (role, path) => {
    const { gateway, call } = gatewayWith(emptyResponse());

    const result = await gateway.appoint('u/1', role, 'Fiable');

    expect(result.ok).toBe(true);
    expect(call()).toEqual({ url: `${BASE}${path}`, method: 'PUT', body: { reason: 'Fiable' } });
  });

  it('retire par DELETE avec le motif dans le corps', async () => {
    const { gateway, call } = gatewayWith(emptyResponse());

    await gateway.remove('u1', 'admin', 'Départ');

    expect(call()).toEqual({
      url: `${BASE}/admin/admins/u1`,
      method: 'DELETE',
      body: { reason: 'Départ' },
    });
  });

  it('accorde une capacité : expiresAt seulement s’il y a une date de fin', async () => {
    const withEnd = gatewayWith(emptyResponse());
    await withEnd.gateway.grantCapability(
      'u1',
      'sanctions.long',
      '2026-12-31T22:59:59.000Z',
      'Fêtes',
    );
    expect(withEnd.call()).toEqual({
      url: `${BASE}/admin/admins/u1/capabilities/sanctions.long`,
      method: 'PUT',
      body: { reason: 'Fêtes', expiresAt: '2026-12-31T22:59:59.000Z' },
    });

    const endless = gatewayWith(emptyResponse());
    await endless.gateway.grantCapability('u1', 'moderators.manage', null, 'Confiance');
    expect(endless.call().body).toEqual({ reason: 'Confiance' });
  });

  it('sans motif : le corps ne porte pas de champ reason', async () => {
    const appoint = gatewayWith(emptyResponse());
    await appoint.gateway.appoint('u1', 'moderator', null);
    expect(appoint.call().body).toEqual({});

    const grant = gatewayWith(emptyResponse());
    await grant.gateway.grantCapability('u1', 'sanctions.long', '2026-12-31T22:59:59.000Z', null);
    expect(grant.call().body).toEqual({ expiresAt: '2026-12-31T22:59:59.000Z' });
  });

  it('retire une capacité par DELETE', async () => {
    const { gateway, call } = gatewayWith(emptyResponse());

    await gateway.revokeCapability('u1', 'moderators.manage', 'Fin du renfort');

    expect(call()).toEqual({
      url: `${BASE}/admin/admins/u1/capabilities/moderators.manage`,
      method: 'DELETE',
      body: { reason: 'Fin du renfort' },
    });
  });

  it.each([
    [409, 'CannotAppointMutedPersonException', ConflictError],
    [409, 'CapabilityForAdminsOnlyException', ConflictError],
    [400, 'InvalidCapabilityExpiryException', BadRequestError],
    [403, 'InsufficientRankException', ForbiddenError],
  ] as const)('un refus %i garde le code métier %s', async (status, code, type) => {
    const { gateway } = gatewayWith(
      jsonResponse({ statusCode: status, error: code, message: 'x' }, status),
    );

    const result = await gateway.grantCapability('u1', 'sanctions.long', null, 'x');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBeInstanceOf(type);
    expect((result.error as ConflictError).code).toBe(code);
  });
});
