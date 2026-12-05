// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useImperativeHandle, useState, type Ref } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '@domain/destination/place';
import { ParkingFilters } from '@domain/search/parking-filters';
import { InMemoryParkingGateway } from '@infrastructure/in-memory/in-memory-parking.gateway';
import { MapPage } from '@ui/features/map/map-page';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

/** MapLibre ne tourne pas dans jsdom : une carte simulée enregistre les mouvements de caméra demandés. */
const camera = vi.hoisted(() => ({
  flyTo: [] as { latitude: number; longitude: number }[],
  fitArea: [] as { center: { latitude: number; longitude: number }; radius: number }[],
}));

vi.mock('@ui/map/lazy-map-view', () => ({
  LazyMapView: function FakeMapView({
    ref,
  }: {
    ref?: Ref<{
      flyTo(center: { latitude: number; longitude: number }): void;
      fitArea(center: { latitude: number; longitude: number }, radius: number): void;
    }>;
  }) {
    useImperativeHandle(ref, () => ({
      flyTo: (center) => camera.flyTo.push(center),
      fitArea: (center, radius) => camera.fitArea.push({ center, radius }),
    }));
    return <div data-testid="carte" />;
  },
}));

const GARE: Place = {
  label: 'Gare de Reims',
  detail: null,
  coordinates: { latitude: 49.26958, longitude: 4.02429 },
};

function Harness() {
  const [destination, setDestination] = useState<Place | null>(GARE);
  return (
    <MapPage
      filters={ParkingFilters.DEFAULT}
      onFiltersChange={() => undefined}
      destination={destination}
      onDestinationChange={setDestination}
    />
  );
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  camera.flyTo.length = 0;
  camera.fitArea.length = 0;
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Carte en mode destination', () => {
  it('cadre tout le cercle du rayon sur la destination, sans repartir vers la personne', async () => {
    renderInApp(<Harness />, createTestContainer([]).container);

    await waitFor(() =>
      expect(camera.fitArea).toEqual([{ center: GARE.coordinates, radius: 2000 }]),
    );
    // Le premier point GPS arrive (Erlon) : la caméra reste sur la destination.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(camera.flyTo).toEqual([]);
  });

  it('« Revenir autour de moi » ramène la carte et la recherche autour de la personne', async () => {
    const search = vi.spyOn(InMemoryParkingGateway.prototype, 'findNearby');
    renderInApp(<Harness />, createTestContainer([]).container);
    await waitFor(() => expect(camera.fitArea).toHaveLength(1));

    fireEvent.click(await screen.findByRole('button', { name: 'Revenir autour de moi' }));

    await waitFor(() => expect(camera.flyTo.at(-1)?.latitude).toBeCloseTo(49.2577, 3));
    await waitFor(() =>
      expect(search.mock.calls.at(-1)?.[0].center.latitude).toBeCloseTo(49.2577, 2),
    );
  });
});
