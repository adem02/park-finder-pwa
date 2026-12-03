import type { Coordinates } from '@domain/geo/coordinates';
import type { Result } from '@domain/shared/result';

export class GeolocationError extends Error {
  readonly kind = 'Geolocation';

  constructor(readonly reason: 'denied' | 'unavailable' | 'timeout' | 'unsupported') {
    super(`Position indisponible (${reason}).`);
    this.name = 'GeolocationError';
  }
}

/** Arrête le suivi de la position. */
export type StopWatching = () => void;

export interface GeolocationPort {
  currentPosition(): Promise<Result<Coordinates, GeolocationError>>;
  /** Suit la position (le point qui bouge avec la personne) jusqu'à l'appel du retour. */
  watch(
    onPosition: (position: Coordinates) => void,
    onError: (error: GeolocationError) => void,
  ): StopWatching;
}
