import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { GeolocationError } from '@application/ports/geolocation.port';
import type { CoordinatesSnapshot } from '@domain/geo/coordinates';
import { LIVE_POSITION_MIN_INTERVAL_MS } from '@domain/geo/live-position';
import { useUseCases } from '../../app/container-context';
import { useDocumentVisible } from '../../hooks/use-document-visible';
import { locationKeys } from '../../query/query-keys';

const STORAGE_KEY = 'placegratos:last-position';

export interface LivePosition {
  /** La position en direct, ou à défaut la dernière connue (null au tout premier lancement). */
  readonly position: CoordinatesSnapshot | null;
  /** Vrai quand `position` vient du suivi en cours, faux si c'est la dernière position connue. */
  readonly live: boolean;
  /** Pourquoi la position manque (refus, appareil…), sinon null. */
  readonly reason: GeolocationError['reason'] | null;
}

/** La dernière position gardée sur l’appareil, ou null (aussi lue par le thème Soleil et Lune). */
export function readLastKnownPosition(): CoordinatesSnapshot | null {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    const value = raw ? (JSON.parse(raw) as Partial<CoordinatesSnapshot>) : null;
    return typeof value?.latitude === 'number' && typeof value.longitude === 'number'
      ? { latitude: value.latitude, longitude: value.longitude }
      : null;
  } catch {
    return null;
  }
}

function saveLastKnown(position: CoordinatesSnapshot): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(position));
  } catch {
    // Stockage plein ou interdit (navigation privée) : on s'en passe.
  }
}

/**
 * Le point qui suit la personne (decisions.md, 2026-12-02). Suivi seulement quand l'app est à
 * l'écran (batterie), au plus une mise à jour par seconde ; aucun appel au serveur. La dernière
 * position est gardée sur l'appareil pour afficher la carte tout de suite au prochain lancement,
 * et partagée avec les écrans qui lisent la position ponctuelle (fiche, ajout).
 */
export function useLivePosition(): LivePosition {
  const { watchUserPosition } = useUseCases();
  const queryClient = useQueryClient();
  const visible = useDocumentVisible();
  const [state, setState] = useState<LivePosition>(() => ({
    position: readLastKnownPosition(),
    live: false,
    reason: null,
  }));
  const lastApplied = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible) return;

    const apply = (position: CoordinatesSnapshot) => {
      lastApplied.current = Date.now();
      setState({ position, live: true, reason: null });
      saveLastKnown(position);
      queryClient.setQueryData(locationKeys.current, { source: 'device', position });
    };

    const stop = watchUserPosition.execute(
      (coordinates) => {
        const position = coordinates.toSnapshot();
        const wait = lastApplied.current + LIVE_POSITION_MIN_INTERVAL_MS - Date.now();
        if (pending.current) clearTimeout(pending.current);
        pending.current = null;
        // Trop tôt : on garde la plus récente et on l'applique à la fin de la seconde.
        if (wait > 0) pending.current = setTimeout(() => apply(position), wait);
        else apply(position);
      },
      (error) => setState((current) => ({ ...current, live: false, reason: error.reason })),
    );
    return () => {
      stop();
      if (pending.current) clearTimeout(pending.current);
      pending.current = null;
    };
  }, [visible, watchUserPosition, queryClient]);

  return state;
}
