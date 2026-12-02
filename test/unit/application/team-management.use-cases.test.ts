import { describe, expect, it, vi, type Mock } from 'vitest';
import { ConflictError } from '@application/errors/gateway.errors';
import {
  AppointTeamMember,
  CapabilityUpdateFailure,
  RemoveTeamMember,
  SearchPeople,
  UpdateCapabilities,
} from '@application/moderation/team-management.use-cases';
import type { TeamGateway } from '@application/ports/team.gateway';
import { InvalidTeamReasonError, type CapabilityRow } from '@domain/moderation/team-members';
import { err, ok } from '@domain/shared/result';

/** Des fonctions espionnes (et non des méthodes) : on peut les vérifier sans les détacher. */
const aGateway = (overrides: Partial<Record<keyof TeamGateway, Mock>> = {}) => ({
  listTeam: vi.fn().mockResolvedValue(ok([])),
  searchPeople: vi.fn().mockResolvedValue(ok([])),
  appoint: vi.fn().mockResolvedValue(ok(undefined)),
  remove: vi.fn().mockResolvedValue(ok(undefined)),
  grantCapability: vi.fn().mockResolvedValue(ok(undefined)),
  revokeCapability: vi.fn().mockResolvedValue(ok(undefined)),
  ...overrides,
});

const asPort = (gateway: ReturnType<typeof aGateway>) => gateway as unknown as TeamGateway;

describe('SearchPeople', () => {
  it('ne cherche pas sous 2 caractères (l’API refuserait)', async () => {
    const gateway = aGateway();

    expect(await new SearchPeople(asPort(gateway)).execute(' k ')).toEqual(ok([]));
    expect(gateway.searchPeople).not.toHaveBeenCalled();
  });

  it('cherche le texte sans les espaces autour', async () => {
    const gateway = aGateway();

    await new SearchPeople(asPort(gateway)).execute('  ka ');

    expect(gateway.searchPeople).toHaveBeenCalledWith('ka', undefined);
  });
});

describe('AppointTeamMember et RemoveTeamMember', () => {
  it.each([
    ['nommer', (gateway: TeamGateway) => new AppointTeamMember(gateway), 'appoint'],
    ['retirer', (gateway: TeamGateway) => new RemoveTeamMember(gateway), 'remove'],
  ] as const)('%s sans motif : l’appel part sans motif (null)', async (_label, build, method) => {
    const gateway = aGateway();

    const result = await build(asPort(gateway)).execute({
      userId: 'u1',
      role: 'moderator',
      reason: '  ',
    });

    expect(result.ok).toBe(true);
    expect(gateway[method]).toHaveBeenCalledWith('u1', 'moderator', null);
  });

  it.each([
    ['nommer', (gateway: TeamGateway) => new AppointTeamMember(gateway), 'appoint'],
    ['retirer', (gateway: TeamGateway) => new RemoveTeamMember(gateway), 'remove'],
  ] as const)('%s refuse un motif trop long, sans appeler l’API', async (_label, build, method) => {
    const gateway = aGateway();

    const result = await build(asPort(gateway)).execute({
      userId: 'u1',
      role: 'moderator',
      reason: 'x'.repeat(501),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeInstanceOf(InvalidTeamReasonError);
    expect(gateway[method]).not.toHaveBeenCalled();
  });

  it('envoie le motif nettoyé', async () => {
    const gateway = aGateway();

    await new AppointTeamMember(asPort(gateway)).execute({
      userId: 'u1',
      role: 'admin',
      reason: ' Fiable ',
    });

    expect(gateway.appoint).toHaveBeenCalledWith('u1', 'admin', 'Fiable');
  });
});

describe('UpdateCapabilities', () => {
  const rows: CapabilityRow[] = [
    { name: 'moderators.manage', enabled: false, endDay: null },
    { name: 'sanctions.long', enabled: true, endDay: null },
  ];
  const current = [{ name: 'moderators.manage' as const, expiresAt: null }];

  it('rien n’a changé : aucun appel, même sans motif', async () => {
    const gateway = aGateway();

    const result = await new UpdateCapabilities(asPort(gateway)).execute({
      userId: 'u1',
      current,
      rows: [
        { name: 'moderators.manage', enabled: true, endDay: null },
        { name: 'sanctions.long', enabled: false, endDay: null },
      ],
      reason: '',
    });

    expect(result).toEqual(ok(0));
    expect(gateway.revokeCapability).not.toHaveBeenCalled();
    expect(gateway.grantCapability).not.toHaveBeenCalled();
  });

  it('sans motif : les appels partent sans motif (null)', async () => {
    const gateway = aGateway();

    const result = await new UpdateCapabilities(asPort(gateway)).execute({
      userId: 'u1',
      current,
      rows,
      reason: '',
    });

    expect(result).toEqual(ok(2));
    expect(gateway.revokeCapability).toHaveBeenCalledWith('u1', 'moderators.manage', null);
    expect(gateway.grantCapability).toHaveBeenCalledWith('u1', 'sanctions.long', null, null);
  });

  it('un appel par case changée, dans l’ordre, avec le même motif', async () => {
    const gateway = aGateway();

    const result = await new UpdateCapabilities(asPort(gateway)).execute({
      userId: 'u1',
      current,
      rows,
      reason: 'Renfort pour les fêtes',
    });

    expect(result).toEqual(ok(2));
    expect(gateway.revokeCapability).toHaveBeenCalledWith(
      'u1',
      'moderators.manage',
      'Renfort pour les fêtes',
    );
    expect(gateway.grantCapability).toHaveBeenCalledWith(
      'u1',
      'sanctions.long',
      null,
      'Renfort pour les fêtes',
    );
  });

  it('s’arrête au premier refus et dit lequel, et combien sont passés avant', async () => {
    const refusal = new ConflictError('not admin', 'CapabilityForAdminsOnlyException');
    const gateway = aGateway({ grantCapability: vi.fn().mockResolvedValue(err(refusal)) });

    const result = await new UpdateCapabilities(asPort(gateway)).execute({
      userId: 'u1',
      current,
      rows,
      reason: 'Renfort',
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBeInstanceOf(CapabilityUpdateFailure);
    const failure = result.error as CapabilityUpdateFailure;
    expect(failure.change).toEqual({ kind: 'grant', name: 'sanctions.long', expiresAt: null });
    expect(failure.error).toBe(refusal);
    expect(failure.applied).toBe(1);
  });

  it('un refus au premier appel n’envoie pas les suivants', async () => {
    const gateway = aGateway({
      revokeCapability: vi.fn().mockResolvedValue(err(new ConflictError('x', 'X'))),
    });

    await new UpdateCapabilities(asPort(gateway)).execute({
      userId: 'u1',
      current,
      rows,
      reason: 'Renfort',
    });

    expect(gateway.grantCapability).not.toHaveBeenCalled();
  });
});
