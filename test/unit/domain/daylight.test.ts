import { describe, expect, it } from 'vitest';
import { civilTwilight } from '@domain/geo/daylight';

const REIMS = { latitude: 49.2583, longitude: 4.0317 };
const THREE_MINUTES = 3 * 60_000;

/** Références : bibliothèque astral (aube et crépuscule civils, soleil à −6°), en UTC. */
const expectAround = (actual: Date, expectedIso: string) =>
  expect(Math.abs(actual.getTime() - new Date(expectedIso).getTime())).toBeLessThanOrEqual(
    THREE_MINUTES,
  );

describe('civilTwilight', () => {
  it.each([
    ['2026-12-05', '2026-12-05T06:44Z', '2026-12-05T16:23Z'],
    ['2026-12-21', '2026-12-21T06:58Z', '2026-12-21T16:25Z'],
    ['2026-06-21', '2026-06-21T02:54Z', '2026-06-21T20:36Z'],
    ['2026-03-20', '2026-03-20T05:14Z', '2026-03-20T18:28Z'],
  ])('donne l’aube et le crépuscule civils à Reims le %s', (day, dawn, dusk) => {
    const twilight = civilTwilight(new Date(`${day}T12:00Z`), REIMS);

    expect(twilight.kind).toBe('normal');
    if (twilight.kind !== 'normal') return;
    expectAround(twilight.dawn, dawn);
    expectAround(twilight.dusk, dusk);
  });

  it('reconnaît le jour polaire, sans crépuscule', () => {
    const tromso = { latitude: 69.65, longitude: 18.96 };

    expect(civilTwilight(new Date('2026-06-21T12:00Z'), tromso)).toEqual({ kind: 'polar-day' });
  });

  it('reconnaît la nuit polaire, sans aube', () => {
    const nyAlesund = { latitude: 78.92, longitude: 11.93 };

    expect(civilTwilight(new Date('2026-12-21T12:00Z'), nyAlesund)).toEqual({
      kind: 'polar-night',
    });
  });
});
