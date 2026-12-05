// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InMemoryPreferencesStore } from '@infrastructure/in-memory/in-memory-preferences.store';
import { Availability } from '@domain/availability/availability';
import { ParkingScore } from '@domain/vote/parking-score';
import { ParkingPreviewCard } from '@ui/features/map/parking-preview-card';
import { NOW, aParking, minutesAgo } from '../../support/parking.builder';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

const render = (ui: ReactElement) => renderInApp(ui, createTestContainer([]).container);

afterEach(cleanup);

describe('ParkingPreviewCard', () => {
  it('affiche le nom, les places libres, la fraîcheur et la distance', async () => {
    const parking = aParking({
      name: 'Parking Erlon',
      totalSpots: 30,
      distanceMeters: 340,
      availability: Availability.reported(12, minutesAgo(4)),
    });

    render(<ParkingPreviewCard parking={parking} now={NOW} onClose={() => {}} />);

    expect(await screen.findByRole('heading', { name: 'Parking Erlon' })).toBeInTheDocument();
    const figures = screen.getByRole('list', { name: 'En bref' });
    expect(figures).toHaveTextContent('340 m');
    expect(figures).toHaveTextContent('12libres · il y a 4 min');
    expect(figures).toHaveTextContent('30places');
  });

  it('affiche « Complet » pour un parking signalé plein', async () => {
    const parking = aParking({ availability: Availability.reported(0, minutesAgo(2)) });

    render(<ParkingPreviewCard parking={parking} now={NOW} onClose={() => {}} />);

    expect(await screen.findByText('Complet')).toBeInTheDocument();
  });

  it('affiche le badge « Vérifié » si le score dépasse 10', async () => {
    render(
      <ParkingPreviewCard
        parking={aParking({ score: ParkingScore.of(11, 0) })}
        now={NOW}
        onClose={() => {}}
      />,
    );

    expect(await screen.findByText('Vérifié')).toBeInTheDocument();
  });

  it('n’affiche pas le badge « Vérifié » à 10 ou moins', async () => {
    render(
      <ParkingPreviewCard
        parking={aParking({ score: ParkingScore.of(10, 0) })}
        now={NOW}
        onClose={() => {}}
      />,
    );

    await screen.findByRole('heading', { name: 'Parking Erlon' });
    expect(screen.queryByText('Vérifié')).not.toBeInTheDocument();
  });

  it('mène à la page détail du parking', async () => {
    render(<ParkingPreviewCard parking={aParking({ id: 'p-42' })} now={NOW} onClose={() => {}} />);

    expect(await screen.findByRole('link', { name: 'Détails' })).toHaveAttribute(
      'href',
      '/parking/p-42',
    );
  });

  it('dit la gratuité à l’instant, en grand', async () => {
    render(<ParkingPreviewCard parking={aParking()} now={NOW} onClose={() => {}} />);

    expect(await screen.findByText('GRATUIT')).toBeInTheDocument();
    expect(screen.getByText('24 h/24')).toBeInTheDocument();
  });

  it('propose « Y aller » avec les applis de navigation', async () => {
    render(<ParkingPreviewCard parking={aParking()} now={NOW} onClose={() => {}} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Y aller' }));

    expect(await screen.findByRole('dialog', { name: 'Y aller avec…' })).toBeInTheDocument();
  });

  it('se ferme avec le bouton « Fermer »', async () => {
    const onClose = vi.fn();

    render(<ParkingPreviewCard parking={aParking()} now={NOW} onClose={onClose} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fermer' }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('se ferme quand on la glisse vers le bas par son en-tête', async () => {
    const onClose = vi.fn();

    render(<ParkingPreviewCard parking={aParking()} now={NOW} onClose={onClose} />);
    const header = (await screen.findByRole('heading', { level: 2 })).closest(
      'header',
    ) as HTMLElement;
    fireEvent.pointerDown(header, { clientY: 400, pointerId: 1 });
    fireEvent.pointerMove(header, { clientY: 560, pointerId: 1 });
    fireEvent.pointerUp(header, { clientY: 560, pointerId: 1 });

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('ouvre directement l’appli GPS choisie dans les Réglages', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const { container } = createTestContainer([]);
    renderInApp(<ParkingPreviewCard parking={aParking()} now={NOW} onClose={() => {}} />, {
      ...container,
      preferences: new InMemoryPreferencesStore({ navApp: 'waze' }),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Y aller' }));

    expect(open).toHaveBeenCalledWith(expect.stringContaining('waze.com'), '_blank', 'noopener');
    expect(screen.queryByRole('dialog', { name: 'Y aller avec…' })).not.toBeInTheDocument();
    open.mockRestore();
  });

  it('propose les applis si celle choisie n’est pas disponible ici (Plans hors Apple)', async () => {
    const { container } = createTestContainer([]);
    renderInApp(<ParkingPreviewCard parking={aParking()} now={NOW} onClose={() => {}} />, {
      ...container,
      preferences: new InMemoryPreferencesStore({ navApp: 'apple-plans' }),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Y aller' }));

    expect(await screen.findByRole('dialog', { name: 'Y aller avec…' })).toBeInTheDocument();
  });
});
