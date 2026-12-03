import { ModerationPanel, TeamAccess, type OwnSanction } from '@domain/moderation/moderation';
import { useNow } from '../../hooks/use-now';
import { useMyProfile } from '../profile/use-profile';

/**
 * Ce que la modération change pour la personne connectée : son rôle (affichage seulement, l'API
 * revérifie), son encart « Modération » et une éventuelle parole coupée en cours. Lu dans le
 * profil (GET /users/me), mis en cache par React Query.
 */
export function useMyModeration(): {
  access: TeamAccess;
  panel: ModerationPanel;
  activeMute: OwnSanction | null;
  /** Profil chargé : avant, `access` vaut « utilisateur » par défaut. */
  ready: boolean;
} {
  const profile = useMyProfile();
  const now = useNow();
  const panel = profile.data?.moderation ?? ModerationPanel.empty();
  return {
    access: profile.data?.access ?? TeamAccess.plainUser(),
    panel,
    activeMute: panel.activeMute(now),
    ready: profile.data !== undefined,
  };
}
