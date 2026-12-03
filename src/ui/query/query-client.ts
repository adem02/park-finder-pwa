import { QueryClient } from '@tanstack/react-query';
import { NetworkError } from '@application/errors/gateway.errors';

/**
 * Un nouvel essai après une coupure ou une erreur, mais pas après un délai dépassé : la requête
 * vient d'attendre 15 s, la relancer doublerait l'attente avant le message d'erreur et gaspillerait
 * la bande passante d'un réseau déjà lent (audit Slow 4G, lot 2).
 */
export const shouldRetry = (failureCount: number, error: Error): boolean =>
  failureCount < 1 && !(error instanceof NetworkError && error.reason === 'timeout');

export const createQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetry,
      },
    },
  });
