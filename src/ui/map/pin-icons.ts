import type { Map as MapLibreMap } from 'maplibre-gl';
import { PARKING_KINDS, type ParkingKind } from '@domain/parking/parking-kind';
import { PIN_STATES, type PinState } from '@domain/parking/pin-state';
import { Colors, PIN_COLORS } from '../theme/colors';

/**
 * Icônes de la carte (decisions.md, 2026-12-02) : un parking est un carré arrondi « P » de 28 px,
 * des places en rue un rond de 22 px avec une voiture. La forme dit le type, la couleur la
 * disponibilité. Dessinées par un canvas au chargement : aucune image à héberger ni à télécharger.
 */
const PIXEL_RATIO = 2;
const SIZES: Record<ParkingKind, number> = { parking: 28, street: 22 };
const BORDER = 2;

/** Nom de l'image MapLibre d'un pin, ex. `pin-street-recent` ou `pin-parking-full-partial`. */
export const pinIconName = (kind: ParkingKind, state: PinState, partial: boolean): string =>
  `pin-${kind}-${state}${partial ? '-partial' : ''}`;

/** Expression MapLibre qui choisit l'image d'après les propriétés `kind`, `pinState` et `partial`. */
export const PIN_ICON_EXPRESSION = [
  'concat',
  'pin-',
  ['get', 'kind'],
  '-',
  ['get', 'pinState'],
  ['case', ['get', 'partial'], '-partial', ''],
];

/** Coin « horloge » d'un lieu partiellement gratuit : un rond blanc cerclé d'orange, deux aiguilles. */
const drawClockCorner = (ctx: CanvasRenderingContext2D, size: number) => {
  const radius = size * 0.22;
  const x = size - radius;
  const y = radius;
  ctx.fillStyle = Colors.surface;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = Colors.warning;
  ctx.lineWidth = radius * 0.3;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.75, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = radius * 0.22;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y - radius * 0.45);
  ctx.lineTo(x, y);
  ctx.lineTo(x + radius * 0.35, y);
  ctx.stroke();
};

const roundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  radius: number,
) => {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + size, y, x + size, y + size, radius);
  ctx.arcTo(x + size, y + size, x, y + size, radius);
  ctx.arcTo(x, y + size, x, y, radius);
  ctx.arcTo(x, y, x + size, y, radius);
  ctx.closePath();
};

/** Une voiture vue de profil, blanche, centrée dans un carré de côté `size`. */
const drawCar = (ctx: CanvasRenderingContext2D, center: number, size: number) => {
  const width = size * 0.62;
  const left = center - width / 2;
  const bodyTop = center - size * 0.06;
  const bodyHeight = size * 0.2;
  ctx.fillStyle = Colors.surface;
  // Habitacle puis carrosserie.
  ctx.beginPath();
  ctx.moveTo(left + width * 0.22, bodyTop);
  ctx.lineTo(left + width * 0.34, bodyTop - size * 0.15);
  ctx.lineTo(left + width * 0.68, bodyTop - size * 0.15);
  ctx.lineTo(left + width * 0.8, bodyTop);
  ctx.closePath();
  ctx.fill();
  roundedRect(ctx, left, bodyTop, width, size * 0.06);
  ctx.fillRect(left, bodyTop, width, bodyHeight);
  // Roues, dans la couleur du fond pour les détacher.
  const wheelY = bodyTop + bodyHeight;
  for (const x of [left + width * 0.25, left + width * 0.75]) {
    ctx.beginPath();
    ctx.arc(x, wheelY, size * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
};

/** Dessine un pin ; null si le canvas n'est pas disponible (tests sans rendu). */
export function drawPinIcon(
  kind: ParkingKind,
  state: PinState,
  partial: boolean,
): ImageData | null {
  const size = SIZES[kind] * PIXEL_RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const border = BORDER * PIXEL_RATIO;
  const inner = size - border * 2;
  // Bord blanc (lisible sur tous les fonds), puis la couleur de disponibilité.
  ctx.fillStyle = Colors.surface;
  if (kind === 'parking') roundedRect(ctx, 0, 0, size, size * 0.24);
  else {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.fillStyle = PIN_COLORS[state];
  if (kind === 'parking') roundedRect(ctx, border, border, inner, inner * 0.2);
  else {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, inner / 2, 0, Math.PI * 2);
  }
  ctx.fill();

  if (kind === 'parking') {
    ctx.fillStyle = Colors.surface;
    ctx.font = `700 ${Math.round(inner * 0.72)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', size / 2, size / 2 + PIXEL_RATIO);
  } else {
    drawCar(ctx, size / 2, inner);
  }
  if (partial) drawClockCorner(ctx, size);
  return ctx.getImageData(0, 0, size, size);
}

/** Ajoute à la carte les 16 images (2 types × 4 états × gratuité), une seule fois. */
export function registerPinIcons(map: MapLibreMap): void {
  for (const kind of PARKING_KINDS) {
    for (const state of PIN_STATES) {
      for (const partial of [false, true]) {
        const name = pinIconName(kind, state, partial);
        if (map.hasImage(name)) continue;
        const image = drawPinIcon(kind, state, partial);
        if (image) map.addImage(name, image, { pixelRatio: PIXEL_RATIO });
      }
    }
  }
}
