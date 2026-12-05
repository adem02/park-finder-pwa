// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DisplayPreferences } from '@application/ports/preferences.port';
import { InMemoryPreferencesStore } from '@infrastructure/in-memory/in-memory-preferences.store';
import { SystemClock } from '@infrastructure/time/system-clock';
import { ContainerProvider } from '@ui/app/container-context';
import { ThemeProvider, useHoldThemeSwitch, useTheme } from '@ui/theme/theme-provider';
import { fakeMatchMedia } from '../../support/fake-match-media';
import { createTestContainer } from '../../support/render-in-app';

function Probe({ next }: { next?: DisplayPreferences }) {
  const { theme, setPreferences } = useTheme();
  return (
    <>
      <p>thème : {theme}</p>
      {next && (
        <button type="button" onClick={() => setPreferences(next)}>
          changer
        </button>
      )}
    </>
  );
}

function Holder() {
  useHoldThemeSwitch();
  return <p>fiche ouverte</p>;
}

function WithFiche() {
  const [open, setOpen] = useState(true);
  return (
    <>
      {open && <Holder />}
      <button type="button" onClick={() => setOpen(false)}>
        fermer la fiche
      </button>
    </>
  );
}

const html = () => document.documentElement;

function renderTheme(store: InMemoryPreferencesStore, children = <Probe />) {
  const container = {
    ...createTestContainer([]).container,
    clock: new SystemClock(),
    preferences: store,
  };
  return render(
    <ContainerProvider container={container}>
      <ThemeProvider>{children}</ThemeProvider>
    </ContainerProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content="#000000">';
  fakeMatchMedia(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  html().removeAttribute('data-theme');
  html().removeAttribute('data-text-size');
});

describe('ThemeProvider', () => {
  it('applique une préférence fixe, met à jour la barre du téléphone et le cache', () => {
    vi.setSystemTime(new Date('2026-12-05T10:00Z'));
    const store = new InMemoryPreferencesStore({ theme: 'lune' });

    renderTheme(store);

    expect(html().dataset.theme).toBe('lune');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      '#101c36',
    );
    expect(store.cached).toEqual({ theme: 'lune', until: null });
  });

  it('en automatique, passe en Lune au crépuscule', () => {
    vi.setSystemTime(new Date('2026-12-05T16:15Z'));
    renderTheme(new InMemoryPreferencesStore());
    expect(html().dataset.theme).toBe('soleil');

    act(() => {
      vi.advanceTimersByTime(15 * 60_000);
    });

    expect(html().dataset.theme).toBe('lune');
  });

  it('attend la fermeture de la fiche pour basculer', () => {
    vi.setSystemTime(new Date('2026-12-05T16:15Z'));
    renderTheme(new InMemoryPreferencesStore(), <WithFiche />);

    act(() => {
      vi.advanceTimersByTime(15 * 60_000);
    });
    expect(html().dataset.theme).toBe('soleil');

    act(() => screen.getByRole('button', { name: 'fermer la fiche' }).click());
    expect(html().dataset.theme).toBe('lune');
  });

  it('recalcule au retour à l’écran quand le minuteur a dormi', () => {
    vi.setSystemTime(new Date('2026-12-05T16:15Z'));
    renderTheme(new InMemoryPreferencesStore());

    // Téléphone en veille : l'heure avance sans que le minuteur se déclenche.
    vi.setSystemTime(new Date('2026-12-05T18:00Z'));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(html().dataset.theme).toBe('lune');
  });

  it('« Comme le téléphone » suit le mode sombre du téléphone app ouverte', () => {
    vi.setSystemTime(new Date('2026-12-05T10:00Z'));
    const media = fakeMatchMedia(false);
    renderTheme(new InMemoryPreferencesStore({ theme: 'systeme' }));
    expect(html().dataset.theme).toBe('soleil');

    act(() => media.setDark(true));

    expect(html().dataset.theme).toBe('lune');
  });

  it('enregistre un nouveau choix et applique la taille du texte', () => {
    vi.setSystemTime(new Date('2026-12-05T20:00Z'));
    const store = new InMemoryPreferencesStore();
    renderTheme(
      store,
      <Probe
        next={{ theme: 'soleil', textSize: 'grande', pinStyle: 'halo', freeSchema: 'cadran' }}
      />,
    );
    expect(html().dataset.theme).toBe('lune');

    act(() => screen.getByRole('button', { name: 'changer' }).click());

    expect(html().dataset.theme).toBe('soleil');
    expect(html().dataset.textSize).toBe('grande');
    expect(store.read()).toEqual({
      theme: 'soleil',
      textSize: 'grande',
      pinStyle: 'halo',
      freeSchema: 'cadran',
    });
  });
});
