import type { GeocodingGateway } from '@application/ports/geocoding.gateway';
import type { Place } from '@domain/destination/place';
import { ok } from '@domain/shared/result';

/** Quelques lieux de Reims, pour la démo et les tests. */
export const REIMS_PLACES: readonly Place[] = [
  {
    label: 'Gare de Reims',
    detail: 'Reims',
    coordinates: { latitude: 49.25958, longitude: 4.02429 },
  },
  {
    label: 'Cathédrale Notre-Dame de Reims',
    detail: 'Reims',
    coordinates: { latitude: 49.25358, longitude: 4.03404 },
  },
  {
    label: '12 Rue de Vesle',
    detail: '51100 Reims',
    coordinates: { latitude: 49.25574, longitude: 4.02961 },
  },
  {
    label: 'Rue de Talleyrand',
    detail: '51100 Reims',
    coordinates: { latitude: 49.25653, longitude: 4.03314 },
  },
  {
    label: 'Basilique Saint-Remi',
    detail: 'Reims',
    coordinates: { latitude: 49.24192, longitude: 4.04237 },
  },
];

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export class InMemoryGeocodingGateway implements GeocodingGateway {
  constructor(private readonly places: readonly Place[] = REIMS_PLACES) {}

  search(query: string) {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return Promise.resolve(
      ok(
        this.places.filter((place) => words.every((word) => normalize(place.label).includes(word))),
      ),
    );
  }
}
