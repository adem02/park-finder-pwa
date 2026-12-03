import { describe, expect, it } from 'vitest';
import { Coordinates } from '@domain/geo/coordinates';
import { LIST_REFRESH_DISTANCE_METERS, shouldRefreshSearch } from '@domain/geo/live-position';

const north = (meters: number) =>
  Coordinates.fromSnapshot({ latitude: 49.2577 + meters / 111_000, longitude: 4.0287 });

describe('Position en direct : quand relancer la recherche de la Liste', () => {
  it('cherche dès la première position', () => {
    expect(shouldRefreshSearch(null, north(0))).toBe(true);
  });

  it.each([
    [0, false],
    [120, false],
    [LIST_REFRESH_DISTANCE_METERS - 20, false],
    [LIST_REFRESH_DISTANCE_METERS + 20, true],
    [2000, true],
  ])('après %i m : %s', (meters, refresh) => {
    expect(shouldRefreshSearch(north(0), north(meters))).toBe(refresh);
  });
});
