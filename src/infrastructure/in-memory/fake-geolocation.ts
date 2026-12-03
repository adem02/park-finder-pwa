import {
  GeolocationError,
  type GeolocationPort,
  type StopWatching,
} from '@application/ports/geolocation.port';
import type { Coordinates } from '@domain/geo/coordinates';
import { err, ok, type Result } from '@domain/shared/result';

type Watcher = {
  onPosition: (position: Coordinates) => void;
  onError: (error: GeolocationError) => void;
};

/** Géolocalisation de démo et de test : une position fixe, ou un refus ; `moveTo` simule un trajet. */
export class FakeGeolocation implements GeolocationPort {
  private readonly watchers = new Set<Watcher>();

  private constructor(private result: Result<Coordinates, GeolocationError>) {}

  static at(position: Coordinates): FakeGeolocation {
    return new FakeGeolocation(ok(position));
  }

  static failing(reason: GeolocationError['reason']): FakeGeolocation {
    return new FakeGeolocation(err(new GeolocationError(reason)));
  }

  currentPosition(): Promise<Result<Coordinates, GeolocationError>> {
    return Promise.resolve(this.result);
  }

  watch(
    onPosition: (position: Coordinates) => void,
    onError: (error: GeolocationError) => void,
  ): StopWatching {
    const watcher = { onPosition, onError };
    this.watchers.add(watcher);
    // Comme le navigateur : la première position arrive après coup.
    queueMicrotask(() => {
      if (!this.watchers.has(watcher)) return;
      if (this.result.ok) onPosition(this.result.value);
      else onError(this.result.error);
    });
    return () => this.watchers.delete(watcher);
  }

  /** La personne se déplace : chaque suivi en cours reçoit la nouvelle position. */
  moveTo(position: Coordinates): void {
    this.result = ok(position);
    for (const watcher of this.watchers) watcher.onPosition(position);
  }

  /** Nombre de suivis en cours (le suivi s'arrête quand l'app passe en arrière-plan). */
  get watching(): number {
    return this.watchers.size;
  }
}
