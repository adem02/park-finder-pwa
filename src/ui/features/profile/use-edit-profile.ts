import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UpdateProfileInput } from '@application/profile/update-profile.use-case';
import type { CurrentUserSnapshot } from '@domain/user/current-user';
import { useUseCases } from '../../app/container-context';
import { useToast } from '../../components/toast';
import { parkingKeys, profileKeys, sessionKeys } from '../../query/query-keys';
import { unwrap } from '../../query/unwrap';

/**
 * Changer de pseudo ou retirer sa photo. Le jeton ne porte que l'id : rien à renouveler. La
 * session est mise à jour tout de suite (en-tête du profil) ; profil, classement, fiches et
 * commentaires se rechargent pour montrer le nouveau nom.
 */
export function useEditProfile() {
  const { updateProfile } = useUseCases();
  const queryClient = useQueryClient();
  const showToast = useToast();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => unwrap(updateProfile.execute(input)),
    onSuccess: (identity) => {
      queryClient.setQueryData<CurrentUserSnapshot | null>(sessionKeys.current, (session) =>
        session ? { ...session, username: identity.username, photoUrl: identity.photoUrl } : session,
      );
      void queryClient.invalidateQueries({ queryKey: profileKeys.all });
      void queryClient.invalidateQueries({ queryKey: parkingKeys.all });
      showToast('Profil mis à jour.', 'success');
    },
  });
}
