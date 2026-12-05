import { describe, expect, it } from 'vitest';
import {
  destinationFromSearch,
  toDestinationSearch,
  validateDestinationSearch,
  withDestination,
  withoutDestination,
} from '@ui/features/destination/destination-search';

const GARE = {
  label: 'Gare de Reims',
  detail: 'Reims',
  coordinates: { latitude: 49.259575, longitude: 4.024289 },
};

describe('Destination dans l’URL', () => {
  it('fait l’aller-retour destination → URL → destination (5 décimales)', () => {
    const search = toDestinationSearch(GARE);

    expect(search).toEqual({ dest: '49.25958,4.02429', destLabel: 'Gare de Reims' });
    expect(destinationFromSearch(validateDestinationSearch(search))).toEqual({
      label: 'Gare de Reims',
      detail: null,
      coordinates: { latitude: 49.25958, longitude: 4.02429 },
    });
  });

  it('ignore une destination bricolée au lieu de casser l’écran', () => {
    for (const dest of ['abc', '91,4', '49,190', '49', '']) {
      expect(validateDestinationSearch({ dest, destLabel: 'X' })).toEqual({});
    }
    expect(validateDestinationSearch({ dest: '49.25,4.02' })).toEqual({
      dest: '49.25,4.02',
      destLabel: 'Destination',
    });
  });

  it('garde la destination quand les filtres changent, et la retire en quittant', () => {
    const current = { radius: 5000, dest: '49.25958,4.02429', destLabel: 'Gare de Reims' };

    expect(withDestination({ verified: true }, current)).toEqual({
      verified: true,
      dest: '49.25958,4.02429',
      destLabel: 'Gare de Reims',
    });
    expect(withDestination({ radius: 5000 }, {})).toEqual({ radius: 5000 });
    expect(withoutDestination(current)).toEqual({ radius: 5000 });
  });
});
