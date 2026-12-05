// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(join(__dirname, '../../../index.html'), 'utf8');
const page = new DOMParser().parseFromString(source, 'text/html');
const splash = page.getElementById('splash');
const style = page.getElementById('splash-style')?.textContent ?? '';

describe('écran de démarrage (index.html)', () => {
  it('s’affiche à côté de #root, pour que l’app se monte dessous sans le remplacer', () => {
    expect(splash).not.toBeNull();
    expect(splash?.parentElement).toBe(page.getElementById('root')?.parentElement);
    expect(page.getElementById('root')?.contains(splash ?? null)).toBe(false);
    expect(splash?.getAttribute('aria-label')).toBe('Chargement de PlaceGratos');
  });

  it('montre le logo, le nom et la signature, jamais le serveur', () => {
    const text = splash?.textContent ?? '';

    expect(text).toContain('PlaceGratos');
    expect(text).toContain('Se garer gratis, sans tourner en rond.');
    expect(text).toContain('GRATUIT');
    expect(splash?.querySelector('svg')).not.toBeNull();
    expect(text.toLowerCase()).not.toContain('serveur');
  });

  it('a son style en ligne, en Soleil et en Lune, et immobile si moins d’animations', () => {
    expect(style).toMatch(/html\s*\{[^}]*background:\s*#1756c8/i);
    expect(style).toMatch(/html\[data-theme='lune'\]\s*\{[^}]*background:\s*#101c36/i);
    expect(style).toContain('prefers-reduced-motion');
  });

  it('peut se figer (app installée) tout en gardant le défilement de la route', () => {
    expect(style).toMatch(/\.splash-static \.pg-sign[^{]*\{[^}]*animation:\s*none/);
    expect(style).toMatch(/\.splash-static \.pg-road\s*\{[^}]*animation:\s*pg-roll/);
  });

  it('reste immobile pour qui demande moins d’animations, même en app installée', () => {
    const reduced = style.slice(style.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.splash-static \.pg-road[^{]*\{[^}]*animation:\s*none/);
  });
});
