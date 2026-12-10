import { AppError } from '@/core/errors';
import {
  authError,
  deferred,
  fakeAuthApi,
  memoryTokenStorage,
  tokenPair,
} from '../test-utils/fakeAuthApi';

import type { TokenPair } from '../api/types';
import { createSessionManager } from '../session/sessionManager';

beforeEach(() => {
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

async function signedInSession() {
  const api = fakeAuthApi();
  const tokens = memoryTokenStorage();
  const session = createSessionManager({ api, tokens });
  api.createSession.mockResolvedValueOnce(tokenPair('initial'));
  await session.signIn({ email: 'ada@example.com', password: 'correct horse' });
  return { api, tokens, session };
}

describe('sign in', () => {
  it('revokes a sign-in response that arrives after sign-out', async () => {
    const api = fakeAuthApi();
    const tokens = memoryTokenStorage();
    const session = createSessionManager({ api, tokens });
    const pending = deferred<TokenPair>();
    api.createSession.mockReturnValueOnce(pending.promise);

    const signingIn = session.signIn({ email: 'ada@example.com', password: 'test-only' });
    await session.signOut();
    pending.resolve(tokenPair('discarded'));
    await signingIn;

    expect(api.revokeSession.mock.calls).toEqual([['refresh-discarded']]);
    expect(session.getState()).toEqual({ status: 'signedOut', accessToken: null });
    expect(tokens.current()).toBeNull();
  });

  it('keeps the replacement account when revoking a discarded sign-in fails', async () => {
    const api = fakeAuthApi();
    const tokens = memoryTokenStorage();
    const session = createSessionManager({ api, tokens });
    const pending = deferred<TokenPair>();
    api.createSession.mockReturnValueOnce(pending.promise);
    api.createSession.mockResolvedValueOnce(tokenPair('replacement'));
    api.revokeSession.mockRejectedValueOnce(new AppError({ kind: 'network', message: 'down' }));

    const signingIn = session.signIn({ email: 'ada@example.com', password: 'test-only' });
    await session.signOut();
    await session.signIn({ email: 'grace@example.com', password: 'test-only' });
    const scope = session.getAccountScope();
    pending.resolve(tokenPair('discarded'));
    await signingIn;

    expect(api.revokeSession.mock.calls).toEqual([['refresh-discarded']]);
    expect(session.getAccountScope()).toBe(scope);
    expect(session.getAccessToken()).toBe('access-replacement');
    expect(tokens.current()).toBe('refresh-replacement');
  });

  it('revokes both discarded and prior sessions when sign-out overtakes a storage write', async () => {
    const { api, tokens, session } = await signedInSession();
    const writeStarted = deferred<boolean>();
    const writeMayFinish = deferred<boolean>();
    const writeToken = tokens.write;
    jest.spyOn(tokens, 'write').mockImplementationOnce(async (token) => {
      writeStarted.resolve(true);
      await writeMayFinish.promise;
      await writeToken(token);
    });
    api.createSession.mockResolvedValueOnce(tokenPair('discarded'));
    const signingIn = session.signIn({ email: 'grace@example.com', password: 'test-only' });
    await writeStarted.promise;

    const signingOut = session.signOut();
    writeMayFinish.resolve(true);
    await Promise.all([signingIn, signingOut]);

    expect(api.revokeSession.mock.calls.flat().sort()).toEqual([
      'refresh-discarded',
      'refresh-initial',
    ]);
    expect(session.getState()).toEqual({ status: 'signedOut', accessToken: null });
    expect(tokens.current()).toBeNull();
  });

  it('keeps the access token in memory and the refresh token in secure storage', async () => {
    const { session, tokens, api } = await signedInSession();

    expect(api.createSession).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'correct horse',
    });
    expect(session.getState()).toEqual({ status: 'signedIn', accessToken: 'access-initial' });
    expect(tokens.current()).toBe('refresh-initial');
  });

  it('rejects invalid credentials and stays signed out', async () => {
    const api = fakeAuthApi();
    api.createSession.mockRejectedValueOnce(authError(401, 'INVALID_CREDENTIALS'));
    const tokens = memoryTokenStorage();
    const session = createSessionManager({ api, tokens });
    await session.restore();

    await expect(session.signIn({ email: 'a@b.co', password: 'wrong' })).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(session.getState().status).toBe('signedOut');
    expect(tokens.current()).toBeNull();
  });
});

describe('restore', () => {
  it('is signed out when nothing is stored', async () => {
    const api = fakeAuthApi();
    const session = createSessionManager({ api, tokens: memoryTokenStorage() });

    await session.restore();

    expect(session.getState().status).toBe('signedOut');
    expect(api.refreshSession).not.toHaveBeenCalled();
  });

  it('resumes a stored session by rotating the refresh token', async () => {
    const api = fakeAuthApi();
    api.refreshSession.mockResolvedValueOnce(tokenPair('resumed'));
    const tokens = memoryTokenStorage('refresh-stored');
    const session = createSessionManager({ api, tokens });

    await session.restore();

    expect(api.refreshSession).toHaveBeenCalledWith('refresh-stored');
    expect(session.getState()).toEqual({ status: 'signedIn', accessToken: 'access-resumed' });
    expect(tokens.current()).toBe('refresh-resumed');
  });

  it('keeps the stored session and reports unavailable when the server is unreachable', async () => {
    const api = fakeAuthApi();
    api.refreshSession.mockRejectedValueOnce(new AppError({ kind: 'network', message: 'down' }));
    const tokens = memoryTokenStorage('refresh-stored');
    const session = createSessionManager({ api, tokens });

    await session.restore();

    expect(session.getState().status).toBe('unavailable');
    expect(tokens.current()).toBe('refresh-stored');
  });

  it('notifies subscribers of every state change', async () => {
    const session = createSessionManager({ api: fakeAuthApi(), tokens: memoryTokenStorage() });
    const statuses: string[] = [];
    const unsubscribe = session.subscribe(() => statuses.push(session.getState().status));

    await session.restore();
    unsubscribe();
    await session.restore();

    expect(statuses).toEqual(['restoring', 'signedOut']);
  });
});

describe('refresh after 401 ACCESS_TOKEN_INVALID', () => {
  it('discards an in-flight refresh after the account changes', async () => {
    const { session, api, tokens } = await signedInSession();
    const started = deferred<boolean>();
    const pending = deferred<TokenPair>();
    api.refreshSession.mockImplementationOnce(() => {
      started.resolve(true);
      return pending.promise;
    });
    const originalScope = session.getAccountScope();
    const refresh = session.refreshAfterUnauthorized('access-initial');
    await started.promise;

    api.createSession.mockResolvedValueOnce(tokenPair('replacement'));
    await session.signIn({ email: 'grace@example.com', password: 'test-only' });
    pending.resolve(tokenPair('obsolete'));

    await expect(refresh).resolves.toBeNull();
    expect(session.getAccountScope()).not.toBe(originalScope);
    expect(session.getAccessToken()).toBe('access-replacement');
    expect(tokens.current()).toBe('refresh-replacement');
  });

  it('runs exactly one refresh for concurrent callers (single flight)', async () => {
    const { session, api, tokens } = await signedInSession();
    const pending = deferred<TokenPair>();
    api.refreshSession.mockReturnValueOnce(pending.promise);

    const callers = Promise.all([
      session.refreshAfterUnauthorized('access-initial'),
      session.refreshAfterUnauthorized('access-initial'),
      session.refreshAfterUnauthorized('access-initial'),
    ]);
    pending.resolve(tokenPair('rotated'));

    await expect(callers).resolves.toEqual(['access-rotated', 'access-rotated', 'access-rotated']);
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
    expect(api.refreshSession).toHaveBeenCalledWith('refresh-initial');
    expect(tokens.current()).toBe('refresh-rotated');
  });

  it('does not refresh again for a request that failed with an already replaced token', async () => {
    const { session, api } = await signedInSession();
    api.refreshSession.mockResolvedValueOnce(tokenPair('rotated'));
    await session.refreshAfterUnauthorized('access-initial');

    await expect(session.refreshAfterUnauthorized('access-initial')).resolves.toBe(
      'access-rotated',
    );
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
  });

  it('on SUPERSEDED, retries once with a newer stored token', async () => {
    const { session, api, tokens } = await signedInSession();
    api.refreshSession.mockImplementationOnce(async () => {
      // Another refresh stored a newer token meanwhile.
      await tokens.write('refresh-newer');
      throw authError(401, 'REFRESH_TOKEN_SUPERSEDED');
    });
    api.refreshSession.mockResolvedValueOnce(tokenPair('after-superseded'));

    await expect(session.refreshAfterUnauthorized('access-initial')).resolves.toBe(
      'access-after-superseded',
    );
    expect(api.refreshSession.mock.calls).toEqual([['refresh-initial'], ['refresh-newer']]);
    expect(session.getState().status).toBe('signedIn');
  });

  it('on SUPERSEDED without a newer stored token, signs out', async () => {
    const { session, api, tokens } = await signedInSession();
    api.refreshSession.mockRejectedValueOnce(authError(401, 'REFRESH_TOKEN_SUPERSEDED'));

    await expect(session.refreshAfterUnauthorized('access-initial')).resolves.toBeNull();
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
    expect(session.getState()).toEqual({ status: 'signedOut', accessToken: null });
    expect(tokens.current()).toBeNull();
  });

  it('signs out after a second SUPERSEDED instead of looping', async () => {
    const { session, api, tokens } = await signedInSession();
    api.refreshSession.mockImplementation(async (token: string) => {
      await tokens.write(`${token}-next`);
      throw authError(401, 'REFRESH_TOKEN_SUPERSEDED');
    });

    await expect(session.refreshAfterUnauthorized('access-initial')).resolves.toBeNull();
    expect(api.refreshSession).toHaveBeenCalledTimes(2);
    expect(session.getState().status).toBe('signedOut');
  });

  it.each(['REFRESH_TOKEN_REUSED', 'REFRESH_TOKEN_INVALID'])(
    'on %s, clears the local session',
    async (code) => {
      const { session, api, tokens } = await signedInSession();
      api.refreshSession.mockRejectedValueOnce(authError(401, code));

      await expect(session.refreshAfterUnauthorized('access-initial')).resolves.toBeNull();
      expect(session.getState()).toEqual({ status: 'signedOut', accessToken: null });
      expect(tokens.current()).toBeNull();
    },
  );

  it('does not retry a refresh that timed out, and keeps the session', async () => {
    const { session, api, tokens } = await signedInSession();
    api.refreshSession.mockRejectedValueOnce(
      new AppError({ kind: 'timeout', message: 'no response' }),
    );

    await expect(session.refreshAfterUnauthorized('access-initial')).rejects.toMatchObject({
      kind: 'timeout',
    });
    expect(api.refreshSession).toHaveBeenCalledTimes(1);
    expect(tokens.current()).toBe('refresh-initial');
    expect(session.getState().status).toBe('signedIn');
  });

  it('allows a new refresh after a failed one completed', async () => {
    const { session, api } = await signedInSession();
    api.refreshSession.mockRejectedValueOnce(authError(429, 'RATE_LIMITED'));
    await expect(session.refreshAfterUnauthorized('access-initial')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });

    api.refreshSession.mockResolvedValueOnce(tokenPair('later'));
    await expect(session.refreshAfterUnauthorized('access-initial')).resolves.toBe('access-later');
  });

  it('ends the session when no refresh token is stored', async () => {
    const { session, api, tokens } = await signedInSession();
    await tokens.clear();

    await expect(session.refreshAfterUnauthorized('access-initial')).resolves.toBeNull();
    expect(api.refreshSession).not.toHaveBeenCalled();
    expect(session.getState().status).toBe('signedOut');
  });
});

describe('sign out', () => {
  it('clears the local session and revokes the token family on the server', async () => {
    const { session, api, tokens } = await signedInSession();

    await session.signOut();

    expect(api.revokeSession).toHaveBeenCalledWith('refresh-initial');
    expect(session.getState()).toEqual({ status: 'signedOut', accessToken: null });
    expect(tokens.current()).toBeNull();
  });

  it('signs out locally even when revocation fails', async () => {
    const { session, api, tokens } = await signedInSession();
    api.revokeSession.mockRejectedValueOnce(new AppError({ kind: 'network', message: 'down' }));

    await expect(session.signOut()).resolves.toBeUndefined();
    expect(session.getState().status).toBe('signedOut');
    expect(tokens.current()).toBeNull();
  });

  it('does not call the server when there is nothing to revoke', async () => {
    const api = fakeAuthApi();
    const session = createSessionManager({ api, tokens: memoryTokenStorage() });

    await session.signOut();

    expect(api.revokeSession).not.toHaveBeenCalled();
  });
});
