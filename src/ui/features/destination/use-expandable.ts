import { useLayoutEffect, useRef, type PointerEvent, type TransitionEvent } from 'react';

/** Un glissé plus long que ceci décide par sa direction ; plus court, la feuille va au plus proche. */
const INTENT_PX = 48;
const FLICK_PX = 16;
const FLICK_PX_PER_MS = 0.5;
/** En deçà, c'est un appui (sur le champ, la poignée…), pas un glissé : le clic est gardé. */
const TAP_SLOP_PX = 6;

interface Drag {
  pointerId: number;
  startY: number;
  startTime: number;
  startHeight: number;
  maxHeight: number;
  captured: boolean;
}

/**
 * Feuille qui s'agrandit : la zone du bas (`region`) suit le doigt pendant le glissé, puis se pose
 * repliée ou agrandie avec un ressort. La hauteur agrandie est celle du contenu, plafonnée par le
 * max-height CSS de la zone ; une fois posée, elle passe en `auto` pour suivre le contenu qui change.
 */
export function useExpandable(expanded: boolean, setExpanded: (expanded: boolean) => void) {
  const regionRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const fullHeight = () => {
    const region = regionRef.current;
    const content = contentRef.current;
    if (!region || !content) return 0;
    const cap = Number.parseFloat(getComputedStyle(region).maxHeight);
    return Number.isFinite(cap) ? Math.min(content.scrollHeight, cap) : content.scrollHeight;
  };

  /** Part de la hauteur affichée (glissé en cours, ou `auto`) et va en souplesse vers la cible. */
  const settle = (open: boolean) => {
    const region = regionRef.current;
    if (!region) return;
    const start = region.offsetHeight;
    const target = open ? fullHeight() : 0;
    region.style.transition = 'none';
    if (open && Math.abs(target - start) < 1) {
      // Déjà à la bonne hauteur : aucune transition, donc pas de transitionend pour passer en auto.
      region.style.height = 'auto';
      return;
    }
    region.style.height = `${start}px`;
    void region.offsetHeight; // Applique la hauteur de départ avant de lancer la transition.
    region.style.transition = '';
    region.style.height = `${target}px`;
  };

  useLayoutEffect(() => {
    settle(expanded);
    // `settle` ne lit que des refs : seul l'état décide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);

  // Fin (ou annulation, pendant le fondu du thème par exemple) de la transition : agrandie, la zone
  // passe en auto pour suivre son contenu.
  const onTransitionEnd = (event: TransitionEvent) => {
    if (event.target !== regionRef.current || event.propertyName !== 'height') return;
    if (expanded && regionRef.current) regionRef.current.style.height = 'auto';
  };

  const release = (event: PointerEvent) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!current.captured) return; // Un appui : le clic fait son travail.
    const moved = event.clientY - current.startY;
    const speed = moved / Math.max(1, event.timeStamp - current.startTime);
    const height = regionRef.current?.offsetHeight ?? 0;
    let open: boolean;
    if (Math.abs(moved) > INTENT_PX) open = moved < 0;
    else if (Math.abs(moved) > FLICK_PX && Math.abs(speed) > FLICK_PX_PER_MS) open = moved < 0;
    else open = height > current.maxHeight / 2;
    if (open === expanded) settle(open);
    else setExpanded(open);
  };

  const handlers = {
    onPointerDown: (event: PointerEvent) => {
      // Un second doigt pendant un glissé ne le remplace pas.
      if (event.button > 0 || drag.current?.captured) return;
      drag.current = {
        pointerId: event.pointerId,
        startY: event.clientY,
        startTime: event.timeStamp,
        startHeight: regionRef.current?.offsetHeight ?? 0,
        maxHeight: fullHeight(),
        captured: false,
      };
    },
    onPointerMove: (event: PointerEvent) => {
      const current = drag.current;
      const region = regionRef.current;
      if (!current || !region || current.pointerId !== event.pointerId) return;
      if (event.pointerType === 'mouse' && event.buttons === 0) {
        // Bouton relâché hors de la feuille : le glissé est fini, sans pointerup reçu.
        drag.current = null;
        if (current.captured) settle(expanded);
        return;
      }
      const moved = event.clientY - current.startY;
      if (!current.captured) {
        if (Math.abs(moved) <= TAP_SLOP_PX) return;
        // Capturé une fois le glissé commencé : le clic ne part plus vers le champ ou la poignée.
        current.captured = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }
      const height = Math.min(current.maxHeight, Math.max(0, current.startHeight - moved));
      region.style.transition = 'none';
      region.style.height = `${height}px`;
    },
    onPointerUp: release,
    onPointerCancel: (event: PointerEvent) => {
      if (drag.current?.pointerId !== event.pointerId) return;
      drag.current = null;
      settle(expanded);
    },
  };

  return { regionRef, contentRef, handlers, onTransitionEnd, onTransitionCancel: onTransitionEnd };
}
