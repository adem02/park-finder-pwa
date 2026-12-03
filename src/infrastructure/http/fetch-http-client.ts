import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NetworkError,
  NotFoundError,
  ServerError,
  UnauthorizedError,
  InvalidResponseError,
  type GatewayError,
} from '@application/errors/gateway.errors';
import { err, ok, type Result } from '@domain/shared/result';

export type QueryParams = Readonly<Record<string, string | number | boolean | undefined>>;

export interface FetchHttpClientOptions {
  readonly baseUrl: string;
  readonly fetchFn?: typeof fetch;
  readonly timeoutMs?: number;
  readonly getAccessToken?: () => string | null;
  /**
   * Appelé sur un 401 : tente de renouveler l'access token. `true` = renouvelé,
   * la requête est alors rejouée une fois.
   */
  readonly onUnauthorized?: () => Promise<boolean>;
  readonly isOnline?: () => boolean;
}

interface RequestOptions {
  readonly query?: QueryParams;
  readonly body?: unknown;
  readonly signal?: AbortSignal;
  /** Délai propre à la requête (un envoi de photos en 4G dépasse largement les 10 s par défaut). */
  readonly timeoutMs?: number;
  /** `false` pour les routes /auth : un 401 y a un autre sens et ne doit pas déclencher de refresh. */
  readonly retryOnUnauthorized?: boolean;
}

/**
 * Délai d'une requête : le préflight, la requête et la réponse. 15 s plutôt que 10 : sur réseau
 * lent (≈ 2 s par aller-retour), une connexion neuve plus un préflight frôlaient la limite (audit
 * Slow 4G, lot 2).
 */
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Client HTTP minimal au-dessus de fetch. Il traduit les échecs en GatewayError
 * et laisse remonter les annulations volontaires (TanStack Query les gère).
 */
export class FetchHttpClient {
  constructor(private readonly options: FetchHttpClientOptions) {}

  getJson(
    path: string,
    options: Omit<RequestOptions, 'body'> = {},
  ): Promise<Result<unknown, GatewayError>> {
    return this.request('GET', path, options);
  }

  postJson(path: string, body: unknown, options: Omit<RequestOptions, 'body'> = {}): Promise<Result<unknown, GatewayError>> {
    return this.request('POST', path, { ...options, body });
  }

  /** Envoi multipart (formulaire avec fichiers). Le navigateur pose lui-même l'en-tête et sa frontière. */
  postForm(
    path: string,
    form: FormData,
    options: Omit<RequestOptions, 'body'> = {},
  ): Promise<Result<unknown, GatewayError>> {
    return this.request('POST', path, { ...options, body: form });
  }

  delete(path: string, options: Omit<RequestOptions, 'body'> = {}): Promise<Result<unknown, GatewayError>> {
    return this.request('DELETE', path, options);
  }

  /** DELETE avec un corps JSON (le motif d'un retrait, écrit au journal). */
  deleteJson(path: string, body: unknown, options: Omit<RequestOptions, 'body'> = {}): Promise<Result<unknown, GatewayError>> {
    return this.request('DELETE', path, { ...options, body });
  }

  patchJson(path: string, body: unknown, options: Omit<RequestOptions, 'body'> = {}): Promise<Result<unknown, GatewayError>> {
    return this.request('PATCH', path, { ...options, body });
  }

  putJson(path: string, body: unknown, options: Omit<RequestOptions, 'body'> = {}): Promise<Result<unknown, GatewayError>> {
    return this.request('PUT', path, { ...options, body });
  }

  private async request(
    method: string,
    path: string,
    options: RequestOptions,
  ): Promise<Result<unknown, GatewayError>> {
    const result = await this.send(method, path, options);
    const canRetry = options.retryOnUnauthorized !== false && this.options.onUnauthorized;
    if (result.ok || !(result.error instanceof UnauthorizedError) || !canRetry) return result;

    const renewed = await this.options.onUnauthorized?.();
    return renewed ? this.send(method, path, options) : result;
  }

  private async send(
    method: string,
    path: string,
    { query, body, signal, timeoutMs }: RequestOptions,
  ): Promise<Result<unknown, GatewayError>> {
    const fetchFn = this.options.fetchFn ?? globalThis.fetch.bind(globalThis);
    const timeout = AbortSignal.timeout(timeoutMs ?? this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    const isForm = body instanceof FormData;

    let response: Response;
    try {
      response = await fetchFn(this.buildUrl(path, query), {
        method,
        // Le cookie httpOnly du refresh token (Path=/auth) doit partir vers l'API, sur une autre origine.
        credentials: 'include',
        headers: this.buildHeaders(body !== undefined && !isForm),
        body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      if (timeout.aborted) return err(new NetworkError('timeout'));
      return err(new NetworkError(this.isOnline() ? 'unreachable' : 'offline'));
    }

    if (response.status === 401) return err(new UnauthorizedError());
    if (response.status === 403) {
      const { message, code } = await readError(response);
      return err(new ForbiddenError(message, code));
    }
    if (response.status === 404) return err(new NotFoundError());
    if (response.status === 400) {
      const { message, code } = await readError(response);
      return err(new BadRequestError(message, code));
    }
    if (response.status === 409) {
      const { message, code } = await readError(response);
      return err(new ConflictError(message, code));
    }
    if (!response.ok) return err(new ServerError(response.status));

    const text = await response.text();
    if (text.length === 0) return ok(undefined);
    try {
      return ok(JSON.parse(text) as unknown);
    } catch {
      return err(new InvalidResponseError('le corps de la réponse n’est pas du JSON valide'));
    }
  }

  private buildUrl(path: string, query: QueryParams | undefined): string {
    const url = new URL(path, this.options.baseUrl);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    return url.toString();
  }

  private buildHeaders(hasJsonBody: boolean): Headers {
    const headers = new Headers({ Accept: 'application/json' });
    const token = this.options.getAccessToken?.();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (hasJsonBody) headers.set('Content-Type', 'application/json');
    return headers;
  }

  private isOnline(): boolean {
    return this.options.isOnline?.() ?? globalThis.navigator?.onLine ?? true;
  }
}

/**
 * Corps d'erreur de l'API : `{ statusCode, message, error }`. `message` peut être une liste
 * (validation NestJS) ; `error` porte le nom de l'exception métier (ex. `UsernameAlreadyTakenException`).
 */
async function readError(response: Response): Promise<{ message: string; code: string | null }> {
  try {
    const body = (await response.json()) as { message?: unknown; error?: unknown };
    const message = Array.isArray(body.message)
      ? body.message.map(String).join(', ')
      : typeof body.message === 'string'
        ? body.message
        : `HTTP ${response.status}`;
    return { message, code: typeof body.error === 'string' ? body.error : null };
  } catch {
    // corps absent ou illisible : message générique
    return { message: `HTTP ${response.status}`, code: null };
  }
}
