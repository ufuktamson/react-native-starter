import type { InternalAxiosRequestConfig } from 'axios';

import { createHttpClient } from '@/core/http';
import { authError, fakeAuthApi, memoryTokenStorage, tokenPair } from '../test-utils/fakeAuthApi';
import {
  attachFakeServer,
  networkError,
  problem,
  timeoutError,
  type FakeResponse,
} from '@/test-utils/fakeServer';

import { getCurrentUser } from '../api/authApi';
import { AppError } from '@/core/errors';
import { createAuthHooks } from '../session/authHooks';
import { createSessionManager } from '../session/sessionManager';

const user = { id: 'u1', email: 'ada@example.com', displayName: 'Ada', roles: ['user'] };

beforeEach(() => {
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

/** An authenticated client in front of a fake resource server that accepts one access token. */
async function setup(handler?: (config: InternalAxiosRequestConfig) => FakeResponse | Error) {
  const api = fakeAuthApi();
  api.createSession.mockResolvedValueOnce(tokenPair('old'));
  const tokens = memoryTokenStorage();
  const session = createSessionManager({ api, tokens });
  await session.signIn({ email: 'ada@example.com', password: 'correct horse' });

  let validToken = 'access-old';
  const http = createHttpClient({ baseURL: 'https://api.test', hooks: createAuthHooks(session) });
  const server = attachFakeServer(http, (config) => {
    if (handler) return handler(config);
    return config.headers.get('Authorization') === `Bearer ${validToken}`
      ? { status: 200, data: user }
      : problem(401, 'ACCESS_TOKEN_INVALID');
  });
  const expireAccessToken = (next: string) => {
    validToken = next;
  };
  return { api, tokens, session, http, server, expireAccessToken };
}

const authHeaders = (requests: InternalAxiosRequestConfig[]) =>
  requests.map((request) => request.headers.get('Authorization'));

describe('authenticated HTTP client', () => {
  it('attaches the access token', async () => {
    const { http, server } = await setup();

    await expect(getCurrentUser(http)).resolves.toEqual(user);
    expect(authHeaders(server.requests)).toEqual(['Bearer access-old']);
  });

  it('refreshes once for concurrent 401s and retries each request once', async () => {
    const { http, server, api, expireAccessToken } = await setup();
    expireAccessToken('access-new');
    api.refreshSession.mockResolvedValueOnce(tokenPair('new'));

    const results = await Promise.all([
      getCurrentUser(http),
      getCurrentUser(http),
      getCurrentUser(http),
    ]);

    expect(results).toEqual([user, user, user]);
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
    expect(authHeaders(server.requests)).toEqual([
      'Bearer access-old',
      'Bearer access-old',
      'Bearer access-old',
      'Bearer access-new',
      'Bearer access-new',
      'Bearer access-new',
    ]);
  });

  it('retries at most once when the retried request is rejected again', async () => {
    const { http, server, api } = await setup(() => problem(401, 'ACCESS_TOKEN_INVALID'));
    api.refreshSession.mockResolvedValueOnce(tokenPair('new'));

    await expect(getCurrentUser(http)).rejects.toMatchObject({
      status: 401,
      code: 'ACCESS_TOKEN_INVALID',
    });
    expect(server.requests).toHaveLength(2);
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
  });

  it('does not refresh for other 401 codes or other statuses', async () => {
    let response: FakeResponse = problem(401, 'SOMETHING_ELSE');
    const { http, server, api } = await setup(() => response);

    await expect(getCurrentUser(http)).rejects.toMatchObject({ status: 401 });
    response = problem(403, 'FORBIDDEN');
    await expect(getCurrentUser(http)).rejects.toMatchObject({ status: 403 });

    expect(api.refreshSession).not.toHaveBeenCalled();
    expect(server.requests).toHaveLength(2);
  });

  it('does not retry when the refresh ends the session', async () => {
    const { http, server, api, session } = await setup(() => problem(401, 'ACCESS_TOKEN_INVALID'));
    api.refreshSession.mockRejectedValueOnce(authError(401, 'REFRESH_TOKEN_REUSED'));

    await expect(getCurrentUser(http)).rejects.toMatchObject({ code: 'ACCESS_TOKEN_INVALID' });
    expect(server.requests).toHaveLength(1);
    expect(session.getState().status).toBe('signedOut');
  });

  it('fails the original request without retrying when the refresh times out', async () => {
    const { http, server, api } = await setup(() => problem(401, 'ACCESS_TOKEN_INVALID'));
    api.refreshSession.mockRejectedValueOnce(new AppError({ kind: 'timeout', message: 'slow' }));

    await expect(getCurrentUser(http)).rejects.toMatchObject({ kind: 'timeout' });
    expect(server.requests).toHaveLength(1);
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
  });

  it('never retries network errors or timeouts of non-idempotent requests', async () => {
    let fail = networkError;
    const { http, server, api } = await setup((config) => fail(config));

    await expect(http.post('/v1/orders', { item: 1 })).rejects.toMatchObject({ kind: 'network' });
    fail = timeoutError;
    await expect(http.post('/v1/orders', { item: 1 })).rejects.toMatchObject({ kind: 'timeout' });

    expect(server.requests).toHaveLength(2);
    expect(api.refreshSession).not.toHaveBeenCalled();
  });

  it('sends requests without a token when signed out and never refreshes them', async () => {
    const api = fakeAuthApi();
    const session = createSessionManager({ api, tokens: memoryTokenStorage() });
    await session.restore();
    const http = createHttpClient({ baseURL: 'https://api.test', hooks: createAuthHooks(session) });
    const server = attachFakeServer(http, () => problem(401, 'ACCESS_TOKEN_INVALID'));

    await expect(getCurrentUser(http)).rejects.toMatchObject({ status: 401 });
    expect(server.requests[0]?.headers.has('Authorization')).toBe(false);
    expect(api.refreshSession).not.toHaveBeenCalled();
  });
});
