// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryPreferencesStore } from '@infrastructure/in-memory/in-memory-preferences.store';
import { SystemClock } from '@infrastructure/time/system-clock';
import { ContainerProvider } from '@ui/app/container-context';
import { AutoSwitchBanner } from '@ui/features/map/auto-switch-banner';
import { ThemeProvider, useTheme } from '@ui/theme/theme-provider';
import { fakeMatchMedia } from '../../support/fake-match-media';
import { createTestContainer } from '../../support/render-in-app';

const html = () => document.documentElement;

function BiggerText() {
  const { preferences, setPreferences } = useTheme();
  return (
    <button type="button" onClick={() => setPreferences({ ...preferences, textSize: 'grande' })}>
      Texte plus grand
    </button>
  );
}

const renderBanner = () => {
  const container = {
    ...createTestContainer([]).container,
    clock: new SystemClock(),
    preferences: new InMemoryPreferencesStore(),
  };
  render(
    <ContainerProvider container={container}>
      <ThemeProvider>
        <AutoSwitchBanner />
        <BiggerText />
      </ThemeProvider>
    </ContainerProvider>,
  );
};

const advance = (minutes: number) =>
  act(() => {
    vi.advanceTimersByTime(minutes * 60_000);
  });

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  fakeMatchMedia(false);
  vi.setSystemTime(new Date('2026-12-05T16:15Z')); // Reims, crépuscule vers 16 h 23 UTC
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  html().removeAttribute('data-theme');
});

describe('AutoSwitchBanner', () => {
  it('annonce la bascule automatique et permet de garder Soleil jusqu’à la prochaine bascule', () => {
    renderBanner();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    advance(15);
    expect(html().dataset.theme).toBe('lune');
    expect(screen.getByRole('status')).toHaveTextContent('Mode Lune · le soleil s’est couché');

    act(() => screen.getByRole('button', { name: 'Garder Soleil' }).click());
    expect(html().dataset.theme).toBe('soleil');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    advance(60);
    expect(html().dataset.theme).toBe('soleil');
  });

  it('disparaît seul après 10 secondes', () => {
    renderBanner();
    advance(15);
    expect(screen.getByRole('status')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(html().dataset.theme).toBe('lune');
  });

  it('garde Soleil même quand on change un autre réglage', () => {
    renderBanner();
    advance(15);
    act(() => screen.getByRole('button', { name: 'Garder Soleil' }).click());

    act(() => screen.getByRole('button', { name: 'Texte plus grand' }).click());

    expect(html().dataset.theme).toBe('soleil');
    expect(html().dataset.textSize).toBe('grande');
  });
});
