import { describe, expect, it } from 'vitest';
import {
  TOTALLY_FREE,
  freeSegmentsOfDay,
  freeStatusAt,
  parisClock,
  type FreeConditions,
} from '@domain/parking/free-conditions';

/** Boulevard Lundy : lun–sam 12–14 h et 19–9 h, dimanche toute la journée, 2 h max avec disque. */
const LUNDY: FreeConditions = {
  pricing: 'partial',
  freeFirstMinutes: null,
  maxStayMinutes: 120,
  discRequired: true,
  freeWindows: [
    { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa'], from: '12:00', to: '14:00' },
    { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa'], from: '19:00', to: '09:00' },
    { days: ['su'], from: '00:00', to: '23:59' },
  ],
};

/** Un instant donné en heure de Paris (hiver, UTC+1). */
const paris = (iso: string) => new Date(`${iso}+01:00`);

describe('parisClock', () => {
  it('donne le jour et l’heure de France, quel que soit le fuseau du téléphone', () => {
    expect(parisClock(new Date('2026-07-03T10:40:00Z'))).toEqual({
      day: 'fr',
      minutes: 12 * 60 + 40,
    });
    expect(parisClock(paris('2026-12-06T00:30:00'))).toEqual({ day: 'su', minutes: 30 });
  });
});

describe('freeStatusAt', () => {
  it('vendredi 12 h 40 : gratuit encore 1 h 20, jusqu’à 14 h', () => {
    const status = freeStatusAt(LUNDY, paris('2026-12-04T12:40:00'));

    expect(status).toEqual({
      kind: 'free-now',
      until: paris('2026-12-04T14:00:00'),
      remainingMinutes: 80,
    });
  });

  it('vendredi 17 h 20 : payant, gratuit dans 1 h 40', () => {
    expect(freeStatusAt(LUNDY, paris('2026-12-04T17:20:00'))).toEqual({
      kind: 'paid-now',
      freeFrom: paris('2026-12-04T19:00:00'),
      inMinutes: 100,
    });
  });

  it('vendredi 19 h 40 : gratuit jusqu’au lendemain 9 h', () => {
    expect(freeStatusAt(LUNDY, paris('2026-12-04T19:40:00'))).toMatchObject({
      kind: 'free-now',
      until: paris('2026-12-05T09:00:00'),
      remainingMinutes: 13 * 60 + 20,
    });
  });

  it('samedi 20 h : la nuit et le dimanche entier se raccrochent, gratuit jusqu’à dimanche minuit', () => {
    expect(freeStatusAt(LUNDY, paris('2026-12-05T20:00:00'))).toMatchObject({
      kind: 'free-now',
      until: paris('2026-12-07T00:00:00'),
    });
  });

  it('totalement gratuit, ou gratuit à toute heure : toujours', () => {
    const allDay: FreeConditions = {
      ...LUNDY,
      maxStayMinutes: null,
      discRequired: false,
      freeWindows: [
        { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'], from: '00:00', to: '23:59' },
      ],
    };

    expect(freeStatusAt(TOTALLY_FREE, paris('2026-12-04T12:00:00'))).toEqual({ kind: 'always' });
    expect(freeStatusAt(allDay, paris('2026-12-04T12:00:00'))).toEqual({ kind: 'always' });
  });

  it('gratuit à toute heure mais limité (zone bleue) : la durée maximale prime', () => {
    const blueZone: FreeConditions = {
      ...LUNDY,
      maxStayMinutes: 90,
      discRequired: true,
      freeWindows: [
        { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'], from: '00:00', to: '23:59' },
      ],
    };

    expect(freeStatusAt(blueZone, paris('2026-12-04T12:00:00'))).toEqual({
      kind: 'max-stay',
      minutes: 90,
      disc: true,
    });
  });

  it('premières minutes gratuites, ou durée maximale, sans créneau', () => {
    const minutes: FreeConditions = { ...TOTALLY_FREE, pricing: 'partial', freeFirstMinutes: 30 };
    const disc: FreeConditions = {
      ...TOTALLY_FREE,
      pricing: 'partial',
      maxStayMinutes: 90,
      discRequired: true,
    };

    expect(freeStatusAt(minutes, paris('2026-12-04T12:00:00'))).toEqual({
      kind: 'first-minutes',
      minutes: 30,
    });
    expect(freeStatusAt(disc, paris('2026-12-04T12:00:00'))).toEqual({
      kind: 'max-stay',
      minutes: 90,
      disc: true,
    });
  });
});

describe('freeSegmentsOfDay', () => {
  it('coupe à minuit les créneaux qui la passent', () => {
    // Le créneau 19 h → 9 h commence du lundi au samedi : il déborde sur mardi… et dimanche matin.
    expect(freeSegmentsOfDay(LUNDY, 'mo')).toEqual([
      { from: 720, to: 840 },
      { from: 1140, to: 1440 },
    ]);
    expect(freeSegmentsOfDay(LUNDY, 'tu')).toEqual([
      { from: 0, to: 540 },
      { from: 720, to: 840 },
      { from: 1140, to: 1440 },
    ]);
    expect(freeSegmentsOfDay(LUNDY, 'su')).toEqual([{ from: 0, to: 1440 }]);
    expect(freeSegmentsOfDay(TOTALLY_FREE, 'we')).toEqual([{ from: 0, to: 1440 }]);
  });
});
