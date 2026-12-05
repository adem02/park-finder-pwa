import { describe, expect, it } from 'vitest';
import { ParkingFilters } from '@domain/search/parking-filters';
import {
  filtersFromSearch,
  toFiltersSearch,
  validateFiltersSearch,
} from '@ui/features/search/filters-search';
import { filtersWith } from '../../support/parking.builder';

describe('Filtres dans l’URL', () => {
  it('garde les critères valides, y compris sous forme de texte', () => {
    expect(
      validateFiltersSearch({
        radius: '5000',
        minSpots: 10,
        available: 'true',
        verified: true,
        pricing: 'all',
        sort: 'recent',
      }),
    ).toEqual({
      radius: 5000,
      minSpots: 10,
      available: true,
      verified: true,
      pricing: 'all',
      sort: 'recent',
    });
  });

  it('ignore les valeurs inconnues au lieu de casser l’écran', () => {
    expect(
      validateFiltersSearch({
        radius: 3000,
        minSpots: -2,
        available: 'oui',
        pricing: 'gratuit',
        sort: 'prix',
        foo: 'bar',
      }),
    ).toEqual({});
    // Une valeur valide reste, même égale au défaut : le défaut de la personne peut être autre.
    expect(validateFiltersSearch({ pricing: 'free', radius: 2000 })).toEqual({
      pricing: 'free',
      radius: 2000,
    });
    expect(validateFiltersSearch({ minSpots: 0, sort: 'distance' })).toEqual({});
  });

  it('fait l’aller-retour filtres → URL → filtres', () => {
    const filters = filtersWith({
      radiusMeters: 10000,
      minSpots: 20,
      verifiedOnly: true,
      pricing: 'partial',
      sort: 'popularity',
    });

    expect(filtersFromSearch(toFiltersSearch(filters)).toSnapshot()).toEqual(filters.toSnapshot());
    expect(toFiltersSearch(ParkingFilters.DEFAULT)).toEqual({});
  });

  describe('avec les valeurs par défaut choisies dans les Réglages', () => {
    const base = filtersWith({ radiusMeters: 5000, pricing: 'all' });

    it('part du rayon et de la gratuité par défaut quand l’URL ne dit rien', () => {
      const filters = filtersFromSearch({}, base);

      expect(filters.radius.meters).toBe(5000);
      expect(filters.pricing).toBe('all');
    });

    it('garde un choix égal au défaut de l’app mais différent du défaut de la personne', () => {
      const chosen = filtersWith({ radiusMeters: 2000, pricing: 'free' });

      const search = toFiltersSearch(chosen, base);

      expect(search).toEqual({ radius: 2000, pricing: 'free' });
      expect(filtersFromSearch(validateFiltersSearch({ ...search }), base).toSnapshot()).toEqual(
        chosen.toSnapshot(),
      );
      expect(toFiltersSearch(base, base)).toEqual({});
    });
  });
});
