import { describe, expect, it } from 'vitest';
import { Availability } from '@domain/availability/availability';
import { ParkingFeaturePresenter } from '@ui/map/parking-feature.presenter';
import { NOW, aParking, minutesAgo } from '../../support/parking.builder';

describe('ParkingFeaturePresenter', () => {
  it('produit un point GeoJSON [lng, lat] par parking, avec son état de pin', () => {
    const parking = aParking({
      id: 'p1',
      availability: Availability.reported(6, minutesAgo(2)),
    });

    const collection = ParkingFeaturePresenter.toFeatureCollection([parking], NOW, null);

    expect(collection).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          id: 'p1',
          geometry: { type: 'Point', coordinates: [4.0287, 49.2577] },
          properties: {
            id: 'p1',
            kind: 'parking',
            partial: false,
            pinState: 'recent',
            selected: false,
            label: 'Parking Erlon · 6 pl.',
            spots: '6',
          },
        },
      ],
    });
  });

  it('marque le parking sélectionné', () => {
    const parkings = [aParking({ id: 'a' }), aParking({ id: 'b' })];

    const collection = ParkingFeaturePresenter.toFeatureCollection(parkings, NOW, 'b');

    expect(collection.features.map((f) => f.properties.selected)).toEqual([false, true]);
  });

  it.each([
    ['récent', Availability.reported(6, minutesAgo(2)), 'Parking Erlon · 6 pl.', '6'],
    [
      'ancien (10 à 15 min)',
      Availability.reported(6, minutesAgo(12)),
      'Parking Erlon · 6 pl.',
      '~6',
    ],
    ['complet', Availability.reported(0, minutesAgo(2)), 'Parking Erlon · 0 pl.', '0'],
    ['expiré', Availability.reported(6, minutesAgo(40)), 'Parking Erlon · 30 pl.', '?'],
    ['sans signalement', Availability.none(), 'Parking Erlon · 30 pl.', '?'],
  ])(
    'donne l’étiquette et le nombre de la bulle d’un signalement %s',
    (_, availability, label, spots) => {
      const [feature] = ParkingFeaturePresenter.toFeatureCollection(
        [aParking({ availability })],
        NOW,
        null,
      ).features;

      expect(feature?.properties.label).toBe(label);
      expect(feature?.properties.spots).toBe(spots);
    },
  );
});
