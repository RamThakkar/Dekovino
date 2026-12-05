import { delay, describe, expect, it, vi, http, HttpResponse, setupMockServer } from '@dekovino/testing';
import { ApiError, HttpClient, type HttpClientOptions } from './http';

const base = 'http://api.test';
const server = setupMockServer();

function client(options: Partial<HttpClientOptions> = {}): HttpClient {
  return new HttpClient({ baseUrl: base, ...options });
}

describe('HttpClient', () => {
  it('sends the access token and a correlation id, and returns the JSON body', async () => {
    let seen: Headers | undefined;
    server.use(
      http.get(`${base}/api/things`, ({ request }) => {
        seen = request.headers;
        return HttpResponse.json({ ok: true });
      }),
    );

    const result = await client({ getToken: () => 'token-1' }).get<{ ok: boolean }>('/api/things', {
      query: { pageSize: 5, search: undefined },
    });

    expect(result).toEqual({ ok: true });
    expect(seen?.get('authorization')).toBe('Bearer token-1');
    expect(seen?.get('x-correlation-id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('turns a ProblemDetails response into an ApiError and reports it', async () => {
    server.use(
      http.post(`${base}/api/pincodes`, () =>
        HttpResponse.json(
          { status: 409, title: 'Conflict', detail: 'Pincode 400001 is already registered.', errorCode: 'pincode.already_registered', traceId: 'abc' },
          { status: 409 },
        ),
      ),
    );
    const onError = vi.fn();

    const error = await client({ onError }).post('/api/pincodes', { code: '400001' }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(409);
    expect(apiError.message).toBe('Pincode 400001 is already registered.');
    expect(apiError.errorCode).toBe('pincode.already_registered');
    expect(apiError.traceId).toBe('abc');
    expect(apiError.request).toBe('POST /api/pincodes');
    expect(onError).toHaveBeenCalledWith(apiError);
  });

  it('refreshes once for 401s that overlap or arrive after the refresh, and retries each request', async () => {
    let token = 'expired';
    server.use(
      http.get(`${base}/api/a`, ({ request }) =>
        request.headers.get('authorization') === 'Bearer fresh' ? HttpResponse.json('a') : new HttpResponse(null, { status: 401 }),
      ),
      http.get(`${base}/api/b`, async ({ request }) => {
        // Slow: its 401 arrives after /api/a has already refreshed.
        if (request.headers.get('authorization') === 'Bearer fresh') return HttpResponse.json('b');
        await delay(30);
        return new HttpResponse(null, { status: 401 });
      }),
    );
    const refresh = vi.fn(async () => ({ accessToken: 'fresh', refreshToken: 'r2' }));
    const onTokensRefreshed = vi.fn((tokens: { accessToken: string }) => {
      token = tokens.accessToken;
    });
    const api = client({ getToken: () => token, getRefreshToken: () => 'r1', refresh, onTokensRefreshed });

    const results = await Promise.all([api.get('/api/a'), api.get('/api/b')]);

    expect(results).toEqual(['a', 'b']);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith('r1');
    expect(onTokensRefreshed).toHaveBeenCalledTimes(1);
  });

  it('ends the session when the refresh fails', async () => {
    server.use(http.get(`${base}/api/a`, () => new HttpResponse(null, { status: 401 })));
    const onUnauthorized = vi.fn();
    const api = client({ getToken: () => 'old', getRefreshToken: () => 'r1', refresh: async () => null, onUnauthorized });

    const error = (await api.get('/api/a').catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(401);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('never refreshes on the auth endpoints themselves', async () => {
    server.use(http.post(`${base}/api/auth/login`, () => new HttpResponse(null, { status: 401 })));
    const refresh = vi.fn(async () => null);

    await client({ getRefreshToken: () => 'r1', refresh }).post('/api/auth/login', {}).catch(() => undefined);

    expect(refresh).not.toHaveBeenCalled();
  });

  it('reports a network failure as status 0', async () => {
    server.use(http.get(`${base}/api/a`, () => HttpResponse.error()));
    const onError = vi.fn();

    const error = (await client({ onError }).get('/api/a').catch((e: unknown) => e)) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('returns undefined for 204 No Content', async () => {
    server.use(http.delete(`${base}/api/a/1`, () => new HttpResponse(null, { status: 204 })));

    await expect(client().delete('/api/a/1')).resolves.toBeUndefined();
  });
});
