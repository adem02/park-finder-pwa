// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RestoreSession } from '@application/auth/restore-session.use-case';
import { NetworkError } from '@application/errors/gateway.errors';
import type { AuthGateway } from '@application/ports/auth.gateway';
import { err } from '@domain/shared/result';
import { ContainerProvider } from '@ui/app/container-context';
import { createAppRouter } from '@ui/app/router';
import { SessionGate } from '@ui/app/session-gate';
import { ToastProvider } from '@ui/components/toast';
import { createTestContainer } from '../../support/render-in-app';

const setOnline = (online: boolean) =>
  Object.defineProperty(navigator, 'onLine', { value: online, configurable: true });

afterEach(() => {
  cleanup();
  setOnline(true);
});

/** API injoignable (panne, CORS refusé…) : chaque reprise de session échoue. */
function renderWithUnreachableApi() {
  const resume = vi.fn<AuthGateway['resume']>(() =>
    Promise.resolve(err(new NetworkError('unreachable'))),
  );
  const auth: AuthGateway = {
    resume,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    deleteAccount: vi.fn(),
  };
  const { container } = createTestContainer([]);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  render(
    <ContainerProvider
      container={{
        ...container,
        useCases: { ...container.useCases, restoreSession: new RestoreSession(auth) },
      }}
    >
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <SessionGate router={createAppRouter()} />
        </ToastProvider>
      </QueryClientProvider>
    </ContainerProvider>,
  );
  return { resume };
}

const waitAMoment = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)));

describe('SessionGate', () => {
  it('ne relance pas la reprise de session en boucle quand l’API est injoignable', async () => {
    const { resume } = renderWithUnreachableApi();

    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy();
    await waitAMoment();

    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('retente une seule fois au retour du réseau', async () => {
    setOnline(false);
    const { resume } = renderWithUnreachableApi();
    await screen.findByRole('button', { name: 'Réessayer' });

    act(() => {
      setOnline(true);
      window.dispatchEvent(new Event('online'));
    });
    await waitAMoment();

    expect(resume).toHaveBeenCalledTimes(2);
  });

  it('retire l’écran de démarrage quand la session est connue', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="splash"></div>');
    // Visiteur sans compte : l'accueil s'affiche (pas la carte, que jsdom ne sait pas dessiner).
    const { container } = createTestContainer([], { signedIn: false });
    render(
      <ContainerProvider container={container}>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <ToastProvider>
            <SessionGate router={createAppRouter()} />
          </ToastProvider>
        </QueryClientProvider>
      </ContainerProvider>,
    );

    await waitFor(() => expect(document.getElementById('splash')).toBeNull());
  });

  it('retire l’écran de démarrage en cas d’erreur, pour montrer « Réessayer »', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="splash"></div>');
    renderWithUnreachableApi();

    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy();
    await waitFor(() => expect(document.getElementById('splash')).toBeNull());
  });

  it('n’affiche jamais « Démarrage du serveur… » pendant l’attente', () => {
    vi.useFakeTimers();
    try {
      const resume = vi.fn<AuthGateway['resume']>(() => new Promise(() => undefined));
      const auth: AuthGateway = {
        resume,
        login: vi.fn(),
        register: vi.fn(),
        logout: vi.fn(),
        deleteAccount: vi.fn(),
      };
      const { container } = createTestContainer([]);
      render(
        <ContainerProvider
          container={{
            ...container,
            useCases: { ...container.useCases, restoreSession: new RestoreSession(auth) },
          }}
        >
          <QueryClientProvider
            client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
          >
            <ToastProvider>
              <SessionGate router={createAppRouter()} />
            </ToastProvider>
          </QueryClientProvider>
        </ContainerProvider>,
      );

      act(() => {
        vi.advanceTimersByTime(10_000);
      });
      expect(screen.queryByText('Démarrage du serveur…')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
