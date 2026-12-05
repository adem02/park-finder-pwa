import type { ParkingKind } from '@domain/parking/parking-kind';
import type { ParkingId, ParkingSummary } from '@domain/parking/parking-summary';
import type { PinState } from '@domain/parking/pin-state';

export type ParkingPinProperties = {
  id: ParkingId;
  /** Choisit la forme de l'icône (carré « P » ou rond voiture). */
  kind: ParkingKind;
  /** Partiellement gratuit : un coin « horloge » sur l'icône. */
  partial: boolean;
  pinState: PinState;
  selected: boolean;
  /** Étiquette du pin sélectionné : places libres signalées, sinon places totales. */
  label: string;
  /** Texte d'une bulle (style « Bulles ») : « 42 », « ~8 » (info ancienne), « 0 », « ? ». */
  spots: string;
};

export type ParkingPinFeature = {
  type: 'Feature';
  id: ParkingId;
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: ParkingPinProperties;
};

export type ParkingPinCollection = {
  type: 'FeatureCollection';
  features: ParkingPinFeature[];
};

const spotsText = (state: PinState, free: number | null): string => {
  if (state === 'unknown' || free === null) return '?';
  if (state === 'full') return '0';
  return state === 'stale' ? `~${free}` : `${free}`;
};

/** Transforme des parkings du domaine en GeoJSON pour MapLibre. Aucune règle métier ici. */
export class ParkingFeaturePresenter {
  static toFeatureCollection(
    parkings: readonly ParkingSummary[],
    now: Date,
    selectedId: ParkingId | null,
  ): ParkingPinCollection {
    return {
      type: 'FeatureCollection',
      features: parkings.map((parking) => {
        const pinState = parking.pinState(now);
        const free = parking.availability.spotsAt(now);
        return {
          type: 'Feature',
          id: parking.id,
          geometry: {
            type: 'Point',
            coordinates: [parking.coordinates.longitude, parking.coordinates.latitude],
          },
          properties: {
            id: parking.id,
            kind: parking.kind,
            partial: parking.freeConditions.pricing === 'partial',
            pinState,
            selected: parking.id === selectedId,
            label: `${parking.name} · ${free ?? parking.totalSpots} pl.`,
            spots: spotsText(pinState, free),
          },
        };
      }),
    };
  }
}
