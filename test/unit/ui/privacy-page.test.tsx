// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LoginPage } from '@ui/features/auth/login-page';
import { PRIVACY_CONTACT, PrivacyPage } from '@ui/features/legal/privacy-page';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(cleanup);

const renderSignedOut = (page: React.ReactElement) =>
  renderInApp(page, createTestContainer([], { signedIn: false }).container);

describe('PrivacyPage', () => {
  it('donne le contact pour exercer ses droits', async () => {
    renderSignedOut(<PrivacyPage />);

    expect(
      await screen.findByRole('heading', { name: 'Politique de confidentialité' }),
    ).toBeTruthy();
    const contacts = screen.getAllByRole('link', { name: PRIVACY_CONTACT });
    expect(contacts[0]?.getAttribute('href')).toBe(`mailto:${PRIVACY_CONTACT}`);
  });

  it('identifie l’éditeur dans « Vos droits », sans section dédiée en tête', async () => {
    renderSignedOut(<PrivacyPage />);

    const rights = (await screen.findByRole('heading', { name: 'Vos droits' })).closest('section');
    expect(rights?.textContent).toMatch(/édite PlaceGratos à titre bénévole, Ahmed Dem/);
    expect(screen.queryByRole('heading', { name: 'Responsable du traitement' })).toBeNull();
  });

  it('mentionne les journaux techniques et leur durée de conservation', async () => {
    renderSignedOut(<PrivacyPage />);

    expect(await screen.findByText(/type de navigateur/)).toBeTruthy();
    expect(screen.getByText('Journaux techniques : 7 jours.')).toBeTruthy();
  });

  it('dit où vont l’adresse saisie et les lieux enregistrés', async () => {
    renderSignedOut(<PrivacyPage />);

    expect(
      await screen.findByText(/Recherche d’adresses : Géoplateforme de l’IGN/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Maison, Travail, destinations récentes/)).toBeInTheDocument();
  });

  it('est accessible depuis la connexion', async () => {
    renderSignedOut(<LoginPage />);

    const link = await screen.findByRole('link', { name: 'Confidentialité' });
    expect(link.getAttribute('href')).toBe('/confidentialite');
  });
});
