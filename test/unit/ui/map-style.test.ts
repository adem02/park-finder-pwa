import { describe, expect, it } from 'vitest';
import type { LayerSpecification } from 'maplibre-gl';
import {
  PARKINGS_SOURCE_ID,
  PARKINGS_SOURCE_OPTIONS,
  SELECTED_SOURCE_ID,
  mapStyleUrl,
  parkingLayers,
  splitSelection,
} from '@ui/map/map-style';
import { PALETTES } from '@ui/theme/colors';
import type { ParkingPinCollection, ParkingPinFeature } from '@ui/map/parking-feature.presenter';

const byId = (layers: LayerSpecification[], id: string) => {
  const layer = layers.find((candidate) => candidate.id === id);
  if (!layer) throw new Error(`couche ${id} absente`);
  return layer as LayerSpecification & {
    filter?: unknown;
    layout?: Record<string, unknown>;
    paint?: Record<string, unknown>;
    source?: string;
  };
};

describe('fond de carte', () => {
  it('est gris le jour et sombre la nuit', () => {
    expect(mapStyleUrl('soleil')).toBe('https://tiles.openfreemap.org/styles/positron');
    expect(mapStyleUrl('lune')).toBe('https://tiles.openfreemap.org/styles/dark');
  });
});

describe('couches des parkings', () => {
  it('regroupe les pins proches', () => {
    expect(PARKINGS_SOURCE_OPTIONS).toMatchObject({
      cluster: true,
      clusterRadius: 44,
      clusterMaxZoom: 15,
    });
  });

  it.each(['soleil', 'lune'] as const)('dessine les groupes en couleur primaire (%s)', (theme) => {
    const clusters = byId(parkingLayers(theme, 'halo'), 'parking-clusters');

    expect(clusters.filter).toEqual(['has', 'point_count']);
    expect(clusters.paint?.['circle-color']).toBe(PALETTES[theme].primary);
  });

  it('dessine les pins hors groupes : forme et couleur en Halo', () => {
    const pins = byId(parkingLayers('soleil', 'halo'), 'parking-pins');

    expect(pins.source).toBe(PARKINGS_SOURCE_ID);
    expect(pins.filter).toEqual(['!', ['has', 'point_count']]);
    expect(JSON.stringify(pins.layout?.['icon-image'])).toContain('pin-');
    expect(pins.layout?.['text-field']).toBeUndefined();
  });

  it('écrit le nombre de places dans une bulle en Bulles', () => {
    const pins = byId(parkingLayers('soleil', 'bulles'), 'parking-pins');

    expect(JSON.stringify(pins.layout?.['icon-image'])).toContain('bubble-');
    expect(pins.layout?.['text-field']).toEqual(['get', 'spots']);
    expect(pins.layout?.['icon-text-fit']).toBe('both');
  });

  it('dessine le pin sélectionné à part, agrandi, avec son étiquette', () => {
    const layers = parkingLayers('lune', 'halo');
    const selected = byId(layers, 'parking-selected-pin');
    const label = byId(layers, 'parking-selected-label');

    expect(selected.source).toBe(SELECTED_SOURCE_ID);
    expect(selected.layout?.['icon-size']).toBe(1.3);
    expect(label.source).toBe(SELECTED_SOURCE_ID);
    expect(label.layout?.['text-field']).toEqual(['get', 'label']);
    expect(layers.map((layer) => layer.id).at(-1)).toBe('parking-selected-label');
  });
});

describe('splitSelection', () => {
  const feature = (id: string, selected: boolean): ParkingPinFeature => ({
    type: 'Feature',
    id,
    geometry: { type: 'Point', coordinates: [4, 49] },
    properties: {
      id,
      kind: 'parking',
      partial: false,
      pinState: 'recent',
      selected,
      label: id,
      spots: '1',
    },
  });

  it('sort le pin sélectionné des pins regroupables, pour qu’il ne disparaisse jamais dans un groupe', () => {
    const all: ParkingPinCollection = {
      type: 'FeatureCollection',
      features: [feature('a', false), feature('b', true), feature('c', false)],
    };

    const { others, selected } = splitSelection(all);

    expect(others.features.map((f) => f.id)).toEqual(['a', 'c']);
    expect(selected.features.map((f) => f.id)).toEqual(['b']);
  });
});

describe('images selon le thème', () => {
  it.each(['soleil', 'lune'] as const)(
    'pointe vers des images du thème %s (un changement de fond ne redessine pas les images existantes)',
    (theme) => {
      const halo = parkingLayers(theme, 'halo');
      const bulles = parkingLayers(theme, 'bulles');

      expect(JSON.stringify(byId(halo, 'parking-pins').layout?.['icon-image'])).toContain(
        `pin-${theme}-`,
      );
      expect(JSON.stringify(byId(bulles, 'parking-pins').layout?.['icon-image'])).toContain(
        `bubble-${theme}-`,
      );
      expect(byId(halo, 'parking-selected-label').layout?.['icon-image']).toBe(
        `pin-label-${theme}`,
      );
      expect(byId(halo, 'parking-selected-ring').layout?.['icon-image']).toBe(`pin-ring-${theme}`);
    },
  );

  it('garde le coin horloge des lieux gratuits sous conditions en Bulles', () => {
    const icon = JSON.stringify(
      byId(parkingLayers('soleil', 'bulles'), 'parking-pins').layout?.['icon-image'],
    );
    expect(icon).toContain('-partial');
  });

  it('pose la pointe des bulles sur le lieu et l’étiquette au-dessus de l’anneau', () => {
    const bulles = parkingLayers('soleil', 'bulles');
    expect(byId(bulles, 'parking-pins').layout?.['text-offset']).toEqual([0, -1.25]);
    const selectedOffset = byId(bulles, 'parking-selected-pin').layout?.['text-offset'] as number[];
    expect(selectedOffset[1]).toBeCloseTo(-(8 + 12 * 1.3) / (16 * 1.3), 3);
    expect(
      byId(parkingLayers('soleil', 'halo'), 'parking-selected-label').layout?.['text-offset'],
    ).toEqual([0, -2.8]);
  });
});
