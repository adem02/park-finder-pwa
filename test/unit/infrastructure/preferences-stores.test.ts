import { describe, expect, it } from 'vitest';
import { DEFAULT_DISPLAY_PREFERENCES } from '@application/ports/preferences.port';
import { LocalPreferencesStore } from '@infrastructure/browser/local-preferences.store';
import { InMemoryPreferencesStore } from '@infrastructure/in-memory/in-memory-preferences.store';

/** Un `Storage` minimal en mémoire (jsdom n'est pas chargé dans ce fichier). */
class MemoryStorage {
  readonly items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

const brokenStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};

const asStorage = (value: unknown) => value as Storage;

describe('LocalPreferencesStore', () => {
  it('donne les préférences par défaut quand rien n’est enregistré', () => {
    expect(new LocalPreferencesStore(asStorage(new MemoryStorage())).read()).toEqual(
      DEFAULT_DISPLAY_PREFERENCES,
    );
  });

  it('relit ce qu’il a écrit, sous une clé versionnée', () => {
    const storage = new MemoryStorage();
    const store = new LocalPreferencesStore(asStorage(storage));

    store.write({
      ...DEFAULT_DISPLAY_PREFERENCES,
      theme: 'lune',
      textSize: 'grande',
      pinStyle: 'bulles',
      freeSchema: 'frise',
    });

    expect(store.read()).toEqual({
      ...DEFAULT_DISPLAY_PREFERENCES,
      theme: 'lune',
      textSize: 'grande',
      pinStyle: 'bulles',
      freeSchema: 'frise',
    });
    expect(JSON.parse(storage.items.get('placegratos:preferences') ?? '')).toEqual({
      v: 1,
      ...DEFAULT_DISPLAY_PREFERENCES,
      theme: 'lune',
      textSize: 'grande',
      pinStyle: 'bulles',
      freeSchema: 'frise',
    });
  });

  it.each([
    ['du JSON abîmé', '{"v":1,'],
    ['une version inconnue', '{"v":9,"theme":"lune","textSize":"grande"}'],
    ['un tableau', '[1,2]'],
  ])('ignore %s', (_, raw) => {
    const storage = new MemoryStorage();
    storage.setItem('placegratos:preferences', raw);

    expect(new LocalPreferencesStore(asStorage(storage)).read()).toEqual(
      DEFAULT_DISPLAY_PREFERENCES,
    );
  });

  it('remplace seulement le champ hors liste par sa valeur par défaut', () => {
    const storage = new MemoryStorage();
    storage.setItem('placegratos:preferences', '{"v":1,"theme":"rose","textSize":"grande"}');

    expect(new LocalPreferencesStore(asStorage(storage)).read()).toEqual({
      ...DEFAULT_DISPLAY_PREFERENCES,
      textSize: 'grande',
    });
  });

  it('lit les réglages de conduite et de position, et leurs défauts', () => {
    const storage = new MemoryStorage();
    const store = new LocalPreferencesStore(asStorage(storage));
    expect(store.read()).toMatchObject({
      navApp: 'ask',
      defaultPricing: 'free',
      defaultRadius: 2000,
      liveLocation: true,
    });

    store.write({
      ...DEFAULT_DISPLAY_PREFERENCES,
      navApp: 'waze',
      defaultPricing: 'all',
      defaultRadius: 5000,
      liveLocation: false,
    });
    expect(store.read()).toMatchObject({
      navApp: 'waze',
      defaultPricing: 'all',
      defaultRadius: 5000,
      liveLocation: false,
    });

    storage.setItem(
      'placegratos:preferences',
      '{"v":1,"navApp":"tomtom","defaultPricing":"partial","defaultRadius":3000,"liveLocation":"oui"}',
    );
    expect(store.read()).toMatchObject({
      navApp: 'ask',
      defaultPricing: 'free',
      defaultRadius: 2000,
      liveLocation: true,
    });
  });

  it('lit un enregistrement d’avant le schéma de gratuité (cadran par défaut)', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      'placegratos:preferences',
      '{"v":1,"theme":"lune","textSize":"normale","pinStyle":"halo"}',
    );
    expect(new LocalPreferencesStore(asStorage(storage)).read().freeSchema).toBe('cadran');
  });

  it('lit un enregistrement d’avant le style des pins (Halo par défaut) et ignore un style inconnu', () => {
    const storage = new MemoryStorage();
    storage.setItem('placegratos:preferences', '{"v":1,"theme":"lune","textSize":"normale"}');
    expect(new LocalPreferencesStore(asStorage(storage)).read().pinStyle).toBe('halo');

    storage.setItem(
      'placegratos:preferences',
      '{"v":1,"theme":"lune","textSize":"normale","pinStyle":"rose"}',
    );
    expect(new LocalPreferencesStore(asStorage(storage)).read().pinStyle).toBe('halo');
  });

  it('fonctionne sans stockage ou avec un stockage qui refuse tout', () => {
    for (const storage of [null, asStorage(brokenStorage)]) {
      const store = new LocalPreferencesStore(storage);
      expect(() =>
        store.write({ ...DEFAULT_DISPLAY_PREFERENCES, theme: 'lune', textSize: 'grande' }),
      ).not.toThrow();
      expect(() => store.cacheResolvedTheme('lune', null)).not.toThrow();
      expect(store.read()).toEqual(DEFAULT_DISPLAY_PREFERENCES);
    }
  });

  it('met en cache le thème calculé et son échéance pour le lancement', () => {
    const storage = new MemoryStorage();

    new LocalPreferencesStore(asStorage(storage)).cacheResolvedTheme('lune', new Date(1000));

    expect(JSON.parse(storage.items.get('placegratos:theme') ?? '')).toEqual({
      theme: 'lune',
      until: 1000,
    });
  });
});

describe('InMemoryPreferencesStore', () => {
  it('part des valeurs données et garde le dernier thème mis en cache', () => {
    const store = new InMemoryPreferencesStore({ theme: 'lune' });

    store.cacheResolvedTheme('lune', null);

    expect(store.read()).toEqual({ ...DEFAULT_DISPLAY_PREFERENCES, theme: 'lune' });
    expect(store.cached).toEqual({ theme: 'lune', until: null });
  });
});

describe('LocalPreferencesStore, stockage bloqué par le navigateur', () => {
  it('ne casse pas le démarrage quand le simple accès à localStorage lève', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    try {
      const store = new LocalPreferencesStore();
      expect(store.read()).toEqual(DEFAULT_DISPLAY_PREFERENCES);
      expect(() =>
        store.write({ ...DEFAULT_DISPLAY_PREFERENCES, theme: 'lune', textSize: 'grande' }),
      ).not.toThrow();
      expect(() => store.cacheResolvedTheme('lune', null)).not.toThrow();
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});
