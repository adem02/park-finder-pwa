import { describe, expect, it } from 'vitest';
import { describeFreeStatus } from '@ui/features/parking/free-status-text';

const paris = (iso: string) => new Date(`${iso}+01:00`);
const NOW = paris('2026-12-04T12:40:00'); // vendredi

describe('describeFreeStatus', () => {
  it('toujours gratuit', () => {
    expect(describeFreeStatus({ kind: 'always' }, NOW)).toEqual({
      paid: false,
      main: '24 h/24',
      detail: 'sans limite de durée',
    });
  });

  it('gratuit jusqu’à une heure du jour', () => {
    expect(
      describeFreeStatus(
        { kind: 'free-now', until: paris('2026-12-04T14:00:00'), remainingMinutes: 80 },
        NOW,
      ),
    ).toEqual({ paid: false, main: 'encore 1 h 20', detail: 'jusqu’à 14 h' });
  });

  it('gratuit jusqu’au lendemain, ou jusqu’à minuit d’un autre jour', () => {
    const evening = paris('2026-12-04T19:40:00');
    expect(
      describeFreeStatus(
        { kind: 'free-now', until: paris('2026-12-05T09:00:00'), remainingMinutes: 800 },
        evening,
      ).detail,
    ).toBe('jusqu’à 9 h demain');
    expect(
      describeFreeStatus(
        { kind: 'free-now', until: paris('2026-12-07T00:00:00'), remainingMinutes: 1680 },
        paris('2026-12-05T20:00:00'),
      ).detail,
    ).toBe('jusqu’à dimanche minuit');
  });

  it('payant maintenant, gratuit plus tard', () => {
    expect(
      describeFreeStatus(
        { kind: 'paid-now', freeFrom: paris('2026-12-04T19:00:00'), inMinutes: 100 },
        paris('2026-12-04T17:20:00'),
      ),
    ).toEqual({ paid: true, main: 'gratuit dès 19 h', detail: 'dans 1 h 40' });
  });

  it('une durée comptée depuis l’arrivée', () => {
    expect(describeFreeStatus({ kind: 'first-minutes', minutes: 30 }, NOW)).toEqual({
      paid: false,
      main: '30 min',
      detail: 'puis payant',
    });
    expect(describeFreeStatus({ kind: 'max-stay', minutes: 90, disc: true }, NOW)).toEqual({
      paid: false,
      main: '1 h 30 max',
      detail: 'avec disque',
    });
    expect(describeFreeStatus({ kind: 'max-stay', minutes: 120, disc: false }, NOW).detail).toBe(
      'sans disque',
    );
  });

  it('dit le jour quand le prochain créneau tombe le même jour la semaine suivante', () => {
    // Samedi 20 h, gratuit seulement le samedi de 14 h à 19 h : la semaine prochaine.
    expect(
      describeFreeStatus(
        { kind: 'paid-now', freeFrom: paris('2026-12-12T14:00:00'), inMinutes: 162 * 60 },
        paris('2026-12-05T20:00:00'),
      ),
    ).toEqual({ paid: true, main: 'gratuit dès samedi prochain 14 h', detail: 'dans 6 j 18 h' });
  });

  it('compte en jours au-delà de 24 h', () => {
    // Lundi 10 h, gratuit seulement le dimanche.
    expect(
      describeFreeStatus(
        { kind: 'paid-now', freeFrom: paris('2026-12-13T00:00:00'), inMinutes: 134 * 60 },
        paris('2026-12-07T10:00:00'),
      ),
    ).toEqual({ paid: true, main: 'gratuit dès samedi minuit', detail: 'dans 5 j 14 h' });
    expect(
      describeFreeStatus(
        { kind: 'free-now', until: paris('2026-12-07T00:00:00'), remainingMinutes: 28 * 60 },
        paris('2026-12-05T20:00:00'),
      ).main,
    ).toBe('encore 1 j 4 h');
  });
});
