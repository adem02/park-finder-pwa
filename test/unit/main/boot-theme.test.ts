// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeMatchMedia } from '../../support/fake-match-media';

const indexHtml = readFileSync(join(__dirname, '../../../index.html'), 'utf8');
const script = /<script id="boot-theme">([\s\S]*?)<\/script>/.exec(indexHtml)?.[1] ?? '';

const NOW = new Date('2026-12-05T18:00Z').getTime();
const html = () => document.documentElement;

/** Exécute le script de lancement comme le ferait le navigateur, avant l'app. */
// eslint-disable-next-line @typescript-eslint/no-implied-eval -- exécuter le script en ligne de index.html est l'objet du test.
const runScript = new Function(script) as () => void;
const boot = () => runScript();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  localStorage.clear();
  fakeMatchMedia(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  html().removeAttribute('data-theme');
  html().removeAttribute('data-text-size');
  html().classList.remove('splash-static');
  delete (navigator as { standalone?: boolean }).standalone;
});

const savePreferences = (theme: string, textSize = 'normale') =>
  localStorage.setItem('placegratos:preferences', JSON.stringify({ v: 1, theme, textSize }));

describe('script de lancement (index.html)', () => {
  it('existe dans index.html', () => {
    expect(script.trim()).not.toBe('');
  });

  it('applique une préférence fixe', () => {
    savePreferences('lune');
    boot();
    expect(html().dataset.theme).toBe('lune');
  });

  it('en automatique, reprend le thème en cache tant qu’il n’a pas expiré', () => {
    savePreferences('auto');
    localStorage.setItem(
      'placegratos:theme',
      JSON.stringify({ theme: 'lune', until: NOW + 3_600_000 }),
    );
    boot();
    expect(html().dataset.theme).toBe('lune');
  });

  it('en automatique, avec un cache expiré, suit le téléphone (clair)', () => {
    savePreferences('auto');
    localStorage.setItem('placegratos:theme', JSON.stringify({ theme: 'lune', until: NOW - 1 }));
    boot();
    expect(html().dataset.theme).toBe('soleil');
  });

  it('« Comme le téléphone » suit le mode sombre du téléphone', () => {
    fakeMatchMedia(true);
    savePreferences('systeme');
    boot();
    expect(html().dataset.theme).toBe('lune');
  });

  it('applique la taille du texte', () => {
    savePreferences('soleil', 'grande');
    boot();
    expect(html().dataset.textSize).toBe('grande');
  });

  it('ne plante pas avec un stockage abîmé ou refusé', () => {
    localStorage.setItem('placegratos:preferences', '{"v":1,');
    expect(boot).not.toThrow();
    expect(html().dataset.theme).toBe('soleil');

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(boot).not.toThrow();
    expect(html().dataset.theme).toBe('soleil');
  });

  it('sur un iPhone en app installée, fige l’entrée de l’écran de démarrage (l’image de lancement l’a déjà montré)', () => {
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    boot();
    expect(html().classList.contains('splash-static')).toBe(true);
  });

  it('dans le navigateur, garde l’animation d’entrée', () => {
    boot();
    expect(html().classList.contains('splash-static')).toBe(false);
  });
});
