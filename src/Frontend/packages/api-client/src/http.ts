/**
 * Centralized HTTP layer. Every request flows through here so auth, correlation
 * IDs, error normalization and base-URL handling live in exactly one place.
 */

/**
 * Shape of every backend error response (RFC 9457 ProblemDetails).
 * Mirrors ProblemDetailsDefaults in BuildingBlocks.Api.
 */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  /** Stable machine-readable code, e.g. `not_found` or `pincode.already_registered`. */
  errorCode?: string;
  /** Validation failures keyed by camelCase field path (400 only). */
  errors?: Record<string, string[]>;
  /** 32-hex trace id; search backend logs by it. */
  traceId?: string;
}

/** Typed error thrown for any non-2xx response. */
export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemDetails | undefined;
  /** Correlation id the client sent (echoes to the backend logs). */
  readonly correlationId: string;
  /** The request method + path, for log context. */
  readonly request: string;

  constructor(args: {
    status: number;
    message: string;
    problem?: ProblemDetails | undefined;
    correlationId: string;
    request: string;
  }) {
    super(args.message);
    this.name = 'ApiError';
    this.status = args.status;
    this.problem = args.problem;
    this.correlationId = args.correlationId;
    this.request = args.request;
  }

  /** Field-level validation errors, if the backend returned any. */
  get validationErrors(): Record<string, string[]> | undefined {
    return this.problem?.errors;
  }

  /** The backend's machine-readable error code, if present. */
  get errorCode(): string | undefined {
    return this.problem?.errorCode;
  }

  /** The backend trace id (from ProblemDetails), if present. */
  get traceId(): string | undefined {
    return this.problem?.traceId;
  }
}

/** A hook invoked for every failed request so the app can log/report it centrally. */
export type ErrorReporter = (error: ApiError) => void;

/** Supplies the current access token (or null when unauthenticated). */
export type TokenProvider = () => string | null;

/** Invoked when refresh is impossible/fails so the app can force re-authentication. */
export type UnauthorizedHandler = () => void;

/** The new token pair returned by the refresh endpoint. */
export interface RefreshedTokens {
  accessToken: string;
  refreshToken: string;
}

/**
 * Performs the actual refresh call. Given the current refresh token, returns a
 * new token pair, or null if refresh is not possible (no/invalid refresh token).
 * This is injected by the app so the HttpClient stays transport-only.
 */
export type RefreshFunction = (refreshToken: string) => Promise<RefreshedTokens | null>;

export interface HttpClientOptions {
  baseUrl: string;
  getToken?: TokenProvider;
  /** Supplies the current refresh token (in-memory in Option A). */
  getRefreshToken?: TokenProvider;
  /** Calls POST /api/auth/refresh. If omitted, 401s simply trigger onUnauthorized. */
  refresh?: RefreshFunction;
  /** Called after a successful refresh so the app can store the new tokens. */
  onTokensRefreshed?: (tokens: RefreshedTokens) => void;
  /** Called when there is no valid session / refresh failed. Triggers logout. */
  onUnauthorized?: UnauthorizedHandler;
  /** Called for every ApiError (both HTTP errors and network failures). */
  onError?: ErrorReporter;
}

export interface RequestOptions {
  signal?: AbortSignal;
  query?: Record<string, string | number | boolean | undefined>;
}

export class HttpClient {
  private readonly baseUrl: string;
  private readonly getToken: TokenProvider;
  private readonly getRefreshToken: TokenProvider;
  private readonly refresh: RefreshFunction | undefined;
  private readonly onTokensRefreshed: ((tokens: RefreshedTokens) => void) | undefined;
  private readonly onUnauthorized: UnauthorizedHandler | undefined;
  private readonly onError: ErrorReporter | undefined;

  /**
   * Single-flight guard: when a refresh is in progress, concurrent 401s await
   * THIS promise instead of each firing their own refresh (prevents a refresh
   * storm and token-rotation races).
   */
  private refreshInFlight: Promise<RefreshedTokens | null> | null = null;

  constructor(options: HttpClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.getToken = options.getToken ?? (() => null);
    this.getRefreshToken = options.getRefreshToken ?? (() => null);
    this.refresh = options.refresh;
    this.onTokensRefreshed = options.onTokensRefreshed;
    this.onUnauthorized = options.onUnauthorized;
    this.onError = options.onError;
  }

  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>('GET', path, undefined, options);
  }

  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>('POST', path, body, options);
  }

  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>('PUT', path, body, options);
  }

  delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>('DELETE', path, undefined, options);
  }

  /** A file (e.g. an invoice PDF), with the same sign-in and refresh as JSON requests. */
  getBlob(path: string, options?: RequestOptions): Promise<Blob> {
    return this.request<Blob>('GET', path, undefined, options, 'blob');
  }

  private async request<T>(
    method: string,
    path: string,
    body: unknown,
    options?: RequestOptions,
    as: 'json' | 'blob' = 'json',
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (options?.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined) {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const correlationId = crypto.randomUUID();
    const requestLabel = `${method} ${path}`;
    // The auth endpoints must never trigger the refresh-retry loop themselves.
    const isAuthEndpoint = path.startsWith('/api/auth/');

    const tokenSent = this.getToken();
    let response = await this.send(url, method, body, correlationId, requestLabel, options, as);

    // Reactive refresh: on 401, refresh once (single-flight) and retry the request.
    if (response.status === 401 && !isAuthEndpoint) {
      const current = this.getToken();
      if (current !== null && current !== tokenSent) {
        // Another request already refreshed while this one was in flight: just retry. A
        // second refresh would reuse a rotated refresh token, which ends the whole session.
        response = await this.send(url, method, body, correlationId, requestLabel, options, as);
      } else if (this.refresh !== undefined && this.getRefreshToken() !== null) {
        const refreshed = await this.ensureRefreshed();
        if (refreshed !== null) {
          response = await this.send(url, method, body, correlationId, requestLabel, options, as);
        }
      }
    }

    if (response.status === 401) {
      // No refresh possible, or refresh failed, or retry still 401 → end the session.
      this.onUnauthorized?.();
    }

    if (!response.ok) {
      const error = await this.toApiError(response, correlationId, requestLabel);
      this.onError?.(error);
      throw error;
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (as === 'blob' ? await response.blob() : await response.json()) as T;
  }

  /** Builds headers (with the CURRENT access token) and performs one fetch. */
  private async send(
    url: URL,
    method: string,
    body: unknown,
    correlationId: string,
    requestLabel: string,
    options?: RequestOptions,
    as: 'json' | 'blob' = 'json',
  ): Promise<Response> {
    const headers: Record<string, string> = {
      Accept: as === 'blob' ? '*/*' : 'application/json',
      'X-Correlation-Id': correlationId,
    };

    const token = this.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let serializedBody: string | undefined;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      serializedBody = JSON.stringify(body);
    }

    try {
      return await fetch(url, {
        method,
        headers,
        ...(serializedBody !== undefined ? { body: serializedBody } : {}),
        ...(options?.signal ? { signal: options.signal } : {}),
      });
    } catch (cause) {
      const networkError = new ApiError({
        status: 0,
        message: cause instanceof Error ? cause.message : 'Network request failed.',
        correlationId,
        request: requestLabel,
      });
      this.onError?.(networkError);
      throw networkError;
    }
  }

  /**
   * Single-flight token refresh. The FIRST caller performs the refresh; any
   * concurrent callers await the same in-flight promise, so a burst of 401s
   * yields exactly one /api/auth/refresh call. On success the app stores the new
   * tokens (onTokensRefreshed); on failure the session is ended.
   */
  private ensureRefreshed(): Promise<RefreshedTokens | null> {
    if (this.refreshInFlight !== null) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = (async (): Promise<RefreshedTokens | null> => {
      try {
        const current = this.getRefreshToken();
        if (current === null || this.refresh === undefined) {
          return null;
        }
        const tokens = await this.refresh(current);
        if (tokens !== null) {
          this.onTokensRefreshed?.(tokens);
        }
        return tokens;
      } catch {
        return null;
      } finally {
        // Clear AFTER completion so late-arriving 401s during the window joined us.
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  private async toApiError(
    response: Response,
    correlationId: string,
    requestLabel: string,
  ): Promise<ApiError> {
    let problem: ProblemDetails | undefined;
    try {
      problem = (await response.json()) as ProblemDetails;
    } catch {
      problem = undefined;
    }
    // detail is the specific message ("Pincode 400001 is already registered.");
    // title is the generic status text ("Conflict").
    const message = problem?.detail ?? problem?.title ?? `Request failed (${response.status}).`;
    return new ApiError({
      status: response.status,
      message,
      problem,
      correlationId,
      request: requestLabel,
    });
  }
}
