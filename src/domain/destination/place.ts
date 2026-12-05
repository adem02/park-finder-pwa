import type { CoordinatesSnapshot } from '../geo/coordinates';

/** Une destination : adresse ou lieu trouvé, ou lieu enregistré (Maison, Travail). */
export interface Place {
  readonly label: string;
  /** Précision sous le libellé (ville, code postal), ou null. */
  readonly detail: string | null;
  readonly coordinates: CoordinatesSnapshot;
}

/** Marche à pied : 80 m par minute (environ 4,8 km/h), à vol d'oiseau. */
export const WALKING_METERS_PER_MINUTE = 80;

export const walkingMinutes = (meters: number): number =>
  Math.max(1, Math.ceil(meters / WALKING_METERS_PER_MINUTE));
