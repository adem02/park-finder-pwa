import { describe, expect, it } from 'vitest';
import { resolveTheme } from '@ui/theme/theme';

const REIMS = { latitude: 49.2583, longitude: 4.0317 };
const THREE_MINUTES = 3 * 60_000;

const near = (actual: Date | null, expectedIso: string) => {
  expect(actual).not.toBeNull();
  expect(Math.abs((actual?.getTime() ?? 0) - new Date(expectedIso).getTime())).toBeLessThanOrEqual(
    THREE_MINUTES,
  );
};

const auto = (nowIso: string, position: typeof REIMS | null = REIMS) =>
  resolveTheme({ preference: 'auto', now: new Date(nowIso), position, systemPrefersDark: false });

describe('resolveTheme', () => {
  it.each([
    ['soleil', false, 'soleil'],
    ['lune', false, 'lune'],
    ['systeme', true, 'lune'],
    ['systeme', false, 'soleil'],
  ] as const)('applique la préférence « %s » sans échéance', (preference, dark, theme) => {
    const resolved = resolveTheme({
      preference,
      now: new Date('2026-12-05T10:00Z'),
      position: REIMS,
      systemPrefersDark: dark,
    });

    expect(resolved).toEqual({ theme, until: null });
  });

  it('en automatique, est en Soleil le jour jusqu’au crépuscule', () => {
    const resolved = auto('2026-12-05T10:00Z');

    expect(resolved.theme).toBe('soleil');
    near(resolved.until, '2026-12-05T16:23Z');
  });

  it('en automatique, est en Lune le soir jusqu’à l’aube du lendemain', () => {
    const resolved = auto('2026-12-05T17:00Z');

    expect(resolved.theme).toBe('lune');
    near(resolved.until, '2026-12-06T06:45Z');
  });

  it('en automatique, est en Lune avant l’aube jusqu’à l’aube', () => {
    const resolved = auto('2026-12-05T05:00Z');

    expect(resolved.theme).toBe('lune');
    near(resolved.until, '2026-12-05T06:44Z');
  });

  it('sans position connue, calcule à Reims', () => {
    expect(auto('2026-12-05T17:00Z', null)).toEqual(auto('2026-12-05T17:00Z'));
  });

  it('pendant le jour polaire, reste en Soleil et recalcule le lendemain', () => {
    const resolved = auto('2026-06-21T12:00Z', { latitude: 69.65, longitude: 18.96 });

    expect(resolved).toEqual({ theme: 'soleil', until: new Date('2026-06-22T00:00Z') });
  });

  it.each([
    // Nouméa (UTC+11), 5 décembre, 6 h et 21 h locales ; Papeete (UTC−10), 15 h et 21 h locales.
    ['Nouméa le matin', { latitude: -22.27, longitude: 166.44 }, '2026-12-04T19:00Z', 'soleil'],
    ['Nouméa le soir', { latitude: -22.27, longitude: 166.44 }, '2026-12-05T10:00Z', 'lune'],
    [
      'Papeete l’après-midi',
      { latitude: -17.53, longitude: -149.57 },
      '2026-12-06T01:00Z',
      'soleil',
    ],
    ['Papeete le soir', { latitude: -17.53, longitude: -149.57 }, '2026-12-06T07:00Z', 'lune'],
  ] as const)(
    'reste juste loin de Greenwich (%s), avec une échéance à venir',
    (_, position, nowIso, theme) => {
      const resolved = auto(nowIso, position);

      expect(resolved.theme).toBe(theme);
      expect(resolved.until!.getTime()).toBeGreaterThan(new Date(nowIso).getTime());
    },
  );
});
