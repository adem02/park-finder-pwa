import { describe, expect, it } from 'vitest';
import { NetworkError, ServerError } from '@application/errors/gateway.errors';
import { shouldRetry } from '@ui/query/query-client';

describe('Nouvel essai d’une requête', () => {
  it.each([
    ['une coupure', new NetworkError('unreachable'), true],
    ['une erreur serveur', new ServerError(503), true],
    ['un délai dépassé (15 s déjà attendues)', new NetworkError('timeout'), false],
  ])('après %s : %s', (_label, error, retried) => {
    expect(shouldRetry(0, error)).toBe(retried);
  });

  it('un seul nouvel essai au plus', () => {
    expect(shouldRetry(1, new NetworkError('unreachable'))).toBe(false);
  });
});
