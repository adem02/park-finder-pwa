import { useRef, type PointerEvent } from 'react';

/** Au-delà de cette distance (ou d'un geste vif), le glissé vers le bas ferme le panneau. */
const DISMISS_PX = 96;
const FLICK_PX = 24;
const FLICK_PX_PER_MS = 0.6;
/** En deçà, c'est un appui (sur le bouton Fermer par exemple), pas un glissé. */
const TAP_SLOP_PX = 4;

interface Drag {
  pointerId: number;
  startY: number;
  startTime: number;
  captured: boolean;
}

/**
 * Glisser vers le bas pour fermer : le panneau suit le doigt, puis se ferme ou revient en place.
 * `ref` va sur l'élément qui bouge ; `handlers` sur les éléments d'accroche (poignée, en-tête).
 */
export function useDragDismiss<T extends HTMLElement>(onDismiss: () => void) {
  const target = useRef<T>(null);
  const drag = useRef<Drag | null>(null);

  const move = (offset: number, following: boolean) => {
    const element = target.current;
    if (!element) return;
    // Pendant le glissé, aucune transition : le panneau colle au doigt ; au lâcher, il revient en souplesse.
    element.style.transition = following ? 'none' : '';
    element.style.transform = offset > 0 ? `translateY(${offset}px)` : '';
  };

  const release = (event: PointerEvent) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    const offset = Math.max(0, event.clientY - current.startY);
    const speed = offset / Math.max(1, event.timeStamp - current.startTime);
    move(0, false);
    if (offset > DISMISS_PX || (offset > FLICK_PX && speed > FLICK_PX_PER_MS)) onDismiss();
  };

  const handlers = {
    onPointerDown: (event: PointerEvent) => {
      // Un second doigt pendant un glissé ne le remplace pas.
      if (event.button > 0 || drag.current?.captured) return;
      drag.current = {
        pointerId: event.pointerId,
        startY: event.clientY,
        startTime: event.timeStamp,
        captured: false,
      };
    },
    onPointerMove: (event: PointerEvent) => {
      const current = drag.current;
      if (!current || current.pointerId !== event.pointerId) return;
      if (event.pointerType === 'mouse' && event.buttons === 0) {
        // Bouton relâché hors du panneau : le glissé est fini, sans pointerup reçu.
        drag.current = null;
        move(0, false);
        return;
      }
      const offset = Math.max(0, event.clientY - current.startY);
      if (!current.captured && offset > TAP_SLOP_PX) {
        // Capturé seulement une fois le glissé commencé : un simple appui garde son clic.
        current.captured = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }
      if (current.captured) move(offset, true);
    },
    onPointerUp: release,
    onPointerCancel: (event: PointerEvent) => {
      if (drag.current?.pointerId !== event.pointerId) return;
      drag.current = null;
      move(0, false);
    },
  };

  return { ref: target, handlers };
}
