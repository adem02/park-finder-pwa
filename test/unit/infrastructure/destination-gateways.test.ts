import { describe, expect, it, vi } from 'vitest';
import { HttpGeocodingGateway } from '@infrastructure/http/http-geocoding.gateway';
import { LocalPlacesStore } from '@infrastructure/browser/local-places.store';

const IGN_RESPONSE = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [4.023645, 49.258132] },
      properties: {
        _type: 'address',
        name: 'Cour de la Gare',
        postcode: '51100',
        city: 'Reims',
        label: 'Cour de la Gare 51100 Reims',
      },
    },
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [4.024289, 49.259575] },
      properties: { _type: 'poi', name: ['Gare de Reims'], city: ['Reims'], postcode: ['51100'] },
    },
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [4.024289, 49.259575] },
      properties: { _type: 'poi', name: ['Gare de Reims'], city: ['Reims'] },
    },
  ],
};

const respond = (body: unknown, status = 200) =>
  vi.fn((_url: string | URL | Request, _init?: RequestInit) =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );

describe('HttpGeocodingGateway', () => {
  it('interroge l’IGN (adresses et lieux) et en fait des destinations, sans doublon', async () => {
    const fetchFn = respond(IGN_RESPONSE);
    const result = await new HttpGeocodingGateway(fetchFn).search('gare reims');

    const url = new URL(fetchFn.mock.calls[0]?.[0] as string);
    expect(url.origin + url.pathname).toBe('https://data.geopf.fr/geocodage/search');
    expect(url.searchParams.get('q')).toBe('gare reims');
    expect(url.searchParams.get('index')).toBe('address,poi');
    expect(url.searchParams.get('autocomplete')).toBe('1');
    expect(result).toEqual({
      ok: true,
      value: [
        {
          label: 'Cour de la Gare',
          detail: '51100 Reims',
          coordinates: { latitude: 49.258132, longitude: 4.023645 },
        },
        {
          label: 'Gare de Reims',
          detail: 'Reims',
          coordinates: { latitude: 49.259575, longitude: 4.024289 },
        },
      ],
    });
  });

  it('dit « réseau indisponible » hors connexion, sans lever', async () => {
    const offline = vi.fn((_url: string | URL | Request, _init?: RequestInit) =>
      Promise.reject(new TypeError('Failed to fetch')),
    );

    const result = await new HttpGeocodingGateway(offline).search('gare');

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.kind).toBe('Network');
  });

  it('signale une erreur du service ou une réponse inattendue', async () => {
    const down = await new HttpGeocodingGateway(respond({}, 503)).search('gare');
    const odd = await new HttpGeocodingGateway(respond({ features: 'non' })).search('gare');

    expect(!down.ok && down.error.kind).toBe('Server');
    expect(!odd.ok && odd.error.kind).toBe('InvalidResponse');
  });
});

class MemoryStorage {
  readonly items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

const place = (label: string) => ({
  label,
  detail: 'Reims',
  coordinates: { latitude: 49.25, longitude: 4.03 },
});

describe('LocalPlacesStore', () => {
  it('garde Maison, Travail et les 5 dernières destinations, sans doublon', () => {
    const store = new LocalPlacesStore(new MemoryStorage() as unknown as Storage);
    expect(store.read()).toEqual({ home: null, work: null, recents: [] });

    store.saveHome(place('Maison'));
    store.saveWork(place('Bureau'));
    for (const label of ['A', 'B', 'C', 'D', 'E', 'F', 'B']) store.addRecent(place(label));

    const saved = store.read();
    expect(saved.home?.label).toBe('Maison');
    expect(saved.work?.label).toBe('Bureau');
    expect(saved.recents.map((p) => p.label)).toEqual(['B', 'F', 'E', 'D', 'C']);
  });

  it('fonctionne avec un stockage bloqué ou abîmé', () => {
    const broken = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    } as unknown as Storage;
    const store = new LocalPlacesStore(broken);
    expect(() => store.addRecent(place('A'))).not.toThrow();
    expect(store.read()).toEqual({ home: null, work: null, recents: [] });

    const storage = new MemoryStorage();
    storage.setItem('placegratos:places', '{"v":1,"home":{"label":3},"recents":"non"}');
    expect(new LocalPlacesStore(storage as unknown as Storage).read()).toEqual({
      home: null,
      work: null,
      recents: [],
    });
  });
});
