import type { Coordinates } from '@domain/geo/coordinates';
import type {
  GeolocationError,
  GeolocationPort,
  StopWatching,
} from '../ports/geolocation.port';

/** Suivre la position de la personne pour le point de la carte (aucun appel au serveur). */
export class WatchUserPosition {
  constructor(private readonly geolocation: GeolocationPort) {}

  execute(
    onPosition: (position: Coordinates) => void,
    onError: (error: GeolocationError) => void,
  ): StopWatching {
    return this.geolocation.watch(onPosition, onError);
  }
}
