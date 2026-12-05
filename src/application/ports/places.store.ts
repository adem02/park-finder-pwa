import type { Place } from '@domain/destination/place';

/** Lieux de la personne, gardés sur l'appareil seulement : Maison, Travail, destinations récentes. */
export interface SavedPlaces {
  readonly home: Place | null;
  readonly work: Place | null;
  /** Les plus récentes d'abord. */
  readonly recents: readonly Place[];
}

export const MAX_RECENT_PLACES = 5;

export interface PlacesStore {
  read(): SavedPlaces;
  saveHome(place: Place | null): void;
  saveWork(place: Place | null): void;
  /** Ajoute en tête (sans doublon), en gardant les 5 dernières. */
  addRecent(place: Place): void;
}
