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

    // Cadrée à l'arrivée, puis recadrée une fois la liste des parkings dépliée sous le cercle.
    await waitFor(() =>
      expect(camera.fitArea).toEqual([
        { center: GARE.coordinates, radius: 2000 },
        { center: GARE.coordinates, radius: 2000 },
      ]),
    );
    // Le premier point GPS arrive (Erlon) : la caméra reste sur la destination.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(camera.flyTo).toEqual([]);
  });

  it('quitter la destination laisse la carte où elle est : la recherche continue sur la zone affichée', async () => {
    const search = vi.spyOn(InMemoryParkingGateway.prototype, 'findNearby');
    renderInApp(<Harness />, createTestContainer([]).container);
    await waitFor(() => expect(camera.fitArea).toHaveLength(2));

    fireEvent.click(await screen.findByRole('button', { name: 'Quitter la destination' }));

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Gare de Reims' })).not.toBeInTheDocument(),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    // Pas de retour vers la personne : le bouton « Me localiser » est là pour ça.
    expect(camera.flyTo).toEqual([]);
    expect(search.mock.calls.at(-1)?.[0].center.latitude).toBeCloseTo(GARE.coordinates.latitude, 2);
  });
});
