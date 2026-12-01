import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ModerationLogFilters } from '@domain/moderation/log';
import type { ModerationReason } from '@domain/moderation/moderation';
import {
  ParkingModeration,
  type ModeratedTarget,
  type MuteDuration,
  type ParkingModerationSnapshot,
} from '@domain/moderation/team';
import { useUseCases } from '../../app/container-context';
import { useToast } from '../../components/toast';
import { moderationKeys, parkingKeys, profileKeys } from '../../query/query-keys';
import { unwrap } from '../../query/unwrap';

const toParkingModeration = (snapshot: ParkingModerationSnapshot) =>
  ParkingModeration.fromSnapshot(snapshot);

/** La fiche vue par l'équipe (seulement pour un membre de l'équipe : l'API refuserait les autres). */
export function useParkingModeration(parkingId: string, enabled: boolean) {
  const { getParkingModeration } = useUseCases();
  return useQuery({
    queryKey: moderationKeys.parking(parkingId),
    queryFn: async ({ signal }) =>
      (await unwrap(getParkingModeration.execute(parkingId, signal))).toSnapshot(),
    select: toParkingModeration,
    enabled,
  });
}

/** La file des signalements (admin et super-admin), par pages : le curseur vient de l'API. */
export function useReportQueue(enabled = true) {
  const { listReportQueue } = useUseCases();
  return useInfiniteQuery({
    queryKey: moderationKeys.queue(),
    queryFn: ({ pageParam, signal }) => unwrap(listReportQueue.execute(pageParam, signal)),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    enabled,
  });
}

export function useActiveMutes(enabled = true) {
  const { listActiveMutes } = useUseCases();
  return useQuery({
    queryKey: moderationKeys.mutes(),
    queryFn: ({ signal }) => unwrap(listActiveMutes.execute(signal)),
    enabled,
  });
}

/** Le journal, par pages ; les filtres font partie de la clé (un cache par filtre). */
export function useModerationLog(filters: ModerationLogFilters, enabled = true) {
  const { listModerationLog } = useUseCases();
  return useInfiniteQuery({
    queryKey: moderationKeys.log(filters.person?.id ?? null, filters.action),
    queryFn: ({ pageParam, signal }) =>
      unwrap(listModerationLog.execute(filters, pageParam, signal)),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    enabled,
  });
}

export function useUserSanctions(userId: string, enabled: boolean) {
  const { getUserSanctions } = useUseCases();
  return useQuery({
    queryKey: moderationKeys.userSanctions(userId),
    queryFn: ({ signal }) => unwrap(getUserSanctions.execute(userId, signal)),
    enabled,
  });
}

/**
 * Après une décision : la vue de l'équipe, la fiche et ses commentaires, la liste (pastille) et le
 * profil (compteur) peuvent avoir changé.
 */
function useRefreshAfter(parkingId: string | null) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
      queryClient.invalidateQueries({ queryKey: profileKeys.me() }),
      ...(parkingId
        ? [
            queryClient.invalidateQueries({ queryKey: parkingKeys.detail(parkingId) }),
            queryClient.invalidateQueries({ queryKey: parkingKeys.comments(parkingId) }),
            queryClient.invalidateQueries({ queryKey: parkingKeys.nearbyAll() }),
          ]
        : []),
    ]);
}

const DECIDED: Record<ModeratedTarget['kind'], string> = {
  comment: 'Commentaire masqué.',
  photo: 'Photo masquée.',
  parking: 'Parking marqué « à vérifier ».',
};

const UNDONE: Record<ModeratedTarget['kind'], string> = {
  comment: 'Commentaire restauré.',
  photo: 'Photo restaurée.',
  parking: '« À vérifier » retiré.',
};

export function useModerateContent(parkingId: string | null) {
  const { moderateContent } = useUseCases();
  const refresh = useRefreshAfter(parkingId);
  const showToast = useToast();
  return useMutation({
    mutationFn: (input: { target: ModeratedTarget; reason: ModerationReason; note: string }) =>
      unwrap(moderateContent.execute(input)),
    onSuccess: (_result, { target }) => showToast(DECIDED[target.kind], 'success'),
    onSettled: refresh,
  });
}

export function useUndoModeration(parkingId: string | null) {
  const { undoModeration } = useUseCases();
  const refresh = useRefreshAfter(parkingId);
  const showToast = useToast();
  return useMutation({
    mutationFn: (target: ModeratedTarget) => unwrap(undoModeration.execute(target)),
    onSuccess: (_result, target) => showToast(UNDONE[target.kind], 'success'),
    onSettled: refresh,
  });
}

export function useDismissReports(parkingId: string | null) {
  const { dismissReports } = useUseCases();
  const refresh = useRefreshAfter(parkingId);
  const showToast = useToast();
  return useMutation({
    mutationFn: (reportIds: readonly string[]) => unwrap(dismissReports.execute(reportIds)),
    onSuccess: () => showToast('Signalements classés sans suite.', 'success'),
    onSettled: refresh,
  });
}

export function useSanctionPerson() {
  const { sanctionPerson } = useUseCases();
  const refresh = useRefreshAfter(null);
  const showToast = useToast();
  return useMutation({
    mutationFn: (input: {
      userId: string;
      type: 'warning' | 'mute';
      reason: string;
      duration: MuteDuration;
    }) => unwrap(sanctionPerson.execute(input)),
    onSuccess: (_result, { type }) =>
      showToast(type === 'mute' ? 'Parole coupée.' : 'Avertissement envoyé.', 'success'),
    onSettled: refresh,
  });
}

export function useLiftSanction() {
  const { liftSanction } = useUseCases();
  const refresh = useRefreshAfter(null);
  const showToast = useToast();
  return useMutation({
    mutationFn: (sanctionId: string) => unwrap(liftSanction.execute(sanctionId)),
    onSuccess: () => showToast('Sanction levée.', 'success'),
    onSettled: refresh,
  });
}
