import { describe, expect, it, vi } from 'vitest';
import type { GeolocationError } from '@application/ports/geolocation.port';
import type { Coordinates } from '@domain/geo/coordinates';
import { BrowserGeolocation } from '@infrastructure/browser/browser-geolocation';

const position = (latitude: number, longitude: number) =>
  ({ coords: { latitude, longitude } }) as GeolocationPosition;

/** Un faux `navigator.geolocation` : des fonctions espionnes, vérifiables sans être détachées. */
const fakeGeolocation = () => {
  const watchPosition = vi.fn<Geolocation['watchPosition']>().mockReturnValue(7);
  const clearWatch = vi.fn<Geolocation['clearWatch']>();
  const geolocation = { watchPosition, clearWatch } as unknown as Geolocation;
  return { geolocation, watchPosition, clearWatch };
};

describe('BrowserGeolocation.watch', () => {
  it('suit la position (haute précision, 10 s au plus) et s’arrête avec clearWatch', () => {
    const { geolocation, watchPosition, clearWatch } = fakeGeolocation();
    const seen: Coordinates[] = [];

    const stop = new BrowserGeolocation(geolocation).watch(
      (coordinates) => seen.push(coordinates),
      () => undefined,
    );
    const [onSuccess, , options] = watchPosition.mock.calls[0] ?? [];
    onSuccess?.(position(49.25, 4.03));
    onSuccess?.(position(49.26, 4.04));
    stop();

    expect(options).toEqual({ enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 });
    expect(seen.map((c) => c.toSnapshot())).toEqual([
      { latitude: 49.25, longitude: 4.03 },
      { latitude: 49.26, longitude: 4.04 },
    ]);
    expect(clearWatch).toHaveBeenCalledWith(7);
  });

  it('traduit un refus, et dit « non pris en charge » sans géolocalisation', () => {
    const { geolocation, watchPosition } = fakeGeolocation();
    const errors: GeolocationError[] = [];

    new BrowserGeolocation(geolocation).watch(
      () => undefined,
      (error) => errors.push(error),
    );
    const [, onError] = watchPosition.mock.calls[0] ?? [];
    onError?.({ code: 1 } as GeolocationPositionError);
    new BrowserGeolocation(undefined).watch(
      () => undefined,
      (error) => errors.push(error),
    );

    expect(errors.map((error) => error.reason)).toEqual(['denied', 'unsupported']);
  });
});
