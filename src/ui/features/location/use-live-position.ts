import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { GeolocationError } from '@application/ports/geolocation.port';
import type { CoordinatesSnapshot } from '@domain/geo/coordinates';
import { LIVE_POSITION_MIN_INTERVAL_MS } from '@domain/geo/live-position';
import { useUseCases } from '../../app/container-context';
import { useDocumentVisible } from '../../hooks/use-document-visible';
import { useTheme } from '../../theme/theme-provider';
import { readLastKnownPosition, saveLastKnownPosition } from './last-position';

export { readLastKnownPosition } from './last-position';
import { locationKeys } from '../../query/query-keys';

export interface LivePosition {
  /** La position en direct, ou à défaut la dernière connue (null au tout premier lancement). */
  readonly position: CoordinatesSnapshot | null;
  /** Vrai quand `position` vient de l'appareil maintenant (suivi, ou position demandée à l'ouverture si le suivi est coupé) ; faux si c'est la dernière connue. */
  readonly live: boolean;
  /** Pourquoi la position manque (refus, appareil…), sinon null. */
  readonly reason: GeolocationError['reason'] | null;
}

/**
 * Le point qui suit la personne (decisions.md, 2026-12-02). Suivi seulement quand l'app est à
 * l'écran (batterie), au plus une mise à jour par seconde ; aucun appel au serveur. La dernière
 * position est gardée sur l'appareil pour afficher la carte tout de suite au prochain lancement,
 * et partagée avec les écrans qui lisent la position ponctuelle (fiche, ajout).
 */
export function useLivePosition(): LivePosition {
  const { watchUserPosition, locateUser } = useUseCases();
  const queryClient = useQueryClient();
  const visible = useDocumentVisible();
  // Réglages : on peut couper le suivi en direct (dernière position et « Me localiser » à la demande).
  const { liveLocation } = useTheme().preferences;
  const [state, setState] = useState<LivePosition>(() => ({
    position: readLastKnownPosition(),
    live: false,
    reason: null,
  }));
  const lastApplied = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Suivi coupé dans les Réglages : une seule position, demandée à l'ouverture de l'écran.
  useEffect(() => {
    if (liveLocation) return;
    let cancelled = false;
    void locateUser.execute().then((location) => {
      if (cancelled) return;
      if (location.source === 'device') {
        const position = location.position.toSnapshot();
        saveLastKnownPosition(position);
        // Position de l'appareil, fraîche : la carte s'y centre et y montre le point.
        setState({ position, live: true, reason: null });
      } else {
        setState((current) => ({ ...current, reason: location.reason }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [liveLocation, locateUser]);

  useEffect(() => {
    if (!visible || !liveLocation) return;

    const apply = (position: CoordinatesSnapshot) => {
      lastApplied.current = Date.now();
      setState({ position, live: true, reason: null });
      saveLastKnownPosition(position);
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
  }, [visible, liveLocation, watchUserPosition, queryClient]);

  return state;
}
