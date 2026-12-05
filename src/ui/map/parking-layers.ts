import type { GeoJSONSourceSpecification, LayerSpecification } from 'maplibre-gl';
import type { PinStyle } from '@application/ports/preferences.port';
import type { Theme } from '../theme/theme';
import {
  PARKINGS_SOURCE_ID,
  PARKINGS_SOURCE_OPTIONS,
  SELECTED_SOURCE_ID,
  parkingLayers,
  splitSelection,
} from './map-style';
import type { ParkingPinCollection } from './parking-feature.presenter';
import { registerPinIcons, type ImageSink } from './pin-icons';

/** Ce que ce module utilise de la carte MapLibre (une fausse carte suffit en test). */
export interface MapLike extends ImageSink {
  getSource(id: string): { setData(data: GeoJSONSourceSpecification['data']): unknown } | undefined;
  addSource(id: string, source: GeoJSONSourceSpecification): void;
  getLayer(id: string): unknown;
  addLayer(layer: LayerSpecification, beforeId?: string): void;
  removeLayer(id: string): void;
}

/**
 * Sources, images et couches des parkings. Sans effet sur ce qui existe déjà : se rejoue après un
 * changement de fond (`setStyle` vide la carte de tout ce qui a été ajouté).
 */
export function addParkingLayers(
  map: MapLike,
  data: ParkingPinCollection,
  theme: Theme,
  pinStyle: PinStyle,
  { cluster = true }: { cluster?: boolean } = {},
): void {
  const { others, selected } = splitSelection(data);
  if (!map.getSource(PARKINGS_SOURCE_ID)) {
    map.addSource(PARKINGS_SOURCE_ID, {
      type: 'geojson',
      data: others,
      ...PARKINGS_SOURCE_OPTIONS,
      cluster,
    });
  }
  if (!map.getSource(SELECTED_SOURCE_ID)) {
    map.addSource(SELECTED_SOURCE_ID, { type: 'geojson', data: selected });
  }
  registerPinIcons(map, theme);
  for (const layer of parkingLayers(theme, pinStyle)) {
    if (!map.getLayer(layer.id)) map.addLayer(layer);
  }
}

/** Retire les couches (pour changer de style de pins) ; sources et images restent. */
export function removeParkingLayers(map: MapLike): void {
  for (const layer of parkingLayers('soleil', 'halo')) {
    if (map.getLayer(layer.id)) map.removeLayer(layer.id);
  }
}

/** Met à jour les pins : les regroupables d'un côté, le sélectionné de l'autre. */
export function setParkingData(map: MapLike, data: ParkingPinCollection): void {
  const { others, selected } = splitSelection(data);
  map.getSource(PARKINGS_SOURCE_ID)?.setData(others);
  map.getSource(SELECTED_SOURCE_ID)?.setData(selected);
}
