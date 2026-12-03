// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Coordinates } from '@domain/geo/coordinates';
import { ParkingFilters } from '@domain/search/parking-filters';
import { InMemoryParkingGateway } from '@infrastructure/in-memory/in-memory-parking.gateway';
import { ListPage } from '@ui/features/search/list-page';
import { aRecord } from '../../support/parking.builder';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

/** Erlon (49.2577, 4.0287), position du faux GPS ; ≈ 111 m par millième de latitude. */
const north = (meters: number) =>
  Coordinates.fromSnapshot({ latitude: 49.2577 + meters / 111_000, longitude: 4.0287 });

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  setVisibility('visible');
});

const renderList = () => {
  const test = createTestContainer([
    aRecord({ id: 'near', name: 'Parking Proche', coordinates: north(300) }),
  ]);
  renderInApp(
    <ListPage filters={ParkingFilters.DEFAULT} onFiltersChange={() => undefined} />,
    test.container,
  );
  return test;
};

describe('Position en direct dans la Liste', () => {
  it('suit la personne : les distances bougent sur l’appareil, sans nouvelle recherche avant 500 m', async () => {
    const search = vi.spyOn(InMemoryParkingGateway.prototype, 'findNearby');
    const { geolocation } = renderList();

    expect(await screen.findByText('à 300 m')).toBeInTheDocument();
    const searches = search.mock.calls.length;

    act(() => geolocation.moveTo(north(200)));

    expect(await screen.findByText('à 100 m', {}, { timeout: 2500 })).toBeInTheDocument();
    expect(search.mock.calls.length).toBe(searches);
  });

  it('relance la recherche après 500 m de déplacement', async () => {
    const search = vi.spyOn(InMemoryParkingGateway.prototype, 'findNearby');
    const { geolocation } = renderList();
    await screen.findByText('à 300 m');
    const searches = search.mock.calls.length;

    act(() => geolocation.moveTo(north(700)));

    await waitFor(() => expect(search.mock.calls.length).toBeGreaterThan(searches), {
      timeout: 2500,
    });
  });

  it('garde la dernière position sur l’appareil pour le prochain lancement', async () => {
    renderList();
    await screen.findByText('à 300 m');

    expect(JSON.parse(localStorage.getItem('placegratos:last-position') ?? 'null')).toEqual({
      latitude: 49.2577,
      longitude: 4.0287,
    });
  });

  it('cesse de suivre la position quand l’app passe en arrière-plan, et reprend au retour', async () => {
    const { geolocation } = renderList();
    await screen.findByText('à 300 m');
    expect(geolocation.watching).toBe(1);

    act(() => setVisibility('hidden'));
    expect(geolocation.watching).toBe(0);

    act(() => setVisibility('visible'));
    expect(geolocation.watching).toBe(1);
  });
});
