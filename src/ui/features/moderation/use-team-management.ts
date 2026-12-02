import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CapabilityGrant } from '@domain/moderation/moderation';
import {
  PERSON_SEARCH_MIN_LENGTH,
  type AppointableRole,
  type CapabilityRow,
} from '@domain/moderation/team-members';
import { useUseCases } from '../../app/container-context';
import { useToast } from '../../components/toast';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { moderationKeys, profileKeys } from '../../query/query-keys';
import { unwrap } from '../../query/unwrap';

/** Attente après la dernière frappe avant de chercher. */
export const PERSON_SEARCH_DEBOUNCE_MS = 300;

/** L'équipe que je peux voir (l'API filtre selon mon rang). */
export function useTeam(enabled = true) {
  const { listTeam } = useUseCases();
  return useQuery({
    queryKey: moderationKeys.team(),
    queryFn: ({ signal }) => unwrap(listTeam.execute(signal)),
    enabled,
  });
}

/** Chercher une personne par le début de son pseudo, après une pause de frappe. */
export function usePeopleSearch(query: string) {
  const { searchPeople } = useUseCases();
  const debounced = useDebouncedValue(query.trim(), PERSON_SEARCH_DEBOUNCE_MS);
  const enabled = debounced.length >= PERSON_SEARCH_MIN_LENGTH;
  return {
    ...useQuery({
      queryKey: moderationKeys.people(debounced),
      queryFn: ({ signal }) => unwrap(searchPeople.execute(debounced, signal)),
      enabled,
      placeholderData: keepPreviousData,
    }),
    searched: enabled,
  };
}

/**
 * Après un changement de pouvoir : l'équipe, la recherche (rôles proposés), le journal, et mon
 * profil (si je me suis touché moi-même, ce que l'API refuse, rien ne change ; sinon, sans effet).
 */
function useRefreshTeam() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
      queryClient.invalidateQueries({ queryKey: profileKeys.me() }),
    ]);
}

const APPOINTED: Record<AppointableRole, string> = {
  moderator: 'Modérateur nommé.',
  admin: 'Admin nommé.',
};

const REMOVED: Record<AppointableRole, string> = {
  moderator: 'Modérateur retiré.',
  admin: 'Admin retiré.',
};

export function useAppointTeamMember() {
  const { appointTeamMember } = useUseCases();
  const refresh = useRefreshTeam();
  const showToast = useToast();
  return useMutation({
    mutationFn: (input: { userId: string; role: AppointableRole; reason: string }) =>
      unwrap(appointTeamMember.execute(input)),
    onSuccess: (_result, { role }) => showToast(APPOINTED[role], 'success'),
    onSettled: refresh,
  });
}

export function useRemoveTeamMember() {
  const { removeTeamMember } = useUseCases();
  const refresh = useRefreshTeam();
  const showToast = useToast();
  return useMutation({
    mutationFn: (input: { userId: string; role: AppointableRole; reason: string }) =>
      unwrap(removeTeamMember.execute(input)),
    onSuccess: (_result, { role }) => showToast(REMOVED[role], 'success'),
    onSettled: refresh,
  });
}

export function useUpdateCapabilities() {
  const { updateCapabilities } = useUseCases();
  const refresh = useRefreshTeam();
  const showToast = useToast();
  return useMutation({
    mutationFn: (input: {
      userId: string;
      current: readonly CapabilityGrant[];
      rows: readonly CapabilityRow[];
      reason: string;
    }) => unwrap(updateCapabilities.execute(input)),
    onSuccess: (applied) =>
      showToast(applied === 0 ? 'Rien à changer.' : 'Capacités enregistrées.', 'success'),
    // Même après un refus en cours de route : les premiers changements ont pu passer.
    onSettled: refresh,
  });
}
