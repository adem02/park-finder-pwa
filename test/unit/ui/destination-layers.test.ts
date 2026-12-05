import { describe, expect, it } from 'vitest';
import { Coordinates } from '@domain/geo/coordinates';
import {
  DESTINATION_SOURCE_ID,
  circlePolygon,
  destinationCollection,
  destinationLayers,
} from '@ui/map/destination-layers';

const GARE = { latitude: 49.25958, longitude: 4.02429 };

describe('cercle du rayon', () => {
  it('trace un polygone fermé dont chaque point est au rayon voulu', () => {
    const polygon = circlePolygon(GARE, 2000, 32);
    const ring = polygon.coordinates[0] ?? [];

    expect(ring).toHaveLength(33);
    expect(ring[0]).toEqual(ring.at(-1));
    for (const [longitude = 0, latitude = 0] of ring) {
      const distance = Coordinates.fromSnapshot(GARE).distanceTo(
        Coordinates.fromSnapshot({ latitude, longitude }),
      );
      expect(Math.abs(distance - 2000)).toBeLessThan(15);
    }
  });
});

describe('données de la destination', () => {
  it('donne le cercle, l’épingle et la pilule du rayon (« 2 km »), ou rien sans destination', () => {
    const collection = destinationCollection(GARE, 2000);

    expect(collection.features.map((f) => f.properties.part)).toEqual(['radius', 'pin', 'label']);
    expect(collection.features[2]?.properties.text).toBe('2 km');
    expect(destinationCollection(null, 2000).features).toEqual([]);
  });

  it('pose les couches sur sa source : zone teintée, contour pointillé, épingle et pilule', () => {
    const layers = destinationLayers('lune');

    expect(
      layers.every((layer) => 'source' in layer && layer.source === DESTINATION_SOURCE_ID),
    ).toBe(true);
    expect(layers.map((layer) => layer.type)).toEqual(['fill', 'line', 'symbol', 'symbol']);
    const pin = layers[2] as { layout?: Record<string, unknown> };
    expect(pin.layout?.['icon-image']).toBe('destination-lune');
  });
});
