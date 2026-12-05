import type { CoordinatesSnapshot } from '@domain/geo/coordinates';

const STORAGE_KEY = 'placegratos:last-position';

/** La dernière position gardée sur l’appareil, ou null (lue aussi par le thème Soleil et Lune). */
export function readLastKnownPosition(): CoordinatesSnapshot | null {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    const value = raw ? (JSON.parse(raw) as Partial<CoordinatesSnapshot>) : null;
    return typeof value?.latitude === 'number' && typeof value.longitude === 'number'
      ? { latitude: value.latitude, longitude: value.longitude }
      : null;
  } catch {
    return null;
  }
}

export function saveLastKnownPosition(position: CoordinatesSnapshot): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(position));
  } catch {
    // Stockage plein ou interdit (navigation privée) : on s'en passe.
  }
}
