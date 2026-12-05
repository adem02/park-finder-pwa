import {
  MAX_RECENT_PLACES,
  type PlacesStore,
  type SavedPlaces,
} from '@application/ports/places.store';
import type { Place } from '@domain/destination/place';

const KEY = 'placegratos:places';
const VERSION = 1;
const EMPTY: SavedPlaces = { home: null, work: null, recents: [] };

const asPlace = (value: unknown): Place | null => {
  if (!value || typeof value !== 'object') return null;
  const { label, detail, coordinates } = value as Record<string, unknown>;
  const point = coordinates as Record<string, unknown> | undefined;
  if (
    typeof label !== 'string' ||
    typeof point?.latitude !== 'number' ||
    typeof point.longitude !== 'number'
  ) {
    return null;
  }
  return {
    label,
    detail: typeof detail === 'string' ? detail : null,
    coordinates: { latitude: point.latitude, longitude: point.longitude },
  };
};

const samePlace = (a: Place, b: Place) =>
  a.label === b.label &&
  a.coordinates.latitude === b.coordinates.latitude &&
  a.coordinates.longitude === b.coordinates.longitude;

/**
 * Maison, Travail et destinations récentes, gardées sur l'appareil seulement (rien n'est envoyé
 * au serveur) ; au mieux : stockage bloqué ou abîmé → listes vides, sans erreur.
 */
export class LocalPlacesStore implements PlacesStore {
  constructor(private readonly injected?: Storage | null) {}

  private get storage(): Storage | null {
    try {
      return this.injected === undefined ? (globalThis.localStorage ?? null) : this.injected;
    } catch {
      return null;
    }
  }

  read(): SavedPlaces {
    try {
      const raw = this.storage?.getItem(KEY);
      const value = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
      if (!value || value.v !== VERSION) return EMPTY;
      const recents = Array.isArray(value.recents) ? value.recents.map(asPlace) : [];
      return {
        home: asPlace(value.home),
        work: asPlace(value.work),
        recents: recents
          .filter((place): place is Place => place !== null)
          .slice(0, MAX_RECENT_PLACES),
      };
    } catch {
      return EMPTY;
    }
  }

  saveHome(place: Place | null): void {
    this.write({ ...this.read(), home: place });
  }

  saveWork(place: Place | null): void {
    this.write({ ...this.read(), work: place });
  }

  addRecent(place: Place): void {
    const saved = this.read();
    const recents = [place, ...saved.recents.filter((p) => !samePlace(p, place))];
    this.write({ ...saved, recents: recents.slice(0, MAX_RECENT_PLACES) });
  }

  private write(places: SavedPlaces): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify({ v: VERSION, ...places }));
    } catch {
      // Stockage plein ou interdit : la liste vaut pour cette visite seulement.
    }
  }
}
