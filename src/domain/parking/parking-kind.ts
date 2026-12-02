/**
 * Ce que l'on signale (decisions.md, 2026-12-02) : un **parking** gratuit, ou des **places en rue**
 * gratuites. Choisi à l'ajout, montré par l'icône de la carte et un badge.
 */
export const PARKING_KINDS = ['parking', 'street'] as const;
export type ParkingKind = (typeof PARKING_KINDS)[number];

/** Les données anciennes (cache, API sans le champ) sont des parkings. */
export const DEFAULT_PARKING_KIND: ParkingKind = 'parking';

/**
 * L'API refuse un parking à moins de 50 m d'un autre lieu, des places en rue à moins de 15 m :
 * des places voisines dans une rue sont légitimes.
 */
export const DUPLICATE_RADIUS_BY_KIND: Record<ParkingKind, number> = {
  parking: 50,
  street: 15,
};
