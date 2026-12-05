import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTES, type Palette } from '@ui/theme/colors';

const UI_DIR = join(__dirname, '../../../src/ui');
const tokens = readFileSync(join(UI_DIR, 'theme/tokens.css'), 'utf8');

/** Les déclarations d'un bloc CSS dont le sélecteur est exactement `selector`. */
function declarations(selector: string): Map<string, string> {
  const start = tokens.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`Bloc ${selector} absent de tokens.css`);
  const body = tokens.slice(start, tokens.indexOf('}', start));
  const found = new Map<string, string>();
  for (const [, name = '', value = ''] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    found.set(name, value.trim());
  }
  return found;
}

/** Rapport de contraste WCAG entre deux couleurs hexadécimales opaques. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, bl = 0] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

const THEMES = [
  ['soleil', ':root'],
  ['lune', ":root[data-theme='lune']"],
] as const;

describe('jetons de couleur', () => {
  it.each(THEMES)('tokens.css déclare la palette %s de colors.ts', (theme, selector) => {
    const css = declarations(selector);
    for (const [key, value] of Object.entries(PALETTES[theme])) {
      expect(css.get(`--color-${key}`), `--color-${key}`).toBe(value);
    }
  });

  const AA: readonly (readonly [keyof Palette, keyof Palette])[] = [
    ['text-primary', 'background'],
    ['text-primary', 'surface'],
    ['text-secondary', 'surface'],
    ['text-secondary', 'background'],
    ['primary-text', 'surface'],
    ['free-text', 'surface'],
    ['danger-text', 'surface'],
    ['warning-text', 'surface'],
    ['on-primary', 'primary'],
    ['on-danger', 'danger'],
  ];
  /** Texte en gras de 22 px et plus, et éléments graphiques : 3:1 suffit. */
  const LARGE: readonly (readonly [keyof Palette, keyof Palette])[] = [
    ['on-free', 'free'],
    ['primary', 'surface'],
  ];

  it.each(THEMES)('respecte les contrastes en %s', (theme) => {
    const palette = PALETTES[theme];
    for (const [fg, bg] of AA) {
      expect(contrast(palette[fg], palette[bg]), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const [fg, bg] of LARGE) {
      expect(contrast(palette[fg], palette[bg]), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('aucun module CSS n’écrit de couleur en dur (elle ne suivrait pas le thème)', () => {
    // Exceptions : texte blanc sur le voile noir d'une photo, ombre portée posée sur la carte,
    // Aperçus des thèmes dans les Réglages : un aperçu Soleil reste clair même en Lune.
    const ALLOWED = new Set([
      'features/settings/settings.module.css',
      'features/parking/parking-details-page.module.css',
      'features/add-parking/add-parking.module.css:drop-shadow',
    ]);
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.module.css')) {
          const file = relative(UI_DIR, path);
          if (ALLOWED.has(file)) continue;
          readFileSync(path, 'utf8')
            .split('\n')
            .forEach((line, index) => {
              if (!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(line)) return;
              if (line.includes('drop-shadow') && ALLOWED.has(`${file}:drop-shadow`)) return;
              offenders.push(`${file}:${index + 1}`);
            });
        }
      }
    };
    walk(UI_DIR);

    expect(offenders).toEqual([]);
  });
});

describe('texte posé sur une couleur', () => {
  /** Chaque règle CSS des modules : son sélecteur et ses déclarations. */
  const rules = (css: string) =>
    [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector = '', body = '']) => ({
      selector: selector.trim(),
      body,
    }));

  it('écrit le texte coloré avec les jetons « -text », lisibles dans les deux thèmes', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.module.css')) {
          readFileSync(path, 'utf8')
            .split('\n')
            .forEach((line, index) => {
              if (/(^|[\s;])color:\s*var\(--color-(success|warning|muted|danger)\)/.test(line)) {
                offenders.push(`${relative(UI_DIR, path)}:${index + 1}`);
              }
            });
        }
      }
    };
    walk(UI_DIR);

    expect(offenders).toEqual([]);
  });

  it('n’utilise pas la couleur des cartes comme texte sur une couleur (illisible en Lune)', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.module.css')) {
          for (const { selector, body } of rules(readFileSync(path, 'utf8'))) {
            const onColor = /background:\s*var\(--color-(primary|success|free|danger|scrim)\)/.test(
              body,
            );
            if (onColor && /(^|[\s;])color:\s*var\(--color-surface\)/.test(body)) {
              offenders.push(`${relative(UI_DIR, path)} ${selector}`);
            }
          }
        }
      }
    };
    walk(UI_DIR);

    expect(offenders).toEqual([]);
  });
});

describe('échelle du texte', () => {
  const root = declarations(':root');

  it('chaque taille de texte suit --text-scale, sans rien sous 15 px', () => {
    const textTokens = [...root].filter(
      ([name]) => name.startsWith('--text-') && name !== '--text-scale',
    );
    expect(textTokens.length).toBeGreaterThanOrEqual(6);
    for (const [name, value] of textTokens) {
      const match =
        /^\d{3} calc\((\d+)px \* var\(--text-scale\)\) \/ [\d.]+ var\(--font-[\w-]+\)$/.exec(value);
      expect(match, `${name}: ${value}`).not.toBeNull();
      expect(Number(match?.[1]), name).toBeGreaterThanOrEqual(15);
    }
  });

  it.each([
    [':root', '1'],
    ["html[data-text-size='grande']", '1.15'],
    ["html[data-text-size='tres-grande']", '1.3'],
  ])('%s pose --text-scale à %s', (selector, scale) => {
    expect(declarations(selector).get('--text-scale')).toBe(scale);
  });

  it('Barlow passe en premier, Barlow Semi Condensed pour les chiffres', () => {
    expect(root.get('--font-family')).toMatch(/^'Barlow', /);
    expect(root.get('--font-figures')).toMatch(/^'Barlow Semi Condensed', /);
  });
});
