import { describe, expect, it } from 'vitest';
import { SearchPlaces } from '@application/destination/search-places.use-case';
import { walkingMinutes } from '@domain/destination/place';
import { InMemoryGeocodingGateway } from '@infrastructure/in-memory/in-memory-geocoding.gateway';

describe('walkingMinutes', () => {
  it('compte 80 m par minute, arrondi au-dessus, au moins 1 min', () => {
    expect(walkingMinutes(320)).toBe(4);
    expect(walkingMinutes(330)).toBe(5);
    expect(walkingMinutes(10)).toBe(1);
  });
});

describe('SearchPlaces', () => {
  it('ne cherche rien sous 3 lettres', async () => {
    const result = await new SearchPlaces(new InMemoryGeocodingGateway()).execute('  ga ');

    expect(result).toEqual({ ok: true, value: [] });
  });

  it('cherche les adresses et lieux qui correspondent', async () => {
    const result = await new SearchPlaces(new InMemoryGeocodingGateway()).execute('gare');

    expect(result.ok && result.value.map((place) => place.label)).toContain('Gare de Reims');
  });
});
