import {
  MAX_RECENT_PLACES,
  type PlacesStore,
  type SavedPlaces,
} from '@application/ports/places.store';
import type { Place } from '@domain/destination/place';

/** Lieux en mémoire, pour les tests. */
export class InMemoryPlacesStore implements PlacesStore {
  private places: SavedPlaces;

  constructor(initial: Partial<SavedPlaces> = {}) {
    this.places = { home: null, work: null, recents: [], ...initial };
  }

  read(): SavedPlaces {
    return this.places;
  }

  saveHome(place: Place | null): void {
    this.places = { ...this.places, home: place };
  }

  saveWork(place: Place | null): void {
    this.places = { ...this.places, work: place };
  }

  addRecent(place: Place): void {
    const recents = [place, ...this.places.recents.filter((p) => p.label !== place.label)];
    this.places = { ...this.places, recents: recents.slice(0, MAX_RECENT_PLACES) };
  }
}
