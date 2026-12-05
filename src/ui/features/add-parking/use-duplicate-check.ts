import { useMemo } from 'react';
import { Coordinates, type CoordinatesSnapshot } from '@domain/geo/coordinates';
import { DUPLICATE_RADIUS_BY_KIND, type ParkingKind } from '@domain/parking/parking-kind';
import { ParkingFilters } from '@domain/search/parking-filters';
import { useNearbyParkings } from '../search/use-nearby-parkings';

/** 500 m autour du repère couvrent largement les 50 m de la règle anti-doublon de l'API. */
const NEIGHBOURS = ParkingFilters.fromSnapshot({
  radiusMeters: 500,
  minSpots: 0,
  availableOnly: false,
  verifiedOnly: false,
  pricing: 'all',
  sort: 'distance',
});

/**
 * Lieux voisins du repère et, s'il y en a un trop près (50 m pour un parking, 15 m pour des
 * places en rue, comme l'API), ce doublon : on prévient dès l'étape 1 au lieu de laisser l'API
 * refuser après la saisie.
 */
export function useDuplicateCheck(center: CoordinatesSnapshot | null, kind: ParkingKind) {
  const neighbours = useNearbyParkings(center, NEIGHBOURS);

  const duplicate = useMemo(() => {
    if (!center) return null;
    const point = Coordinates.fromSnapshot(center);
    const parking =
      neighbours.data?.find(
        (candidate) => candidate.coordinates.distanceTo(point) < DUPLICATE_RADIUS_BY_KIND[kind],
      ) ?? null;
    return parking ? { parking, distanceMeters: parking.coordinates.distanceTo(point) } : null;
  }, [neighbours.data, center, kind]);

  return { neighbours: neighbours.data ?? [], duplicate };
}
