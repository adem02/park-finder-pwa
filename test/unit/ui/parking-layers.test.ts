import { describe, expect, it } from 'vitest';
import { addParkingLayers, removeParkingLayers, type MapLike } from '@ui/map/parking-layers';
import { PARKINGS_SOURCE_ID, SELECTED_SOURCE_ID, parkingLayers } from '@ui/map/map-style';
import { drawPinIcon } from '@ui/map/pin-icons';
import type { ParkingPinCollection } from '@ui/map/parking-feature.presenter';

/** Une fausse carte MapLibre qui garde ses sources et ses couches, comme après un `setStyle` vide. */
function fakeMap() {
  const sources = new Map<string, { data: unknown; cluster?: boolean }>();
  const layers: string[] = [];
  const map: MapLike = {
    hasImage: () => false,
    addImage: () => undefined,
    getSource: (id) => (sources.has(id) ? { setData: () => undefined } : undefined),
    addSource: (id, spec) => {
      sources.set(id, spec);
    },
    getLayer: (id) => (layers.includes(id) ? {} : undefined),
    addLayer: (layer) => {
      layers.push(layer.id);
    },
    removeLayer: (id) => {
      layers.splice(layers.indexOf(id), 1);
    },
  };
  const restyle = () => {
    sources.clear();
    layers.length = 0;
  };
  return { map, sources, layers, restyle };
}

const pins: ParkingPinCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'a',
      geometry: { type: 'Point', coordinates: [4, 49] },
      properties: {
        id: 'a',
        kind: 'parking',
        partial: false,
        pinState: 'recent',
        selected: true,
        label: 'A · 3 pl.',
        spots: '3',
      },
    },
  ],
};

describe('addParkingLayers', () => {
  it('ajoute la source regroupée, la source de la sélection et les couches dans l’ordre', () => {
    const { map, sources, layers } = fakeMap();

    addParkingLayers(map, pins, 'soleil', 'halo');

    expect(sources.get(PARKINGS_SOURCE_ID)?.cluster).toBe(true);
    expect(sources.has(SELECTED_SOURCE_ID)).toBe(true);
    expect(layers).toEqual(parkingLayers('soleil', 'halo').map((layer) => layer.id));
  });

  it('se rejoue après un changement de fond (thème) sans rien dupliquer', () => {
    const { map, layers, restyle } = fakeMap();
    addParkingLayers(map, pins, 'soleil', 'halo');
    addParkingLayers(map, pins, 'soleil', 'halo');
    expect(layers).toHaveLength(parkingLayers('soleil', 'halo').length);

    restyle();
    addParkingLayers(map, pins, 'lune', 'halo');

    expect(layers).toEqual(parkingLayers('lune', 'halo').map((layer) => layer.id));
  });

  it('change de style de pins en retirant puis rajoutant les couches', () => {
    const { map, layers } = fakeMap();
    addParkingLayers(map, pins, 'soleil', 'halo');

    removeParkingLayers(map);
    expect(layers).toEqual([]);
    addParkingLayers(map, pins, 'soleil', 'bulles');

    expect(layers).toEqual(parkingLayers('soleil', 'bulles').map((layer) => layer.id));
  });
});

describe('addParkingLayers sans regroupement', () => {
  it('ne regroupe pas les pins quand on choisit l’emplacement d’un nouveau parking', () => {
    const { map, sources } = fakeMap();

    addParkingLayers(map, pins, 'soleil', 'halo', { cluster: false });

    expect(sources.get(PARKINGS_SOURCE_ID)?.cluster).toBe(false);
  });
});

describe('drawPinIcon', () => {
  it('renvoie null sans canvas, sans lever', () => {
    expect(drawPinIcon('parking', 'recent', true, 'lune')).toBeNull();
  });
});
