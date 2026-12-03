import type { ParkingKind } from '@domain/parking/parking-kind';

/** Le type d'un lieu, en clair (liste, aperçu, fiche). */
export const PARKING_KIND_LABELS: Record<ParkingKind, string> = {
  parking: 'Parking',
  street: 'Places en rue',
};
