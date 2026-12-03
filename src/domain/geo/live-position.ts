import type { Coordinates } from './coordinates';

/**
 * Position en direct (decisions.md, 2026-12-02) : le point suit la personne sans coût serveur ;
 * la Liste ne relance sa recherche qu'après ce déplacement depuis la dernière (≈ 2 appels par km en
 * voiture, aucun à l'arrêt).
 */
export const LIST_REFRESH_DISTANCE_METERS = 500;

/** Au plus une mise à jour du point par seconde : assez pour suivre une voiture, sans surcharge. */
export const LIVE_POSITION_MIN_INTERVAL_MS = 1000;

/** Vrai s'il faut relancer la recherche de la Liste : pas encore de recherche, ou 500 m parcourus. */
export function shouldRefreshSearch(lastSearch: Coordinates | null, current: Coordinates): boolean {
  return lastSearch === null || lastSearch.distanceTo(current) >= LIST_REFRESH_DISTANCE_METERS;
}
