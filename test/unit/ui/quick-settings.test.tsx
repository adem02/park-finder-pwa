// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { InMemoryPreferencesStore } from '@infrastructure/in-memory/in-memory-preferences.store';
import { QuickSettings } from '@ui/features/map/quick-settings';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-theme');
});

const renderQuick = () => {
  const preferences = new InMemoryPreferencesStore();
  renderInApp(<QuickSettings />, { ...createTestContainer([]).container, preferences });
  return { preferences };
};

describe('QuickSettings', () => {
  it('ouvre les réglages qu’on change en voiture, sans tout reprendre', async () => {
    const { preferences } = renderQuick();

    const button = await screen.findByRole('button', { name: 'Réglages rapides' });
    expect(button.querySelector('[data-icon="gear"]')).not.toBeNull();
    fireEvent.click(button);
    const sheet = await screen.findByRole('dialog', { name: 'Réglages rapides' });

    fireEvent.click(within(sheet).getByRole('radio', { name: 'Lune' }));
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Grande' }));
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Waze' }));

    expect(document.documentElement.dataset.theme).toBe('lune');
    expect(preferences.read()).toMatchObject({ theme: 'lune', textSize: 'grande', navApp: 'waze' });
    expect(within(sheet).getByRole('link', { name: 'Tous les réglages' })).toHaveAttribute(
      'href',
      '/reglages',
    );
  });
});
