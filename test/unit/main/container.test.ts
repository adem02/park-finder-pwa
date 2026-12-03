import { describe, expect, it } from 'vitest';
import { createContainer } from '@main/container';

describe('createContainer', () => {
  it('en démo, charge les passerelles en mémoire à la demande, avec le compte de démo', async () => {
    const container = await createContainer({
      dataSource: 'demo',
      apiUrl: 'http://localhost:3000',
    });

    expect(container.dataSource).toBe('demo');
    expect(container.demoAccount?.email).toBeTruthy();
    expect(container.googleSignInUrl).toBeUndefined();
  });

  it('branché sur l’API, n’a pas de compte de démo et connaît la connexion Google', async () => {
    const container = await createContainer({
      dataSource: 'api',
      apiUrl: 'https://api.example.test',
    });

    expect(container.demoAccount).toBeUndefined();
    expect(container.googleSignInUrl).toBe('https://api.example.test/auth/google');
  });
});
