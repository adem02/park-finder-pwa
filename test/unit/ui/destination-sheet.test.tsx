// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NetworkError, ServerError } from '@application/errors/gateway.errors';
import { SearchPlaces } from '@application/destination/search-places.use-case';
import type { Place } from '@domain/destination/place';
import { err } from '@domain/shared/result';
import { InMemoryPlacesStore } from '@infrastructure/in-memory/in-memory-places.store';
import { DestinationSheet } from '@ui/features/destination/destination-sheet';
import { NOW, aParking } from '../../support/parking.builder';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(cleanup);

const GARE: Place = {
  label: 'Gare de Reims',
  detail: 'Reims',
  coordinates: { latitude: 49.25958, longitude: 4.02429 },
};

function renderSheet(
  props: Partial<Parameters<typeof DestinationSheet>[0]> = {},
  places = new InMemoryPlacesStore(),
) {
  const onDestinationChange = vi.fn();
  const { container } = createTestContainer([]);
  renderInApp(
    <DestinationSheet
      destination={null}
      onDestinationChange={onDestinationChange}
      parkings={[]}
      now={NOW}
      onParkingSelect={() => undefined}
      {...props}
    />,
    { ...container, places },
  );
  return { onDestinationChange, places };
}

const openAndType = async (text: string) => {
  fireEvent.click(await screen.findByRole('button', { name: 'Où allez-vous ?' }));
  fireEvent.change(await screen.findByRole('searchbox', { name: 'Où allez-vous ?' }), {
    target: { value: text },
  });
};

describe('DestinationSheet', () => {
  it('repliée sur « Où allez-vous ? », s’ouvre sur la saisie et propose des lieux', async () => {
    const { onDestinationChange, places } = renderSheet();

    await openAndType('gare');
    fireEvent.click(await screen.findByRole('button', { name: /Gare de Reims/ }));

    expect(onDestinationChange).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Gare de Reims' }),
    );
    expect(places.read().recents.map((place) => place.label)).toEqual(['Gare de Reims']);
  });

  it('enregistre Maison depuis une recherche, puis y va en un appui', async () => {
    const { onDestinationChange, places } = renderSheet();

    fireEvent.click(await screen.findByRole('button', { name: 'Où allez-vous ?' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Définir Maison' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Adresse de Maison' }), {
      target: { value: 'vesle' },
    });
    fireEvent.click(await screen.findByRole('button', { name: /12 Rue de Vesle/ }));

    expect(places.read().home?.label).toBe('12 Rue de Vesle');
    expect(onDestinationChange).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByRole('button', { name: /Maison · 12 Rue de Vesle/ }));
    expect(onDestinationChange).toHaveBeenCalledWith(
      expect.objectContaining({ label: '12 Rue de Vesle' }),
    );
  });

  it('montre les destinations récentes et la légende des pins', async () => {
    renderSheet({}, new InMemoryPlacesStore({ recents: [GARE] }));

    fireEvent.click(await screen.findByRole('button', { name: 'Où allez-vous ?' }));

    const recents = await screen.findByRole('list', { name: 'Récents' });
    expect(within(recents).getByRole('button', { name: /Gare de Reims/ })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Légende des pins' })).toBeInTheDocument();
  });

  it('dit que la recherche est indisponible quand le réseau manque', async () => {
    const onDestinationChange = vi.fn();
    const { container } = createTestContainer([]);
    renderInApp(
      <DestinationSheet
        destination={null}
        onDestinationChange={onDestinationChange}
        parkings={[]}
        now={NOW}
        onParkingSelect={() => undefined}
      />,
      {
        ...container,
        useCases: {
          ...container.useCases,
          searchPlaces: new SearchPlaces({
            search: () => Promise.resolve(err(new NetworkError('offline'))),
          }),
        },
      },
    );

    await openAndType('gare');

    expect(await screen.findByRole('alert')).toHaveTextContent('Recherche indisponible');
  });

  it('en mode destination : la destination, le retour autour de moi et les parkings à pied', async () => {
    const onParkingSelect = vi.fn();
    const { onDestinationChange } = renderSheet({
      destination: GARE,
      onParkingSelect,
      parkings: [
        aParking({ id: 'loin', name: 'Parking Loin', distanceMeters: 900 }),
        aParking({ id: 'pres', name: 'Parking Près', distanceMeters: 300 }),
      ],
    });

    expect(await screen.findByRole('heading', { name: 'Gare de Reims' })).toBeInTheDocument();
    const rows = screen.getAllByRole('button', { name: /min à pied/ });
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Parking Près'),
      expect.stringContaining('Parking Loin'),
    ]);
    expect(rows[0]).toHaveTextContent('4 min à pied');

    fireEvent.click(rows[0] as HTMLElement);
    expect(onParkingSelect).toHaveBeenCalledWith('pres');

    fireEvent.click(screen.getByRole('button', { name: 'Revenir autour de moi' }));
    await waitFor(() => expect(onDestinationChange).toHaveBeenCalledWith(null));
  });

  it('défiler la feuille ouverte ne la ferme pas ; seule la poignée se glisse vers le bas', async () => {
    renderSheet({}, new InMemoryPlacesStore({ recents: [GARE] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Où allez-vous ?' }));
    const recent = await screen.findByRole('button', { name: /Gare de Reims/ });

    fireEvent.pointerDown(recent, { clientY: 300 });
    fireEvent.pointerUp(recent, { clientY: 380 });
    expect(screen.getByRole('searchbox', { name: 'Où allez-vous ?' })).toBeInTheDocument();

    const handle = document.querySelector('[data-sheet-handle]') as HTMLElement;
    fireEvent.pointerDown(handle, { clientY: 300 });
    fireEvent.pointerUp(handle, { clientY: 380 });
    expect(screen.queryByRole('searchbox', { name: 'Où allez-vous ?' })).not.toBeInTheDocument();
  });

  it('dit quand le service d’adresses ne répond pas, et quand la recherche est en cours', async () => {
    const { container } = createTestContainer([]);
    const failing = {
      ...container,
      useCases: {
        ...container.useCases,
        searchPlaces: new SearchPlaces({
          search: () => Promise.resolve(err(new ServerError(503))),
        }),
      },
    };
    renderInApp(
      <DestinationSheet
        destination={null}
        onDestinationChange={() => undefined}
        parkings={[]}
        now={NOW}
        onParkingSelect={() => undefined}
      />,
      failing,
    );

    await openAndType('gare');
    expect(await screen.findByText('Recherche…')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('ne répond pas');
  });

  it('modifie Maison une fois enregistrée', async () => {
    const places = new InMemoryPlacesStore({ home: GARE });
    renderSheet({}, places);

    fireEvent.click(await screen.findByRole('button', { name: 'Où allez-vous ?' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Modifier Maison' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Adresse de Maison' }), {
      target: { value: 'vesle' },
    });
    fireEvent.click(await screen.findByRole('button', { name: /12 Rue de Vesle/ }));

    expect(places.read().home?.label).toBe('12 Rue de Vesle');
  });
});
