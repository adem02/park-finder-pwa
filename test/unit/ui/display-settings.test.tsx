// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CurrentUser } from '@domain/user/current-user';
import { DEMO_USER } from '@infrastructure/in-memory/in-memory-parking.store';
import { InMemoryPreferencesStore } from '@infrastructure/in-memory/in-memory-preferences.store';
import { ProfilePage } from '@ui/features/profile/profile-page';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-text-size');
});

const me = CurrentUser.fromSnapshot({
  id: DEMO_USER.id,
  username: 'Vous',
  email: 'demo@parkfinder.app',
  photoUrl: null,
});

const renderProfile = () => {
  const preferences = new InMemoryPreferencesStore();
  const { container } = createTestContainer([]);
  renderInApp(<ProfilePage user={me} />, { ...container, preferences });
  return { preferences };
};

describe('Affichage dans le Profil (choix provisoire avant la page Réglages)', () => {
  it('propose les 4 thèmes, « Soleil et lune » par défaut, et les 3 tailles de texte', async () => {
    renderProfile();

    const theme = await screen.findByRole('group', { name: 'Thème' });
    const choices = within(theme).getAllByRole('radio');
    expect(choices).toHaveLength(4);
    expect(within(theme).getByRole('radio', { name: 'Soleil et lune' })).toBeChecked();
    for (const name of ['Soleil', 'Lune', 'Comme le téléphone']) {
      expect(within(theme).getByRole('radio', { name })).toBeInTheDocument();
    }
    const size = screen.getByRole('group', { name: 'Taille du texte' });
    expect(within(size).getAllByRole('radio')).toHaveLength(3);
    expect(within(size).getByRole('radio', { name: 'Normale' })).toBeChecked();
  });

  it('passe en Lune et garde le choix', async () => {
    const { preferences } = renderProfile();

    fireEvent.click(await screen.findByRole('radio', { name: 'Lune' }));

    expect(document.documentElement.dataset.theme).toBe('lune');
    expect(preferences.read().theme).toBe('lune');
  });

  it('agrandit le texte', async () => {
    const { preferences } = renderProfile();

    fireEvent.click(await screen.findByRole('radio', { name: 'Très grande' }));

    expect(document.documentElement.dataset.textSize).toBe('tres-grande');
    expect(preferences.read().textSize).toBe('tres-grande');
  });

  it('propose le style des pins, Halo par défaut, et garde le choix Bulles', async () => {
    const { preferences } = renderProfile();

    const group = await screen.findByRole('group', { name: 'Style des pins' });
    expect(within(group).getByRole('radio', { name: 'Halo' })).toBeChecked();
    fireEvent.click(within(group).getByRole('radio', { name: 'Bulles' }));

    expect(preferences.read().pinStyle).toBe('bulles');
  });

  it('propose le schéma de gratuité, Cadran par défaut, et garde le choix Frise', async () => {
    const { preferences } = renderProfile();

    const group = await screen.findByRole('group', { name: 'Schéma de gratuité' });
    expect(within(group).getByRole('radio', { name: 'Cadran' })).toBeChecked();
    fireEvent.click(within(group).getByRole('radio', { name: 'Frise' }));

    expect(preferences.read().freeSchema).toBe('frise');
  });
});
