import { Coordinates } from './coordinates';

/**
 * Centre de la carte sans position connue : Reims, la ville pilote (decisions.md, 2026-12-02 :
 * la carte s'affiche tout de suite, sur la dernière position connue ou ici).
 */
export const DEFAULT_MAP_CENTER = Coordinates.fromSnapshot({
  latitude: 49.2583,
  longitude: 4.0317,
});
