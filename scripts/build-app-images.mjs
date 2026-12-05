// Icônes de l'app et images de lancement iOS, rendues depuis des SVG (docs/specs/2026-12-05-demarrage-design.md).
// À relancer seulement si le logo ou l'écran de démarrage change : `npm run assets`. Les images sont commitées.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const START = '<!-- apple-splash:start (npm run assets) -->';
const END = '<!-- apple-splash:end -->';

/** Couleurs de l'écran de démarrage, identiques au style en ligne de index.html. */
const THEMES = {
  soleil: {
    background: '#1756c8',
    frame: '#ffffff',
    text: '#ffffff',
    tagline: '#dce6fa',
    edge: '#ffffff',
    sign: '#1756c8',
    plate: '#ffffff',
    free: '#12a150',
    onFree: '#ffffff',
    road: 'rgba(255,255,255,0.88)',
  },
  lune: {
    background: '#101c36',
    frame: '#2a3d66',
    text: '#f4f7ff',
    tagline: '#b8c5e0',
    edge: '#dce6ff',
    sign: '#4c8dff',
    plate: '#dce6ff',
    free: '#39ff88',
    onFree: '#0b1630',
    road: '#39ff88',
  },
};

/**
 * Tailles d'iPhone en points CSS, rapport de pixels, hauteur de la barre d'état (safe-area-inset-top)
 * et de la barre d'accueil, en portrait. Avec la barre d'état par défaut, le contenu web commence
 * sous elle : l'image de lancement (plein écran) décale donc sa mise en page d'autant.
 */
const IPHONES = [
  [375, 667, 2, 20, 0], // SE 2e/3e gén., 8
  [414, 736, 3, 20, 0], // 8 Plus
  [375, 812, 3, 47, 34], // X, XS, 11 Pro (44), 12/13 mini (50)
  [414, 896, 2, 48, 34], // XR, 11
  [414, 896, 3, 44, 34], // XS Max, 11 Pro Max
  [390, 844, 3, 47, 34], // 12, 13, 14
  [428, 926, 3, 47, 34], // 12/13 Pro Max, 14 Plus
  [393, 852, 3, 59, 34], // 14 Pro, 15, 15 Pro, 16
  [430, 932, 3, 59, 34], // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [402, 874, 3, 62, 34], // 16 Pro
  [440, 956, 3, 62, 34], // 16 Pro Max
];

const FONT = "system-ui, 'Noto Sans', 'DejaVu Sans', sans-serif";

/** Le logo : panneau « P » (148 × 148) et panonceau « GRATUIT » (148 × 38), en haut à gauche de (x, y). */
function logo(t, x, y) {
  return `
  <g transform="translate(${x} ${y})">
    <g transform="scale(1.48)">
      <rect width="100" height="100" rx="9" fill="${t.edge}"/>
      <rect x="6" y="6" width="88" height="88" rx="5" fill="${t.sign}"/>
      <path d="M30 22h24a20 20 0 0 1 0 40H42v18H30Z M42 34v16h11a8 8 0 0 0 0-16Z" fill="#ffffff" fill-rule="evenodd"/>
    </g>
    <rect y="156" width="148" height="38" rx="6" fill="${t.plate}"/>
    <rect x="4" y="160" width="140" height="30" rx="3" fill="${t.free}"/>
    <text x="74" y="182" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="800"
      letter-spacing="1.2" fill="${t.onFree}">GRATUIT</text>
  </g>`;
}

/** Image de lancement : même mise en page que #splash, en points CSS puis agrandie au rapport de pixels. */
function splashSvg(t, width, height, ratio, statusBar, homeBar) {
  const top = statusBar + 12;
  const frame = { x: 12, y: top, w: width - 24, h: height - top - 12 - homeBar };
  const brandTop = frame.y + 5 + height * 0.2;
  const center = width / 2;
  const narrow = width - 24 - 10 - 56 < 340;
  const taglines = narrow
    ? ['Se garer gratis,', 'sans tourner en rond.']
    : ['Se garer gratis, sans tourner en rond.'];
  const titleY = brandTop + 194 + 30 + 36;
  const taglineY = titleY + 8 + 24;
  const roadTop = taglineY + (taglines.length - 1) * 25 + 8 + 36;
  const roadBottom = frame.y + frame.h - 5;
  const dashes = [];
  for (let y = roadTop; y < roadBottom; y += 40) {
    dashes.push(
      `<rect x="${center - 3}" y="${y}" width="6" height="${Math.min(22, roadBottom - y)}" rx="3" fill="${t.road}"/>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * ratio}" height="${height * ratio}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${t.background}"/>
  <rect x="${frame.x + 2.5}" y="${frame.y + 2.5}" width="${frame.w - 5}" height="${frame.h - 5}" rx="37.5"
    fill="none" stroke="${t.frame}" stroke-width="5"/>
  ${logo(t, center - 74, brandTop)}
  <text x="${center}" y="${titleY}" text-anchor="middle" font-family="${FONT}" font-size="42" font-weight="800" fill="${t.text}">PlaceGratos</text>
  ${taglines
    .map(
      (line, i) =>
        `<text x="${center}" y="${taglineY + i * 25}" text-anchor="middle" font-family="${FONT}" font-size="19" font-weight="500" fill="${t.tagline}">${line}</text>`,
    )
    .join('\n  ')}
  ${dashes.join('\n  ')}
</svg>`;
}

/** Icône carrée : le logo centré sur la plaque bleue ; `safe` = part du côté occupée par le logo. */
function iconSvg(size, safe) {
  const t = THEMES.soleil;
  const scale = (size * safe) / 194;
  const offsetX = (size - 148 * scale) / 2;
  const offsetY = (size - 194 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${t.background}"/>
  <g transform="translate(${offsetX} ${offsetY}) scale(${scale})">${logo(t, 0, 0)}</g>
</svg>`;
}

const render = (svg, file) =>
  sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(join(PUBLIC, file));

await mkdir(join(PUBLIC, 'splash'), { recursive: true });
await render(iconSvg(192, 0.78), 'pwa-192.png');
await render(iconSvg(512, 0.78), 'pwa-512.png');
await render(iconSvg(512, 0.6), 'pwa-maskable-512.png'); // zone sûre Android : 80 % du côté
await render(iconSvg(180, 0.72), 'apple-touch-icon.png');

const links = [];
for (const [width, height, ratio, statusBar, homeBar] of IPHONES) {
  for (const [name, scheme] of [
    ['soleil', 'light'],
    ['lune', 'dark'],
  ]) {
    const file = `splash/apple-splash-${width * ratio}x${height * ratio}-${name}.png`;
    await render(splashSvg(THEMES[name], width, height, ratio, statusBar, homeBar), file);
    links.push(
      `<link rel="apple-touch-startup-image" href="/${file}" media="(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait) and (prefers-color-scheme: ${scheme})" />`,
    );
  }
}
// Les balises vont dans index.html, entre les deux marqueurs.
const indexPath = join(ROOT, 'index.html');
const index = await readFile(indexPath, 'utf8');
const start = index.indexOf(START);
const end = index.indexOf(END);
if (start < 0 || end < start) throw new Error(`Marqueurs ${START} / ${END} absents de index.html`);
const block = `${START}\n${links.map((link) => `    ${link}`).join('\n')}\n    ${END}`;
await writeFile(indexPath, index.slice(0, start) + block + index.slice(end + END.length));
console.log(
  `${links.length} images de lancement et 4 icônes ; balises mises à jour dans index.html`,
);
