// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CurrentUser } from '@domain/user/current-user';
import { DEMO_USER } from '@infrastructure/in-memory/in-memory-parking.store';
import { InMemoryPreferencesStore } from '@infrastructure/in-memory/in-memory-preferences.store';
import { SettingsPage } from '@ui/features/settings/settings-page';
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

const renderSettings = () => {
  const preferences = new InMemoryPreferencesStore();
  const { container } = createTestContainer([]);
  renderInApp(<SettingsPage user={me} />, { ...container, preferences });
  return { preferences };
};

describe('Page Réglages', () => {
  it('propose les 4 thèmes, « Soleil et lune » par défaut, et les 3 tailles de texte', async () => {
    renderSettings();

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
    const { preferences } = renderSettings();

    fireEvent.click(await screen.findByRole('radio', { name: 'Lune' }));

    expect(document.documentElement.dataset.theme).toBe('lune');
    expect(preferences.read().theme).toBe('lune');
  });

  it('agrandit le texte', async () => {
    const { preferences } = renderSettings();

    fireEvent.click(await screen.findByRole('radio', { name: 'Très grande' }));

    expect(document.documentElement.dataset.textSize).toBe('tres-grande');
    expect(preferences.read().textSize).toBe('tres-grande');
  });

  it('propose le style des pins, Halo par défaut, et garde le choix Bulles', async () => {
    const { preferences } = renderSettings();

    const group = await screen.findByRole('group', { name: 'Style des pins' });
    expect(within(group).getByRole('radio', { name: 'Halo' })).toBeChecked();
    fireEvent.click(within(group).getByRole('radio', { name: 'Bulles' }));

    expect(preferences.read().pinStyle).toBe('bulles');
  });

  it('propose le schéma de gratuité, Cadran par défaut, et garde le choix Frise', async () => {
    const { preferences } = renderSettings();

    const group = await screen.findByRole('group', { name: 'Schéma de gratuité' });
    expect(within(group).getByRole('radio', { name: 'Cadran' })).toBeChecked();
    fireEvent.click(within(group).getByRole('radio', { name: 'Frise' }));

    expect(preferences.read().freeSchema).toBe('frise');
  });

  it('range les réglages par sections', async () => {
    renderSettings();

    for (const name of ['Apparence', 'Carte', 'Conduite', 'Position', 'Compte', 'À propos']) {
      expect(await screen.findByRole('heading', { name, level: 2 })).toBeInTheDocument();
    }
  });

  it('annonce les prochaines bascules en automatique', async () => {
    renderSettings();

    expect(
      await screen.findByText(/^Ce soir, Lune à \d+ h( \d+)? · demain, Soleil à \d+ h( \d+)?$/),
    ).toBeInTheDocument();
  });

  it('règle la conduite : appli GPS, gratuité et rayon par défaut', async () => {
    const { preferences } = renderSettings();

    fireEvent.click(await screen.findByRole('radio', { name: 'Waze' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Toutes' }));
    fireEvent.click(screen.getByRole('radio', { name: '5 km' }));

    expect(preferences.read()).toMatchObject({
      navApp: 'waze',
      defaultPricing: 'all',
      defaultRadius: 5000,
    });
  });

  it('coupe le suivi de la position en direct', async () => {
    const { preferences } = renderSettings();

    fireEvent.click(await screen.findByRole('switch', { name: /Suivre ma position en direct/ }));

    expect(preferences.read().liveLocation).toBe(false);
  });

  it('regroupe le compte et l’à-propos', async () => {
    renderSettings();

    expect(await screen.findByRole('button', { name: 'Se déconnecter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Supprimer mon compte' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Modifier' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Confidentialité' })).toHaveAttribute(
      'href',
      '/confidentialite',
    );
    expect(screen.getByRole('link', { name: 'Sources des données' })).toHaveAttribute(
      'href',
      '/sources',
    );
    expect(screen.getByText(`Version ${__APP_VERSION__}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rechercher une mise à jour' })).toBeInTheDocument();
  });

  it('ne propose que les applis disponibles sur l’appareil (pas Plans hors Apple)', async () => {
    renderSettings();

    const group = await screen.findByRole('group', { name: 'Appli GPS' });
    expect(within(group).queryByRole('radio', { name: 'Plans' })).not.toBeInTheDocument();
    expect(within(group).getByRole('radio', { name: 'Waze' })).toBeInTheDocument();
  });

  it('garde le bouton Retour à portée en haut, même après avoir défilé', () => {
    const css = readFileSync(
      join(__dirname, '../../../src/ui/features/settings/settings.module.css'),
      'utf8',
    );
    const header = css.slice(css.indexOf('.header {'), css.indexOf('}', css.indexOf('.header {')));
    expect(header).toMatch(/position:\s*sticky/);
    expect(header).toMatch(/top:\s*0/);
  });
});
