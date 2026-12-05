import type { Place } from '@domain/destination/place';

/** Destination dans l'URL des onglets : `?dest=49.25958,4.02429&destLabel=Gare%20de%20Reims`. */
export interface DestinationSearch {
  readonly dest?: string;
  readonly destLabel?: string;
}

const round = (value: number) => Math.round(value * 1e5) / 1e5;

function parseDest(value: unknown): { latitude: number; longitude: number } | null {
  if (typeof value !== 'string') return null;
  const parts = value.split(',');
  if (parts.length !== 2) return null;
  const [latitude, longitude] = parts.map((part) => (part.trim() === '' ? NaN : Number(part)));
  if (latitude === undefined || longitude === undefined) return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

/** `validateSearch` : une destination bricolée est ignorée, l'écran revient « autour de moi ». */
export function validateDestinationSearch(raw: Record<string, unknown>): DestinationSearch {
  if (!parseDest(raw.dest)) return {};
  const label =
    typeof raw.destLabel === 'string' && raw.destLabel.trim() !== ''
      ? raw.destLabel
      : 'Destination';
  return { dest: raw.dest as string, destLabel: label };
}

export function destinationFromSearch(search: DestinationSearch): Place | null {
  const coordinates = parseDest(search.dest);
  return coordinates
    ? { label: search.destLabel ?? 'Destination', detail: null, coordinates }
    : null;
}

export function toDestinationSearch(place: Place): Required<DestinationSearch> {
  const { latitude, longitude } = place.coordinates;
  return { dest: `${round(latitude)},${round(longitude)}`, destLabel: place.label };
}

/** Nouveaux filtres, même destination : changer un filtre ne fait pas quitter le mode destination. */
export function withDestination<T extends object>(
  filters: T,
  current: DestinationSearch,
): T & DestinationSearch {
  return current.dest ? { ...filters, dest: current.dest, destLabel: current.destLabel } : filters;
}

/** Les mêmes paramètres, sans la destination (retour « autour de moi »). */
export function withoutDestination<T extends DestinationSearch>(
  search: T,
): Omit<T, keyof DestinationSearch> {
  const copy: { dest?: string; destLabel?: string } = { ...search };
  delete copy.dest;
  delete copy.destLabel;
  return copy as Omit<T, keyof DestinationSearch>;
}
