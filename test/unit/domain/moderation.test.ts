import { describe, expect, it } from 'vitest';
import { ModerationPanel, TeamAccess } from '@domain/moderation/moderation';
import { ParkingDetails } from '@domain/parking/parking-details';
import { someParkingDetails } from '../../support/parking.builder';

const NOW = new Date('2026-11-30T12:00:00Z');
const inHours = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString();

describe('TeamAccess', () => {
  it('ne fait d’un utilisateur ordinaire ni un membre de l’équipe ni un détenteur de permission', () => {
    const access = TeamAccess.plainUser();

    expect(access.isTeamMember()).toBe(false);
    expect(access.can('comment.hide')).toBe(false);
  });

  it('reconnaît un modérateur et ses permissions', () => {
    const access = TeamAccess.fromSnapshot({ role: 'moderator', permissions: ['comment.hide'] });

    expect(access.isTeamMember()).toBe(true);
    expect(access.can('comment.hide')).toBe(true);
    expect(access.can('moderators.manage')).toBe(false);
  });
});

describe('ModerationPanel', () => {
  const mute = (endsAt: string | null) => ({
    id: 's-1',
    type: 'mute' as const,
    reason: 'Insultes',
    startsAt: inHours(-1),
    endsAt,
  });

  it('trouve une parole coupée en cours, sans date de fin comprise', () => {
    expect(
      ModerationPanel.fromSnapshot({ sanctions: [mute(inHours(2))], decisions: [] }).activeMute(NOW)
        ?.id,
    ).toBe('s-1');
    expect(
      ModerationPanel.fromSnapshot({ sanctions: [mute(null)], decisions: [] }).activeMute(NOW),
    ).not.toBeNull();
  });

  it('ignore une parole coupée échue et un simple avertissement', () => {
    const warning = { ...mute(null), type: 'warning' as const };
    const panel = ModerationPanel.fromSnapshot({
      sanctions: [mute(inHours(-1)), warning],
      decisions: [],
    });

    expect(panel.activeMute(NOW)).toBeNull();
    expect(panel.isEmpty()).toBe(false);
    expect(ModerationPanel.empty().isEmpty()).toBe(true);
  });
});

describe('ParkingDetails et la modération', () => {
  it('ne compte que les photos visibles pour les places restantes (comme l’API)', () => {
    const parking = someParkingDetails({
      photos: [
        { id: 'a', url: 'a', isMine: true },
        { id: 'b', url: 'b', isMine: true, moderation: { reason: 'spam', note: null } },
      ],
    });

    expect(parking.remainingPhotoSlots).toBe(2);
  });

  it('garde « à vérifier » à travers un snapshot (cache React Query)', () => {
    const verification = { reason: 'paying' as const, note: 'Panneau', since: NOW.toISOString() };
    const parking = someParkingDetails({ verification });

    expect(ParkingDetails.fromSnapshot(parking.toSnapshot()).verification).toEqual(verification);
    expect(someParkingDetails().verification).toBeNull();
  });
});
