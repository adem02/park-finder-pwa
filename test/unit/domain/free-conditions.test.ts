import { describe, expect, it } from 'vitest';
import {
  TOTALLY_FREE,
  formatMinutes,
  freeConditionsProblem,
  normalizeFreeConditions,
  summarizeFreeConditions,
  type FreeConditions,
} from '@domain/parking/free-conditions';

const partial = (changes: Partial<FreeConditions>): FreeConditions => ({
  ...TOTALLY_FREE,
  pricing: 'partial',
  ...changes,
});

describe('Gratuité partielle : résumé lisible', () => {
  it('« Gratuit » pour un lieu totalement gratuit', () => {
    expect(summarizeFreeConditions(TOTALLY_FREE)).toBe('Gratuit');
  });

  it('regroupe les créneaux des mêmes jours, et dit « toute la journée »', () => {
    expect(
      summarizeFreeConditions(
        partial({
          maxStayMinutes: 120,
          discRequired: true,
          freeWindows: [
            { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa'], from: '12:00', to: '14:00' },
            { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa'], from: '19:00', to: '09:00' },
            { days: ['su'], from: '00:00', to: '23:59' },
          ],
        }),
      ),
    ).toBe('Gratuit lun-sam 12 h-14 h et 19 h-9 h, dim toute la journée · 2 h max avec disque');
  });

  it('écrit les minutes gratuites et les jours épars', () => {
    expect(
      summarizeFreeConditions(
        partial({
          freeFirstMinutes: 30,
          freeWindows: [{ days: ['mo', 'we', 'fr'], from: '18:30', to: '20:00' }],
        }),
      ),
    ).toBe('Gratuit lun, mer, ven 18 h 30-20 h · 30 min gratuites');
  });

  it.each([
    [30, '30 min'],
    [60, '1 h'],
    [90, '1 h 30'],
    [1440, '24 h'],
  ])('%i minutes : « %s »', (minutes, text) => {
    expect(formatMinutes(minutes)).toBe(text);
  });

  it('« tous les jours » quand les 7 jours sont cochés', () => {
    expect(
      summarizeFreeConditions(
        partial({
          freeWindows: [
            { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'], from: '20:00', to: '08:00' },
          ],
        }),
      ),
    ).toBe('Gratuit tous les jours 20 h-8 h');
  });
});

describe('Gratuité partielle : ce qui empêche d’envoyer', () => {
  it('rien pour un lieu totalement gratuit ou des conditions valides', () => {
    expect(freeConditionsProblem(TOTALLY_FREE)).toBeNull();
    expect(freeConditionsProblem(partial({ freeFirstMinutes: 30 }))).toBeNull();
  });

  it.each([
    ['aucune condition', partial({}), 'no-condition'],
    ['3 minutes gratuites', partial({ freeFirstMinutes: 3 }), 'first-minutes-out-of-range'],
    ['une durée de 10 min', partial({ maxStayMinutes: 10 }), 'max-stay-out-of-range'],
    [
      'un disque sans durée',
      partial({ freeFirstMinutes: 30, discRequired: true }),
      'disc-without-max-stay',
    ],
    [
      'un créneau sans jour',
      partial({ freeWindows: [{ days: [], from: '12:00', to: '14:00' }] }),
      'invalid-window',
    ],
    [
      'un créneau de 12 h à 12 h',
      partial({ freeWindows: [{ days: ['mo'], from: '12:00', to: '12:00' }] }),
      'invalid-window',
    ],
  ])('%s', (_label, conditions, problem) => {
    expect(freeConditionsProblem(conditions)).toBe(problem);
  });

  it('envoie les jours dans l’ordre de la semaine, et rien pour un lieu totalement gratuit', () => {
    expect(
      normalizeFreeConditions(
        partial({ freeWindows: [{ days: ['su', 'mo'], from: '12:00', to: '14:00' }] }),
      ).freeWindows[0]?.days,
    ).toEqual(['mo', 'su']);
    expect(normalizeFreeConditions({ ...TOTALLY_FREE, freeFirstMinutes: 30 })).toEqual(
      TOTALLY_FREE,
    );
  });
});
