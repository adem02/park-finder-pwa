import type { ExpressionSpecification, StyleImageMetadata } from 'maplibre-gl';
import { PARKING_KINDS, type ParkingKind } from '@domain/parking/parking-kind';
import { PIN_STATES, type PinState } from '@domain/parking/pin-state';
import { PALETTES } from '../theme/colors';
import type { Theme } from '../theme/theme';

/**
 * Images de la carte, dessinées au canvas au chargement (aucune image à télécharger), dans la palette
 * du thème (docs/specs/2026-12-05-carte-pins-design.md) :
 * - pins « Halo » : la forme dit le type (carré « P », rond voiture), la couleur la disponibilité ;
 *   complet = barre diagonale, info ancienne = sans halo, pas d'info = petit et en pointillés,
 *   gratuit sous conditions = coin horloge ;
 * - bulles (style « Bulles ») et fond d'étiquette, étirables autour de leur texte.
 * Le thème fait partie du nom des images : un changement de fond (`setStyle`) garde les images déjà
 * ajoutées, les couches du nouveau thème pointent donc vers des images neuves.
 */
const PIXEL_RATIO = 2;
const SIZES: Record<ParkingKind, number> = { parking: 36, street: 30 };
const UNKNOWN_SIZE = 24;
const BORDER = 3;
/** Marge autour du pin pour son ombre et son halo. */
const PAD = 16;

export interface ImageSink {
  hasImage(name: string): boolean;
  addImage(name: string, image: ImageData, options?: Partial<StyleImageMetadata>): void;
}

/** Nom de l'image d'un pin, ex. `pin-lune-street-recent` ou `pin-soleil-parking-full-partial`. */
export const pinIconName = (
  kind: ParkingKind,
  state: PinState,
  partial: boolean,
  theme: Theme,
): string => `pin-${theme}-${kind}-${state}${partial ? '-partial' : ''}`;

const partialSuffix: ExpressionSpecification = ['case', ['get', 'partial'], '-partial', ''];

export const pinIconExpression = (theme: Theme): ExpressionSpecification => [
  'concat',
  `pin-${theme}-`,
  ['get', 'kind'],
  '-',
  ['get', 'pinState'],
  partialSuffix,
];
export const bubbleIconExpression = (theme: Theme): ExpressionSpecification => [
  'concat',
  `bubble-${theme}-`,
  ['get', 'pinState'],
  partialSuffix,
];
export const pinRing = (theme: Theme) => `pin-ring-${theme}`;
export const labelIcon = (theme: Theme) => `pin-label-${theme}`;

interface Ink {
  readonly fill: Record<PinState, string>;
  readonly edge: string;
  /** Trait fin autour du bord : en Soleil, le bord blanc ne se détache pas du fond gris clair. */
  readonly outline: string | null;
  readonly glyph: (state: PinState) => string;
  readonly surface: string;
  readonly shadow: string;
  readonly ring: string;
}

function inkOf(theme: Theme): Ink {
  const p = PALETTES[theme];
  const lune = theme === 'lune';
  return {
    fill: { recent: p.free, stale: p.warning, full: p.danger, unknown: p.unknown },
    edge: lune ? p.background : p.surface,
    outline: lune ? null : 'rgba(14,27,46,0.35)',
    glyph: (state) => (lune ? '#0b1630' : state === 'stale' ? p['text-primary'] : '#ffffff'),
    surface: p.surface,
    shadow: lune ? 'rgba(0,0,0,0.5)' : 'rgba(14,27,46,0.3)',
    ring: lune ? '#ffffff' : p.primary,
  };
}

const withAlpha = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
};

function canvas(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  const element = document.createElement('canvas');
  element.width = width * PIXEL_RATIO;
  element.height = height * PIXEL_RATIO;
  const ctx = element.getContext('2d');
  ctx?.scale(PIXEL_RATIO, PIXEL_RATIO);
  return ctx;
}

const image = (ctx: CanvasRenderingContext2D) =>
  ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);

/** Ombre portée : `shadowBlur` et les décalages ne suivent pas `scale`, d'où le rapport de pixels. */
function setShadow(ctx: CanvasRenderingContext2D, color: string, blur: number, offsetY = 0) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * PIXEL_RATIO;
  ctx.shadowOffsetY = offsetY * PIXEL_RATIO;
}

function clearShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

/** Rectangle arrondi tracé à la main (`roundRect` n'existe qu'à partir de Safari 16). */
function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function shape(ctx: CanvasRenderingContext2D, square: boolean, x: number, y: number, size: number) {
  ctx.beginPath();
  if (square) roundedRect(ctx, x, y, size, size, size * 0.3);
  else ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
}

/** Une voiture vue de profil, centrée dans un carré de côté `size` posé en (x, y). */
function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const width = size * 0.62;
  const left = x + (size - width) / 2;
  const bodyTop = y + size / 2 - size * 0.06;
  const bodyHeight = size * 0.2;
  ctx.beginPath();
  ctx.moveTo(left + width * 0.22, bodyTop);
  ctx.lineTo(left + width * 0.34, bodyTop - size * 0.15);
  ctx.lineTo(left + width * 0.68, bodyTop - size * 0.15);
  ctx.lineTo(left + width * 0.8, bodyTop);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  roundedRect(ctx, left, bodyTop, width, bodyHeight, size * 0.06);
  ctx.fill();
  for (const wheel of [left + width * 0.25, left + width * 0.75]) {
    ctx.beginPath();
    ctx.arc(wheel, bodyTop + bodyHeight, size * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Coin « horloge » d'un lieu gratuit sous conditions : un rond cerclé d'ambre, deux aiguilles. */
function drawClock(ctx: CanvasRenderingContext2D, cx: number, cy: number, theme: Theme) {
  const p = PALETTES[theme];
  ctx.beginPath();
  ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = theme === 'lune' ? p.background : '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = p.warning;
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = theme === 'lune' ? p.warning : p['text-primary'];
  ctx.beginPath();
  ctx.moveTo(cx, cy - 4);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx + 3, cy);
  ctx.stroke();
}

/** Dessine un pin « Halo » ; null sans canvas (tests sans rendu). */
export function drawPinIcon(
  kind: ParkingKind,
  state: PinState,
  partial: boolean,
  theme: Theme,
): ImageData | null {
  const ink = inkOf(theme);
  const unknown = state === 'unknown';
  const size = unknown ? UNKNOWN_SIZE : SIZES[kind];
  const square = kind === 'parking';
  const total = size + PAD * 2;
  const ctx = canvas(total, total);
  if (!ctx) return null;
  const color = ink.fill[state];
  const at = PAD;

  // Halo : seulement pour ce qui compte (libre récent, complet).
  if (state === 'recent' || state === 'full') {
    if (theme === 'lune') {
      setShadow(ctx, withAlpha(color, 0.6), 10);
      shape(ctx, square, at, at, size);
      ctx.fillStyle = color;
      ctx.fill();
      clearShadow(ctx);
    } else {
      shape(ctx, square, at - 6, at - 6, size + 12);
      ctx.fillStyle = withAlpha(color, 0.22);
      ctx.fill();
    }
  }

  // Bord (blanc le jour, bleu nuit la nuit) avec ombre portée : le pin flotte au-dessus de la carte.
  setShadow(ctx, ink.shadow, 6, 3);
  shape(ctx, square, at, at, size);
  ctx.fillStyle = unknown ? color : ink.edge;
  ctx.fill();
  clearShadow(ctx);
  if (ink.outline) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink.outline;
    shape(ctx, square, at - 0.5, at - 0.5, size + 1);
    ctx.stroke();
  }

  if (unknown) {
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = ink.edge;
    shape(ctx, square, at + 1.5, at + 1.5, size - 3);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    shape(ctx, square, at + BORDER, at + BORDER, size - BORDER * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  ctx.fillStyle = ink.glyph(state);
  if (square) {
    ctx.font = `800 ${Math.round(size * 0.56)}px Barlow, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', at + size / 2, at + size / 2 + 1);
  } else {
    drawCar(ctx, at, at, size);
  }

  if (state === 'full') {
    ctx.save();
    shape(ctx, square, at + BORDER, at + BORDER, size - BORDER * 2);
    ctx.clip();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink.glyph(state);
    ctx.beginPath();
    ctx.moveTo(at, at);
    ctx.lineTo(at + size, at + size);
    ctx.stroke();
    ctx.restore();
  }

  if (partial) drawClock(ctx, at + size - 2, at + 2, theme);
  return image(ctx);
}

/** Anneau autour du pin sélectionné (bleu le jour, blanc la nuit). */
function drawRing(theme: Theme): ImageData | null {
  const diameter = SIZES.parking * 1.3 + 14;
  const total = diameter + 6;
  const ctx = canvas(total, total);
  if (!ctx) return null;
  ctx.beginPath();
  ctx.arc(total / 2, total / 2, diameter / 2, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = inkOf(theme).ring;
  ctx.stroke();
  return image(ctx);
}

/**
 * Bulle étirable (style « Bulles ») : corps arrondi bordé de la couleur de l'état, pointe en bas, et
 * coin horloge à gauche pour un lieu gratuit sous conditions. Les zones étirables évitent les coins,
 * l'horloge et la pointe ; `content` borne le texte.
 */
function drawBubble(state: PinState, partial: boolean, theme: Theme) {
  const ink = inkOf(theme);
  const width = partial ? 60 : 52;
  const body = 34;
  const height = body + 14;
  const ctx = canvas(width, height);
  if (!ctx) return null;
  const x = 4;
  const y = 2;
  const w = width - 8;
  const tip = width / 2;
  setShadow(ctx, ink.shadow, 4, 2);
  ctx.beginPath();
  roundedRect(ctx, x, y, w, body, 16);
  ctx.moveTo(tip - 6, y + body - 1);
  ctx.lineTo(tip, y + body + 8);
  ctx.lineTo(tip + 6, y + body - 1);
  ctx.closePath();
  ctx.fillStyle = ink.surface;
  ctx.fill();
  clearShadow(ctx);
  if (state === 'unknown') ctx.setLineDash([3, 3]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = ink.fill[state];
  ctx.beginPath();
  roundedRect(ctx, x + 1, y + 1, w - 2, body - 2, 15);
  ctx.stroke();
  ctx.setLineDash([]);
  if (partial) drawClock(ctx, 14, y + body / 2, theme);
  const r = PIXEL_RATIO;
  const left = partial ? 22 : 18;
  return {
    data: image(ctx),
    options: {
      pixelRatio: r,
      stretchX: [
        [left * r, (left + 1) * r],
        [(width - 19) * r, (width - 18) * r],
      ] as [number, number][],
      stretchY: [[16 * r, 18 * r]] as [number, number][],
      content: [(partial ? 22 : 12) * r, 6 * r, (width - 12) * r, (body - 2) * r] as [
        number,
        number,
        number,
        number,
      ],
    },
  };
}

/** Fond d'étiquette du pin sélectionné : une pilule flottante, étirable autour du nom. */
function drawLabel(theme: Theme) {
  const ink = inkOf(theme);
  const width = 44;
  const height = 36;
  const ctx = canvas(width, height);
  if (!ctx) return null;
  setShadow(ctx, ink.shadow, 5, 2);
  ctx.beginPath();
  roundedRect(ctx, 4, 3, width - 8, height - 10, 13);
  ctx.fillStyle = ink.surface;
  ctx.fill();
  const r = PIXEL_RATIO;
  return {
    data: image(ctx),
    options: {
      pixelRatio: r,
      stretchX: [[17 * r, 27 * r]] as [number, number][],
      stretchY: [[14 * r, 16 * r]] as [number, number][],
      content: [12 * r, 6 * r, 32 * r, 26 * r] as [number, number, number, number],
    },
  };
}

/** Épingle de destination : une goutte (encre le jour, blanche la nuit) et son point, sans étiquette. */
function drawDestination(theme: Theme): ImageData | null {
  const width = 34;
  const height = 44;
  const ctx = canvas(width, height);
  if (!ctx) return null;
  const p = PALETTES[theme];
  const fill = p['text-primary'];
  const dot = theme === 'lune' ? p.background : '#ffffff';
  setShadow(ctx, theme === 'lune' ? 'rgba(0,0,0,0.5)' : 'rgba(14,27,46,0.35)', 4, 2);
  ctx.beginPath();
  ctx.moveTo(width / 2, height - 3);
  ctx.bezierCurveTo(width / 2 - 4, height - 14, 3, 22, 3, 15);
  ctx.arc(width / 2, 15, width / 2 - 3, Math.PI, 0);
  ctx.bezierCurveTo(width - 3, 22, width / 2 + 4, height - 14, width / 2, height - 3);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  clearShadow(ctx);
  ctx.beginPath();
  ctx.arc(width / 2, 15, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = dot;
  ctx.fill();
  return image(ctx);
}

/** Ajoute à la carte les images du thème (pins, anneau, bulles, étiquette) qui lui manquent. */
export function registerPinIcons(map: ImageSink, theme: Theme): void {
  const add = (
    name: string,
    draw: () => { data: ImageData; options?: Partial<StyleImageMetadata> } | null,
  ) => {
    if (map.hasImage(name)) return;
    const drawn = draw();
    if (drawn) map.addImage(name, drawn.data, drawn.options ?? { pixelRatio: PIXEL_RATIO });
  };
  const plain = (data: ImageData | null) => (data ? { data } : null);
  for (const kind of PARKING_KINDS) {
    for (const state of PIN_STATES) {
      for (const partial of [false, true]) {
        add(pinIconName(kind, state, partial, theme), () =>
          plain(drawPinIcon(kind, state, partial, theme)),
        );
      }
    }
  }
  add(pinRing(theme), () => plain(drawRing(theme)));
  for (const state of PIN_STATES) {
    for (const partial of [false, true]) {
      add(`bubble-${theme}-${state}${partial ? '-partial' : ''}`, () =>
        drawBubble(state, partial, theme),
      );
    }
  }
  add(labelIcon(theme), () => drawLabel(theme));
  add(`destination-${theme}`, () => plain(drawDestination(theme)));
}
