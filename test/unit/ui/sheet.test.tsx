// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sheet } from '@ui/components/sheet';

afterEach(cleanup);

function renderSheet(onClose = vi.fn()) {
  render(
    <Sheet open title="Filtres" onClose={onClose} footer={<button type="button">Appliquer</button>}>
      <p>Contenu long</p>
    </Sheet>,
  );
  return onClose;
}

const grabber = () => document.querySelector('[data-sheet-grabber]') as HTMLElement;

describe('Sheet', () => {
  it('garde les actions du pied hors de la zone qui défile, toujours visibles', () => {
    renderSheet();

    const apply = screen.getByRole('button', { name: 'Appliquer' });
    const body = document.querySelector('[data-sheet-body]') as HTMLElement;
    expect(body).toHaveTextContent('Contenu long');
    expect(body.contains(apply)).toBe(false);
    expect(apply.closest('[data-sheet-footer]')).not.toBeNull();
  });

  it('se ferme quand on la glisse vers le bas par sa poignée', () => {
    const onClose = renderSheet();

    fireEvent.pointerDown(grabber(), { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(grabber(), { clientY: 260, pointerId: 1 });
    fireEvent.pointerUp(grabber(), { clientY: 260, pointerId: 1 });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reste ouverte après un petit glissé, qui la ramène en place', () => {
    const onClose = renderSheet();

    fireEvent.pointerDown(grabber(), { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(grabber(), { clientY: 120, pointerId: 1 });
    fireEvent.pointerUp(grabber(), { clientY: 120, pointerId: 1 });

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Filtres' }).style.transform).toBe('');
  });

  it('à la souris, un bouton relâché hors de la feuille n’y laisse pas un glissé accroché', () => {
    renderSheet();

    fireEvent.pointerDown(grabber(), {
      clientY: 100,
      pointerId: 1,
      pointerType: 'mouse',
      buttons: 1,
    });
    fireEvent.pointerMove(grabber(), {
      clientY: 300,
      pointerId: 1,
      pointerType: 'mouse',
      buttons: 0,
    });

    expect(screen.getByRole('dialog', { name: 'Filtres' }).style.transform).toBe('');
  });
});
