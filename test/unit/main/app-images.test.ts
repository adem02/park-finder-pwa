// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '../../..');
const html = new DOMParser().parseFromString(
  readFileSync(join(ROOT, 'index.html'), 'utf8'),
  'text/html',
);
const viteConfig = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8');

/** Largeur et hauteur d'un PNG, lues dans son en-tête IHDR. */
function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(join(ROOT, 'public', file));
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('manifeste et balises de lancement', () => {
  it('donne au téléphone les couleurs de l’écran de démarrage', () => {
    expect(viteConfig).toContain("background_color: '#101c36'");
    expect(viteConfig).toContain("theme_color: '#1756c8'");
  });

  it('ne précache pas les images de lancement iOS', () => {
    expect(viteConfig).toMatch(/globIgnores:\s*\[[^\]]*'splash\/\*\*'/);
  });

  it('déclare l’app plein écran sur iOS, avec la barre d’état par défaut (lisible en Soleil)', () => {
    const meta = (name: string) =>
      html.querySelector(`meta[name="${name}"]`)?.getAttribute('content');
    expect(meta('apple-mobile-web-app-capable')).toBe('yes');
    expect(meta('apple-mobile-web-app-status-bar-style')).toBe('default');
  });
});

describe('images', () => {
  it.each([
    ['pwa-192.png', 192],
    ['pwa-512.png', 512],
    ['pwa-maskable-512.png', 512],
    ['apple-touch-icon.png', 180],
  ])('%s fait %i px de côté', (file, size) => {
    expect(pngSize(file)).toEqual({ width: size, height: size });
  });

  const links = [...html.querySelectorAll('link[rel="apple-touch-startup-image"]')];

  it('a une image de lancement Soleil et une Lune pour chaque taille d’iPhone', () => {
    expect(links.length).toBeGreaterThanOrEqual(20);
    const light = links.filter((link) => link.getAttribute('media')?.includes('light'));
    const dark = links.filter((link) => link.getAttribute('media')?.includes('dark'));
    expect(light.length).toBe(dark.length);
  });

  it('chaque image de lancement existe, aux dimensions de son écran', () => {
    for (const link of links) {
      const media = link.getAttribute('media') ?? '';
      const [, width = '0'] = /device-width:\s*(\d+)px/.exec(media) ?? [];
      const [, height = '0'] = /device-height:\s*(\d+)px/.exec(media) ?? [];
      const [, ratio = '0'] = /device-pixel-ratio:\s*(\d+)/.exec(media) ?? [];
      const file = (link.getAttribute('href') ?? '').replace(/^\//, '');

      expect(existsSync(join(ROOT, 'public', file)), file).toBe(true);
      expect(pngSize(file), file).toEqual({
        width: Number(width) * Number(ratio),
        height: Number(height) * Number(ratio),
      });
    }
  });
});
