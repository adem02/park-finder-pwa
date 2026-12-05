import type { LayerSpecification } from 'maplibre-gl';
import type { CoordinatesSnapshot } from '@domain/geo/coordinates';
import { formatDistance } from '../format/format-distance';
import { PALETTES } from '../theme/colors';
import type { Theme } from '../theme/theme';
import type { MapLike } from './parking-layers';
import { labelIcon } from './pin-icons';

/** Destination sur la carte : épingle sans étiquette et cercle du rayon de recherche. */
export const DESTINATION_SOURCE_ID = 'destination';

const EARTH_RADIUS_M = 6_371_000;
const RAD = Math.PI / 180;

export interface DestinationProperties {
  part: 'radius' | 'pin' | 'label';
  text?: string;
}

type Point = [number, number];

export interface DestinationCollection {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    geometry: { type: 'Polygon'; coordinates: Point[][] } | { type: 'Point'; coordinates: Point };
    properties: DestinationProperties;
  }[];
}

/** Point à `meters` du centre, au cap `bearing` (radians), [lng, lat]. */
function offset(center: CoordinatesSnapshot, meters: number, bearing: number): Point {
  const angular = meters / EARTH_RADIUS_M;
  const lat1 = center.latitude * RAD;
  const lng1 = center.longitude * RAD;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );
  return [lng2 / RAD, lat2 / RAD];
}

/** Emprise du cercle du rayon : [[ouest, sud], [est, nord]]. */
export function circleBounds(center: CoordinatesSnapshot, radiusMeters: number): [Point, Point] {
  const [, north] = offset(center, radiusMeters, 0);
  const [east] = offset(center, radiusMeters, Math.PI / 2);
  const [, south] = offset(center, radiusMeters, Math.PI);
  const [west] = offset(center, radiusMeters, (3 * Math.PI) / 2);
  return [
    [west, south],
    [east, north],
  ];
}

/** Cercle géodésique fermé (premier point répété à la fin). */
export function circlePolygon(
  center: CoordinatesSnapshot,
  radiusMeters: number,
  steps = 64,
): { type: 'Polygon'; coordinates: Point[][] } {
  const ring: Point[] = [];
  for (let i = 0; i < steps; i += 1)
    ring.push(offset(center, radiusMeters, (i / steps) * 2 * Math.PI));
  ring.push(ring[0] ?? offset(center, radiusMeters, 0));
  return { type: 'Polygon', coordinates: [ring] };
}

export function destinationCollection(
  destination: CoordinatesSnapshot | null,
  radiusMeters: number,
): DestinationCollection {
  if (!destination) return { type: 'FeatureCollection', features: [] };
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: circlePolygon(destination, radiusMeters),
        properties: { part: 'radius' },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [destination.longitude, destination.latitude] },
        properties: { part: 'pin' },
      },
      {
        type: 'Feature',
        // La pilule du rayon, posée en haut du cercle.
        geometry: { type: 'Point', coordinates: offset(destination, radiusMeters, 0) },
        properties: { part: 'label', text: formatDistance(radiusMeters) },
      },
    ],
  };
}

export function destinationLayers(theme: Theme): LayerSpecification[] {
  const palette = PALETTES[theme];
  return [
    {
      id: 'destination-radius-fill',
      type: 'fill',
      source: DESTINATION_SOURCE_ID,
      filter: ['==', ['get', 'part'], 'radius'],
      paint: { 'fill-color': palette.primary, 'fill-opacity': 0.06 },
    },
    {
      id: 'destination-radius-line',
      type: 'line',
      source: DESTINATION_SOURCE_ID,
      filter: ['==', ['get', 'part'], 'radius'],
      paint: { 'line-color': palette.primary, 'line-width': 2, 'line-dasharray': [2, 2] },
    },
    {
      id: 'destination-pin',
      type: 'symbol',
      source: DESTINATION_SOURCE_ID,
      filter: ['==', ['get', 'part'], 'pin'],
      layout: {
        'icon-image': `destination-${theme}`,
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    },
    {
      id: 'destination-radius-label',
      type: 'symbol',
      source: DESTINATION_SOURCE_ID,
      filter: ['==', ['get', 'part'], 'label'],
      layout: {
        'text-field': ['get', 'text'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 14,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
        'icon-image': labelIcon(theme),
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [4, 10, 4, 10],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: { 'text-color': palette['text-primary'] },
    },
  ];
}

/** Source et couches de la destination, sous les pins (rejoué après un changement de fond). */
export function addDestinationLayers(
  map: MapLike,
  data: DestinationCollection,
  theme: Theme,
  beforeLayerId?: string,
): void {
  if (!map.getSource(DESTINATION_SOURCE_ID)) {
    map.addSource(DESTINATION_SOURCE_ID, { type: 'geojson', data });
  }
  for (const layer of destinationLayers(theme)) {
    if (!map.getLayer(layer.id)) map.addLayer(layer, beforeLayerId);
  }
}
