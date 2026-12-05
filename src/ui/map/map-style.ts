import type {
  ExpressionSpecification,
  GeoJSONSourceSpecification,
  LayerSpecification,
} from 'maplibre-gl';
import type { PinStyle } from '@application/ports/preferences.port';
import { PALETTES } from '../theme/colors';
import type { Theme } from '../theme/theme';
import type { ParkingPinCollection } from './parking-feature.presenter';
import { bubbleIconExpression, labelIcon, pinIconExpression, pinRing } from './pin-icons';

/**
 * Fonds OpenFreeMap, gratuits et sans clé (attribution OpenStreetMap incluse) : gris le jour, sombre
 * la nuit, pour que les pins ressortent (docs/specs/2026-12-05-carte-pins-design.md).
 */
const STYLE_URLS: Readonly<Record<Theme, string>> = {
  soleil: 'https://tiles.openfreemap.org/styles/positron',
  lune: 'https://tiles.openfreemap.org/styles/dark',
};

export const mapStyleUrl = (theme: Theme): string => STYLE_URLS[theme];

export const DEFAULT_ZOOM = 14;
export const FOCUS_ZOOM = 15;

/** Les pins, regroupés quand ils sont proches. */
export const PARKINGS_SOURCE_ID = 'parkings';
/** Le pin sélectionné, à part : il ne disparaît jamais dans un groupe. */
export const SELECTED_SOURCE_ID = 'parking-selected';

export const PARKINGS_SOURCE_OPTIONS = {
  cluster: true,
  clusterRadius: 44,
  clusterMaxZoom: 15,
} as const satisfies Partial<GeoJSONSourceSpecification>;

export const PARKING_CLUSTERS_LAYER_ID = 'parking-clusters';
export const PARKING_PINS_LAYER_ID = 'parking-pins';
export const PARKING_SELECTED_LAYER_ID = 'parking-selected-pin';
/** Couches qu'un appui peut viser (pin ou groupe). */
export const CLICKABLE_LAYER_IDS = [
  PARKING_SELECTED_LAYER_ID,
  PARKING_PINS_LAYER_ID,
  PARKING_CLUSTERS_LAYER_ID,
];

/** Police des étiquettes, fournie par les fonds OpenFreeMap. */
const FONT = ['Noto Sans Bold'];
const NOT_CLUSTER: ExpressionSpecification = ['!', ['has', 'point_count']];

/** Les pins regroupables d'un côté, le pin sélectionné de l'autre. */
export function splitSelection(collection: ParkingPinCollection): {
  others: ParkingPinCollection;
  selected: ParkingPinCollection;
} {
  return {
    others: { ...collection, features: collection.features.filter((f) => !f.properties.selected) },
    selected: { ...collection, features: collection.features.filter((f) => f.properties.selected) },
  };
}

/** Une couche de pins (Halo ou Bulles), pour la source regroupée ou celle de la sélection. */
function pinsLayer(
  id: string,
  source: string,
  theme: Theme,
  pinStyle: PinStyle,
  size: number,
): LayerSpecification {
  const palette = PALETTES[theme];
  const common = { 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': size };
  if (pinStyle === 'halo') {
    return {
      id,
      type: 'symbol',
      source,
      filter: NOT_CLUSTER,
      layout: { ...common, 'icon-image': pinIconExpression(theme) },
    };
  }
  return {
    id,
    type: 'symbol',
    source,
    filter: NOT_CLUSTER,
    layout: {
      ...common,
      'icon-image': bubbleIconExpression(theme),
      'icon-text-fit': 'both',
      'icon-text-fit-padding': [4, 10, 8, 10],
      'icon-anchor': 'bottom',
      'text-anchor': 'bottom',
      // Pointe sur le lieu : avec icon-text-fit, la bulle suit le texte (marge basse 8 px + pointe 12 px).
      'text-offset': [0, -(8 + 12 * size) / (16 * size)],
      'text-field': ['get', 'spots'],
      'text-font': FONT,
      'text-size': 16 * size,
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: {
      'text-color': [
        'match',
        ['get', 'pinState'],
        'recent',
        palette['free-text'],
        'stale',
        palette['warning-text'],
        'full',
        palette['danger-text'],
        palette['text-secondary'],
      ],
    },
  };
}

const selectionRing = (theme: Theme): LayerSpecification => ({
  id: 'parking-selected-ring',
  type: 'symbol',
  source: SELECTED_SOURCE_ID,
  layout: {
    'icon-image': pinRing(theme),
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
  },
});

/** Les couches des parkings, de bas en haut. */
export function parkingLayers(theme: Theme, pinStyle: PinStyle): LayerSpecification[] {
  const palette = PALETTES[theme];
  const edge = theme === 'lune' ? palette.background : palette.surface;
  return [
    {
      id: PARKING_CLUSTERS_LAYER_ID,
      type: 'circle',
      source: PARKINGS_SOURCE_ID,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': palette.primary,
        'circle-radius': 22,
        'circle-stroke-width': 3,
        'circle-stroke-color': edge,
      },
    },
    {
      id: 'parking-cluster-count',
      type: 'symbol',
      source: PARKINGS_SOURCE_ID,
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-font': FONT,
        'text-size': 18,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: { 'text-color': palette['on-primary'] },
    },
    pinsLayer(PARKING_PINS_LAYER_ID, PARKINGS_SOURCE_ID, theme, pinStyle, 1),
    // L'anneau entoure le pin « Halo » ; une bulle sélectionnée grandit seulement.
    ...(pinStyle === 'halo' ? [selectionRing(theme)] : []),
    pinsLayer(PARKING_SELECTED_LAYER_ID, SELECTED_SOURCE_ID, theme, pinStyle, 1.3),
    {
      id: 'parking-selected-label',
      type: 'symbol',
      source: SELECTED_SOURCE_ID,
      layout: {
        'text-field': ['get', 'label'],
        'text-font': FONT,
        'text-size': 15,
        'text-anchor': 'bottom',
        'text-offset': [0, pinStyle === 'halo' ? -2.8 : -4.3],
        'text-allow-overlap': true,
        'text-ignore-placement': true,
        'icon-image': labelIcon(theme),
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [5, 12, 5, 12],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: { 'text-color': palette['text-primary'] },
    },
  ];
}
