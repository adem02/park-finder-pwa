// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hideSplash } from '@ui/app/splash';

beforeEach(() => {
  vi.useFakeTimers();
  document.head.innerHTML = '<style id="splash-style">html { background: #1756c8; }</style>';
  document.body.innerHTML = '<div id="root"></div><div id="splash"></div>';
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('hideSplash', () => {
  it('efface l’écran de démarrage en fondu, puis le retire', () => {
    hideSplash();

    expect(document.getElementById('splash')?.classList.contains('splash--leaving')).toBe(true);
    vi.advanceTimersByTime(200);
    expect(document.getElementById('splash')).toBeNull();
  });

  it('retire aussi son style, sinon le fond bleu resterait sous les pages qui défilent', () => {
    hideSplash();
    vi.advanceTimersByTime(200);

    expect(document.getElementById('splash-style')).toBeNull();
  });

  it('le retire tout de suite si le téléphone demande moins d’animations', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));

    hideSplash();

    expect(document.getElementById('splash')).toBeNull();
  });

  it('supporte d’être appelée deux fois, ou sans écran de démarrage', () => {
    expect(() => {
      hideSplash();
      hideSplash();
      vi.advanceTimersByTime(200);
      hideSplash();
    }).not.toThrow();
  });
});
