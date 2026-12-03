import { describe, expect, it } from 'vitest';
import { CAPABILITIES, TeamAccess, type CapabilityGrant } from '@domain/moderation/moderation';
import { MUTE_DURATIONS, allowedMuteDurations } from '@domain/moderation/team';
import {
  InvalidTeamReasonError,
  TEAM_REASON_MAX_LENGTH,
  capabilityRowsOf,
  dayOf,
  endOfDay,
  planCapabilityChanges,
  teamReason,
  type CapabilityRow,
} from '@domain/moderation/team-members';

describe('teamReason', () => {
  it('garde le motif sans les espaces autour', () => {
    expect(teamReason('  Très actif sur Reims  ')).toEqual({
      ok: true,
      value: 'Très actif sur Reims',
    });
  });

  it.each([
    ['vide', ''],
    ['fait d’espaces', '   '],
  ])('un motif %s veut dire « pas de motif » (facultatif)', (_label, raw) => {
    expect(teamReason(raw)).toEqual({ ok: true, value: null });
  });

  it('refuse un motif trop long', () => {
    const result = teamReason('x'.repeat(TEAM_REASON_MAX_LENGTH + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeInstanceOf(InvalidTeamReasonError);
  });

  it('accepte un motif de la longueur maximale', () => {
    expect(teamReason('x'.repeat(TEAM_REASON_MAX_LENGTH)).ok).toBe(true);
  });
});

describe('endOfDay et dayOf', () => {
  it('la fin du jour choisi retombe sur ce même jour, quel que soit le fuseau', () => {
    expect(dayOf(endOfDay('2026-12-15'))).toBe('2026-12-15');
    expect(dayOf(endOfDay('2027-01-01'))).toBe('2027-01-01');
  });
});

const until15 = endOfDay('2026-12-15');

describe('capabilityRowsOf', () => {
  it('une ligne par capacité connue, cochée si l’admin l’a, avec son jour de fin', () => {
    const rows = capabilityRowsOf(CAPABILITIES, [{ name: 'sanctions.long', expiresAt: until15 }]);

    expect(rows).toEqual([
      { name: 'moderators.manage', enabled: false, endDay: null },
      { name: 'sanctions.long', enabled: true, endDay: '2026-12-15' },
    ]);
  });

  it('une capacité sans fin donne une ligne cochée sans jour', () => {
    expect(
      capabilityRowsOf(CAPABILITIES, [{ name: 'moderators.manage', expiresAt: null }])[0],
    ).toEqual({
      name: 'moderators.manage',
      enabled: true,
      endDay: null,
    });
  });
});

describe('planCapabilityChanges', () => {
  const current: CapabilityGrant[] = [{ name: 'moderators.manage', expiresAt: until15 }];
  const rows = (
    manage: Partial<CapabilityRow> = {},
    long: Partial<CapabilityRow> = {},
  ): CapabilityRow[] => [
    { name: 'moderators.manage', enabled: true, endDay: '2026-12-15', ...manage },
    { name: 'sanctions.long', enabled: false, endDay: null, ...long },
  ];

  it('rien ne change : aucun appel', () => {
    expect(planCapabilityChanges(current, rows())).toEqual([]);
  });

  it('une case décochée retire la capacité', () => {
    expect(planCapabilityChanges(current, rows({ enabled: false }))).toEqual([
      { kind: 'revoke', name: 'moderators.manage' },
    ]);
  });

  it('une case cochée accorde, jusqu’au soir du jour choisi ou sans fin', () => {
    expect(
      planCapabilityChanges(current, rows({}, { enabled: true, endDay: '2026-12-31' })),
    ).toEqual([{ kind: 'grant', name: 'sanctions.long', expiresAt: endOfDay('2026-12-31') }]);
    expect(planCapabilityChanges(current, rows({}, { enabled: true }))).toEqual([
      { kind: 'grant', name: 'sanctions.long', expiresAt: null },
    ]);
  });

  it('un nouveau jour de fin ré-accorde avec cette date ; un jour effacé rend la capacité sans fin', () => {
    expect(planCapabilityChanges(current, rows({ endDay: '2026-12-20' }))).toEqual([
      { kind: 'grant', name: 'moderators.manage', expiresAt: endOfDay('2026-12-20') },
    ]);
    expect(planCapabilityChanges(current, rows({ endDay: null }))).toEqual([
      { kind: 'grant', name: 'moderators.manage', expiresAt: null },
    ]);
  });

  it('une case non cochée et non détenue ne fait rien, même avec un jour saisi', () => {
    expect(planCapabilityChanges([], rows({ enabled: false }, { endDay: '2026-12-20' }))).toEqual(
      [],
    );
  });

  it('plusieurs cases changées : un appel par case, dans l’ordre du formulaire', () => {
    expect(
      planCapabilityChanges(current, rows({ enabled: false }, { enabled: true })).map(
        (change) => `${change.kind}:${change.name}`,
      ),
    ).toEqual(['revoke:moderators.manage', 'grant:sanctions.long']);
  });
});

describe('TeamAccess et capacités', () => {
  it('l’onglet Équipe suit la permission moderators.manage, pas le rôle', () => {
    expect(TeamAccess.fromSnapshot({ role: 'admin', permissions: [] }).hasTeamTab()).toBe(false);
    expect(
      TeamAccess.fromSnapshot({ role: 'admin', permissions: ['moderators.manage'] }).hasTeamTab(),
    ).toBe(true);
    expect(
      TeamAccess.fromSnapshot({
        role: 'super_admin',
        permissions: ['moderators.manage'],
      }).hasTeamTab(),
    ).toBe(true);
  });

  it('expose les capacités reçues, vide par défaut', () => {
    const grants = [{ name: 'sanctions.long', expiresAt: null }] as const;
    expect(
      TeamAccess.fromSnapshot({ role: 'admin', permissions: [], capabilities: grants })
        .capabilities,
    ).toEqual(grants);
    expect(TeamAccess.fromSnapshot({ role: 'admin', permissions: [] }).capabilities).toEqual([]);
  });

  it('les durées de parole coupée : le plafond du rang, ou toutes avec sanctions.long', () => {
    expect(
      allowedMuteDurations(TeamAccess.fromSnapshot({ role: 'admin', permissions: [] })),
    ).toEqual(['24h', '7d', '30d']);
    expect(
      allowedMuteDurations(
        TeamAccess.fromSnapshot({ role: 'admin', permissions: ['sanctions.long'] }),
      ),
    ).toEqual(MUTE_DURATIONS);
  });
});
