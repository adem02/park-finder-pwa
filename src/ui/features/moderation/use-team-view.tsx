import { useState } from 'react';
import { hasTeamActions, type ModeratedItem, type ModeratedTarget } from '@domain/moderation/team';
import { TeamActionsSheet } from './team-sheets';
import { useMyModeration } from './use-my-moderation';
import { useParkingModeration } from './use-team-moderation';

/** Ce qu'un contenu montre à l'équipe : sa vue de modération, et le menu à ouvrir (si une action existe). */
export interface TeamContentView {
  readonly item: ModeratedItem;
  /** Absent : rien à faire ni à lire sur ce contenu. */
  readonly onOpen?: () => void;
}

/**
 * La vue de l'équipe superposée à une fiche (PR 10a) : pour un membre de l'équipe seulement, une
 * requête de plus (GET /moderation/parkings/:id). Pour tout autre, `viewOf` rend toujours null.
 */
export function useTeamView(parkingId: string) {
  const { access } = useMyModeration();
  const isTeam = access.isTeamMember();
  const moderation = useParkingModeration(parkingId, isTeam);
  const [target, setTarget] = useState<ModeratedTarget | null>(null);
  const data = moderation.data;

  const find = (wanted: ModeratedTarget): ModeratedItem | null => {
    if (!data) return null;
    if (wanted.kind === 'parking') return data.parking;
    return wanted.kind === 'comment' ? data.comment(wanted.id) : data.photo(wanted.id);
  };

  const viewOf = (wanted: ModeratedTarget): TeamContentView | null => {
    const item = find(wanted);
    if (!item) return null;
    return hasTeamActions(item) ? { item, onOpen: () => setTarget(wanted) } : { item };
  };

  // L'élément est relu à chaque rendu : après une décision, le menu montre l'état à jour.
  const sheet = (
    <TeamActionsSheet
      item={target ? find(target) : null}
      parkingId={parkingId}
      onClose={() => setTarget(null)}
    />
  );

  return { isTeam, viewOf, sheet };
}
