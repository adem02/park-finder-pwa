// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DATA_SOURCES } from '@ui/features/legal/data-sources';
import { DataSourcesPage } from '@ui/features/legal/data-sources-page';
import { PRIVACY_CONTACT, PrivacyPage } from '@ui/features/legal/privacy-page';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(cleanup);

const renderSignedOut = (page: React.ReactElement) =>
  renderInApp(page, createTestContainer([], { signedIn: false }).container);

describe('DataSourcesPage', () => {
  it('cite chaque source avec sa licence et la date de ses données', async () => {
    renderSignedOut(<DataSourcesPage />);

    expect(await screen.findByRole('heading', { name: 'Sources des données' })).toBeTruthy();
    for (const source of DATA_SOURCES) {
      expect(screen.getByRole('heading', { name: source.name })).toBeTruthy();
      expect(screen.getAllByRole('link', { name: source.licence })[0]?.getAttribute('href')).toBe(
        source.licenceUrl,
      );
    }
    expect(screen.getAllByText(/^Données : /)).toHaveLength(DATA_SOURCES.length);
  });

  it('crédite OpenStreetMap sous ODbL et donne un contact pour signaler une erreur', async () => {
    renderSignedOut(<DataSourcesPage />);

    const osm = DATA_SOURCES.find((source) => source.name.includes('OpenStreetMap'));
    expect(osm?.licence).toMatch(/ODbL/);
    expect(osm?.url).toBe('https://www.openstreetmap.org/copyright');
    const contact = await screen.findByRole('link', { name: PRIVACY_CONTACT });
    expect(contact.getAttribute('href')).toBe(`mailto:${PRIVACY_CONTACT}`);
  });

  it('est accessible depuis la politique de confidentialité', async () => {
    renderSignedOut(<PrivacyPage />);

    const link = await screen.findByRole('link', { name: 'Sources des données' });
    expect(link.getAttribute('href')).toBe('/sources');
  });
});
