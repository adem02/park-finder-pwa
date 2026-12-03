import { useMutation } from '@tanstack/react-query';
import { NotFoundError } from '@application/errors/gateway.errors';
import type { ProblemReason, ProblemReportTarget } from '@domain/report/problem-report';
import { useUseCases } from '../../app/container-context';
import { useToast } from '../../components/toast';
import { unwrap } from '../../query/unwrap';
import { parkingErrorMessage } from './messages';

interface ReportProblemVariables {
  target: ProblemReportTarget;
  reason: ProblemReason;
  details: string;
}

export const problemReportErrorMessage = (error: Error): string =>
  error instanceof NotFoundError
    ? 'Ce contenu n’existe plus ou a été retiré.'
    : parkingErrorMessage(error);

/**
 * Signaler un problème. Rien ne change à l'écran (pas de points, pas de masquage automatique) :
 * seul un message confirme, ou dit franchement que c'était déjà signalé.
 */
export function useReportProblem() {
  const { reportProblem } = useUseCases();
  const showToast = useToast();

  return useMutation({
    mutationFn: (variables: ReportProblemVariables) => unwrap(reportProblem.execute(variables)),
    onSuccess: (outcome) =>
      showToast(
        outcome === 'filed'
          ? 'Merci, c’est transmis.'
          : 'Vous l’avez déjà signalé, l’équipe va regarder.',
        'success',
      ),
  });
}
