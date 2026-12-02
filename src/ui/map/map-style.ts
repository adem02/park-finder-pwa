import type {
  CircleLayerSpecification,
  ExpressionSpecification,
  SymbolLayerSpecification,
} from 'maplibre-gl';
import { Colors } from '../theme/colors';
import { PIN_ICON_EXPRESSION } from './pin-icons';

/** Style OpenFreeMap : gratuit, sans clé (attribution OpenStreetMap incluse). */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

export const DEFAULT_ZOOM = 14;
export const FOCUS_ZOOM = 15;

export const PARKINGS_SOURCE_ID = 'parkings';
export const PARKING_PINS_LAYER_ID = 'parking-pins';

/** Halo sous le pin sélectionné (les icônes ne portent pas de contour de sélection). */
export const PARKING_SELECTION_LAYER_ID = 'parking-selection';

export const parkingSelectionLayer: CircleLayerSpecification = {
  id: PARKING_SELECTION_LAYER_ID,
  type: 'circle',
  source: PARKINGS_SOURCE_ID,
  filter: ['==', ['get', 'selected'], true],
  paint: {
    'circle-radius': 22,
    'circle-color': Colors.primary,
    'circle-opacity': 0.25,
    'circle-stroke-width': 2,
    'circle-stroke-color': Colors.primary,
  },
};

/** Un pin par lieu : la forme selon le type (parking, places en rue), la couleur selon la disponibilité. */
export const parkingPinsLayer: SymbolLayerSpecification = {
  id: PARKING_PINS_LAYER_ID,
  type: 'symbol',
  source: PARKINGS_SOURCE_ID,
  layout: {
    'icon-image': PIN_ICON_EXPRESSION as ExpressionSpecification,
    'icon-size': ['case', ['get', 'selected'], 1.25, 1],
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    // Le pin sélectionné passe au-dessus des autres.
    'symbol-sort-key': ['case', ['get', 'selected'], 1, 0],
  },
};
