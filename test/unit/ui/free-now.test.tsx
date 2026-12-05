// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TOTALLY_FREE, type FreeConditions } from '@domain/parking/free-conditions';
import { FreeNow } from '@ui/features/parking/free-now/free-now';

afterEach(cleanup);

const LUNDY: FreeConditions = {
  pricing: 'partial',
  freeFirstMinutes: null,
  maxStayMinutes: 120,
  discRequired: true,
  freeWindows: [
    { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa'], from: '12:00', to: '14:00' },
    { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa'], from: '19:00', to: '09:00' },
    { days: ['su'], from: '00:00', to: '23:59' },
  ],
};
const paris = (iso: string) => new Date(`${iso}+01:00`);
const FRIDAY_NOON = paris('2026-12-04T12:40:00');

describe('FreeNow', () => {
  it('dit gratuit maintenant, jusqu’à quand, avec le cadran du jour et les panonceaux', () => {
    render(<FreeNow conditions={LUNDY} now={FRIDAY_NOON} schema="cadran" size="compact" />);

    expect(screen.getByText('GRATUIT')).toBeInTheDocument();
    expect(screen.getByText('encore 1 h 20')).toBeInTheDocument();
    expect(screen.getByText('jusqu’à 14 h')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: 'Gratuit aujourd’hui de 0 h à 9 h, de 12 h à 14 h et de 19 h à minuit. Il est 12 h 40.',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 h max')).toBeInTheDocument();
    expect(screen.getByText('Disque obligatoire')).toBeInTheDocument();
  });

  it('montre la frise quand on la préfère au cadran', () => {
    render(<FreeNow conditions={LUNDY} now={FRIDAY_NOON} schema="frise" size="compact" />);

    expect(screen.getByRole('img', { name: /Gratuit aujourd’hui/ })).toHaveAttribute(
      'data-schema',
      'frise',
    );
    // La frise est large : dans l'aperçu, elle passe sous le texte au lieu de l'écraser.
    expect(screen.getByText('GRATUIT').closest('[data-layout]')).toHaveAttribute(
      'data-layout',
      'stacked',
    );
  });

  it('passe à PAYANT quand le créneau se termine, l’aperçu restant ouvert', () => {
    const { rerender } = render(
      <FreeNow conditions={LUNDY} now={FRIDAY_NOON} schema="cadran" size="compact" />,
    );

    rerender(
      <FreeNow
        conditions={LUNDY}
        now={paris('2026-12-04T14:05:00')}
        schema="cadran"
        size="compact"
      />,
    );

    expect(screen.getByText('PAYANT')).toBeInTheDocument();
    expect(screen.getByText('gratuit dès 19 h')).toBeInTheDocument();
  });

  it('totalement gratuit : 24 h/24, anneau entier, aucun panonceau', () => {
    render(<FreeNow conditions={TOTALLY_FREE} now={FRIDAY_NOON} schema="cadran" size="compact" />);

    expect(screen.getByText('24 h/24')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Gratuit toute la journée/ })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Conditions' })).not.toBeInTheDocument();
  });

  it('premières minutes gratuites : un chrono et « Puis payant »', () => {
    const minutes: FreeConditions = { ...TOTALLY_FREE, pricing: 'partial', freeFirstMinutes: 30 };
    render(<FreeNow conditions={minutes} now={FRIDAY_NOON} schema="cadran" size="compact" />);

    expect(
      screen.getByRole('img', { name: '30 min gratuites à partir de votre arrivée' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Puis payant')).toBeInTheDocument();
  });
});
