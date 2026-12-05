// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PinLegend } from '@ui/features/map/pin-legend';

afterEach(cleanup);

describe('PinLegend', () => {
  it('résume les pins en quelques mots : disponibilité et gratuité sous conditions', () => {
    render(<PinLegend />);

    const legend = screen.getByRole('list', { name: 'Légende des pins' });
    const items = within(legend)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(items).toEqual(['Libre', 'Info ancienne', 'Complet', 'Pas d’info', 'Sous conditions']);
  });
});
