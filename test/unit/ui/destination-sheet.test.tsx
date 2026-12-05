// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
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

const searchScreen = () => screen.findByRole('dialog', { name: 'Rechercher une destination' });
const handle = () => screen.getByRole('button', { name: /^(Agrandir|Réduire)$/ });
const rendered = () => screen.findByRole('region', { name: 'Destination' });

const openAndType = async (text: string) => {
  fireEvent.click(await screen.findByRole('button', { name: 'Où allez-vous ?' }));
  const search = await searchScreen();
  fireEvent.change(within(search).getByRole('searchbox', { name: 'Où allez-vous ?' }), {
    target: { value: text },
  });
};

describe('DestinationSheet', () => {
  it('le champ ouvre une recherche plein écran, qui propose des lieux et se referme au choix', async () => {
    const { onDestinationChange, places } = renderSheet();

    await openAndType('gare');
    expect(within(await searchScreen()).getByRole('searchbox')).toHaveFocus();
    fireEvent.click(await screen.findByRole('button', { name: /Gare de Reims/ }));

    expect(onDestinationChange).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Gare de Reims' }),
    );
    expect(places.read().recents.map((place) => place.label)).toEqual(['Gare de Reims']);
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Rechercher une destination' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('« Retour » referme la recherche plein écran et oublie la saisie', async () => {
    renderSheet();

    await openAndType('gare');
    fireEvent.click(within(await searchScreen()).getByRole('button', { name: 'Retour' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Rechercher une destination' }),
      ).not.toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Où allez-vous ?' }));
    expect(within(await searchScreen()).getByRole('searchbox')).toHaveValue('');
  });

  it('enregistre Maison depuis une recherche, puis y va en un appui', async () => {
    const { onDestinationChange, places } = renderSheet();
    await rendered();

    fireEvent.click(handle());
    fireEvent.click(await screen.findByRole('button', { name: 'Définir Maison' }));
    fireEvent.change(
      within(await searchScreen()).getByRole('searchbox', { name: 'Adresse de Maison' }),
      { target: { value: 'vesle' } },
    );
    fireEvent.click(await screen.findByRole('button', { name: /12 Rue de Vesle/ }));

    expect(places.read().home?.label).toBe('12 Rue de Vesle');
    expect(onDestinationChange).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByRole('button', { name: /Maison.*12 Rue de Vesle/ }));
    expect(onDestinationChange).toHaveBeenCalledWith(
      expect.objectContaining({ label: '12 Rue de Vesle' }),
    );
  });

  it('la recherche montre les récents avant toute saisie', async () => {
    renderSheet({}, new InMemoryPlacesStore({ recents: [GARE] }));

    fireEvent.click(await screen.findByRole('button', { name: 'Où allez-vous ?' }));

    const recents = within(await searchScreen()).getByRole('list', { name: 'Récents' });
    expect(within(recents).getByRole('button', { name: /Gare de Reims/ })).toBeInTheDocument();
  });

  it('repliée, ne montre que le champ ; la poignée l’agrandit sur mes lieux, les récents et la légende', async () => {
    renderSheet({}, new InMemoryPlacesStore({ recents: [GARE] }));
    await rendered();

    expect(handle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Légende des pins' })).not.toBeInTheDocument();

    fireEvent.click(handle());

    expect(handle()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('list', { name: 'Légende des pins' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Récents' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Définir Maison' })).toBeInTheDocument();
  });

  it('se glisse vers le haut pour s’agrandir, vers le bas pour se replier', async () => {
    renderSheet();
    await rendered();
    const grip = document.querySelector('[data-sheet-drag]') as HTMLElement;

    fireEvent.pointerDown(grip, { clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(grip, { clientY: 380, pointerId: 1 });
    fireEvent.pointerUp(grip, { clientY: 380, pointerId: 1 });
    expect(handle()).toHaveAttribute('aria-expanded', 'true');

    fireEvent.pointerDown(grip, { clientY: 380, pointerId: 2 });
    fireEvent.pointerMove(grip, { clientY: 500, pointerId: 2 });
    fireEvent.pointerUp(grip, { clientY: 500, pointerId: 2 });
    expect(handle()).toHaveAttribute('aria-expanded', 'false');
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

  it('en mode destination : la destination, la sortie du mode et les parkings à pied', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Quitter la destination' }));
    await waitFor(() => expect(onDestinationChange).toHaveBeenCalledWith(null));
  });

  it('en mode destination : la liste se replie d’un glissé pour dégager la carte', async () => {
    renderSheet({
      destination: GARE,
      parkings: [aParking({ id: 'pres', name: 'Parking Près', distanceMeters: 300 })],
    });
    await rendered();
    expect(handle()).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(handle());

    expect(handle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('heading', { name: 'Gare de Reims' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /min à pied/ })).not.toBeInTheDocument();
  });

  it('défiler la feuille agrandie ne la replie pas : seul le haut de la feuille se glisse', async () => {
    renderSheet({}, new InMemoryPlacesStore({ recents: [GARE] }));
    await rendered();
    fireEvent.click(handle());
    const recent = screen.getByRole('button', { name: /Gare de Reims/ });

    fireEvent.pointerDown(recent, { clientY: 300, pointerId: 1 });
    fireEvent.pointerMove(recent, { clientY: 420, pointerId: 1 });
    fireEvent.pointerUp(recent, { clientY: 420, pointerId: 1 });

    expect(handle()).toHaveAttribute('aria-expanded', 'true');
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
    fireEvent.click(within(await searchScreen()).getByRole('button', { name: 'Modifier Maison' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Adresse de Maison' }), {
      target: { value: 'vesle' },
    });
    fireEvent.click(await screen.findByRole('button', { name: /12 Rue de Vesle/ }));

    expect(places.read().home?.label).toBe('12 Rue de Vesle');
  });

  it('une fois posée agrandie, la zone suit son contenu (hauteur auto), même sans animation', async () => {
    renderSheet();
    await rendered();

    fireEvent.click(handle());

    const region = document.querySelector('[data-expandable-region]') as HTMLElement;
    expect(region.style.height).toBe('auto');
  });

  it('changer de destination depuis le mode destination redéplie la liste des parkings', async () => {
    function Harness() {
      const [destination, setDestination] = useState<Place | null>(GARE);
      return (
        <DestinationSheet
          destination={destination}
          onDestinationChange={setDestination}
          parkings={[aParking({ id: 'pres', name: 'Parking Près', distanceMeters: 300 })]}
          now={NOW}
          onParkingSelect={() => undefined}
        />
      );
    }
    renderInApp(<Harness />, createTestContainer([]).container);
    fireEvent.click(await screen.findByRole('button', { name: /Autour de/ }));
    fireEvent.change(within(await searchScreen()).getByRole('searchbox'), {
      target: { value: 'vesle' },
    });
    fireEvent.click(await screen.findByRole('button', { name: /12 Rue de Vesle/ }));

    expect(await screen.findByRole('heading', { name: '12 Rue de Vesle' })).toBeInTheDocument();
    expect(handle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('à la souris, un bouton relâché hors de la feuille n’y laisse pas un glissé accroché', async () => {
    renderSheet();
    await rendered();
    const grip = document.querySelector('[data-sheet-drag]') as HTMLElement;
    const region = document.querySelector('[data-expandable-region]') as HTMLElement;

    fireEvent.pointerDown(grip, { clientY: 500, pointerId: 1, pointerType: 'mouse', buttons: 1 });
    // Relâché ailleurs : la feuille ne l'a pas vu. Puis la souris repasse, bouton levé.
    fireEvent.pointerMove(grip, { clientY: 300, pointerId: 1, pointerType: 'mouse', buttons: 0 });

    expect(region.style.transition).toBe('');
  });
});
