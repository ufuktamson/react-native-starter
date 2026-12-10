import { logger, toAppError } from '@/core/errors';

import type { AuthApi } from '../api/authApi';
import { AUTH_ERROR_CODES, type CreateSessionRequest } from '../api/types';
import type { RefreshTokenStorage } from './refreshTokenStorage';

/**
 * - `restoring`: reading the stored session at startup
 * - `unavailable`: a stored session exists but the server could not be reached to resume it
 */
export type SessionStatus = 'restoring' | 'signedOut' | 'signedIn' | 'unavailable';

interface SessionState {
  status: SessionStatus;
  /** Kept in memory only; the refresh token lives in secure storage. */
  accessToken: string | null;
}

export interface SessionManager {
  getState: () => SessionState;
  /** Process-local cache identity, never derived from a token or user data. */
  getAccountScope: () => number | null;
  subscribe: (listener: () => void) => () => void;
  getAccessToken: () => string | null;
  /** Resumes a stored session at startup. Never throws. */
  restore: () => Promise<void>;
  signIn: (credentials: CreateSessionRequest) => Promise<void>;
  /** Clears the local session first, then revokes the token family on the server. */
  signOut: () => Promise<void>;
  /**
   * Called when a request failed with `401 ACCESS_TOKEN_INVALID` using `rejectedToken`.
   * Resolves with a fresh access token, or null when the session has ended. Concurrent callers
   * share one refresh (single flight). Timeouts and network errors are rethrown, not retried.
   */
  refreshAfterUnauthorized: (rejectedToken: string) => Promise<string | null>;
}

interface Dependencies {
  api: Pick<AuthApi, 'createSession' | 'refreshSession' | 'revokeSession'>;
  tokens: RefreshTokenStorage;
}

export function createSessionManager({ api, tokens }: Dependencies): SessionManager {
  let state: SessionState = { status: 'restoring', accessToken: null };
  let generation = 0;
  let accountScope = 0;
  let inflightRefresh: { generation: number; promise: Promise<string | null> } | null = null;
  let storageQueue = Promise.resolve();
  const listeners = new Set<() => void>();

  const setState = (next: SessionState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  // A late refresh cannot overwrite another account's stored token or undo sign-out.
  const commit = (
    expected: number,
    write: () => Promise<void>,
    next: SessionState,
    rollback?: () => Promise<void>,
  ) => {
    const operation = storageQueue.then(async () => {
      if (generation !== expected) return false;
      await write();
      if (generation !== expected) {
        await rollback?.();
        return false;
      }
      if (next.status === 'signedIn') accountScope = expected;
      setState(next);
      return true;
    });
    storageQueue = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  };

  const signedOut: SessionState = { status: 'signedOut', accessToken: null };

  const revokeSession = async (refreshToken: string) => {
    try {
      await api.revokeSession(refreshToken);
    } catch (error) {
      logger.warn('Could not revoke the session on the server', {
        reason: toAppError(error).kind,
      });
    }
  };

  const refreshWith = async (
    refreshToken: string,
    mayRetrySuperseded: boolean,
    expected: number,
  ): Promise<string | null> => {
    if (generation !== expected) return null;
    try {
      const pair = await api.refreshSession(refreshToken);
      // Persist the rotated refresh token before using the new access token.
      const saved = await commit(expected, () => tokens.write(pair.refreshToken), {
        status: 'signedIn',
        accessToken: pair.accessToken,
      });
      return saved ? pair.accessToken : null;
    } catch (error) {
      if (generation !== expected) return null;
      const appError = toAppError(error);
      if (appError.code === AUTH_ERROR_CODES.refreshTokenSuperseded && mayRetrySuperseded) {
        // Another refresh rotated the token in the meantime; use the stored one if it changed.
        const latest = await tokens.read();
        if (latest !== null && latest !== refreshToken) return refreshWith(latest, false, expected);
      }
      if (appError.status === 401) {
        // INVALID, REUSED (family revoked) or SUPERSEDED without a newer token: start over.
        logger.info('Session ended by the server', { code: appError.code });
        await commit(expected, () => tokens.clear(), signedOut);
        return null;
      }
      throw appError;
    }
  };

  const runRefresh = async (expected: number) => {
    const stored = await tokens.read();
    if (stored === null) {
      await commit(expected, () => tokens.clear(), signedOut);
      return null;
    }
    return refreshWith(stored, true, expected);
  };

  return {
    getState: () => state,
    getAccountScope: () => (state.status === 'signedIn' ? accountScope : null),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getAccessToken: () => state.accessToken,

    restore: async () => {
      const expected = generation;
      setState({ status: 'restoring', accessToken: null });
      try {
        const stored = await tokens.read();
        if (generation !== expected) return;
        if (stored === null) {
          setState(signedOut);
          return;
        }
        await refreshWith(stored, true, expected);
      } catch (error) {
        if (generation !== expected) return;
        logger.warn('Could not resume the session', { reason: toAppError(error).kind });
        setState({ status: 'unavailable', accessToken: null });
      }
    },

    signIn: async (credentials) => {
      const expected = generation;
      const pair = await api.createSession(credentials);
      if (generation !== expected) {
        await revokeSession(pair.refreshToken);
        return;
      }
      const next = ++generation;
      let previousToken: string | null | undefined;
      try {
        const saved = await commit(
          next,
          async () => {
            const stored = await tokens.read();
            if (generation !== next) return;
            previousToken = stored;
            await tokens.write(pair.refreshToken);
          },
          { status: 'signedIn', accessToken: pair.accessToken },
          async () => {
            // Restore the prior token before a queued sign-out reads the session it revokes.
            if (previousToken === null) await tokens.clear();
            else if (previousToken !== undefined) await tokens.write(previousToken);
          },
        );
        if (!saved) await revokeSession(pair.refreshToken);
      } catch (error) {
        if (generation === next) generation = expected;
        await revokeSession(pair.refreshToken);
        throw error;
      }
    },

    signOut: async () => {
      const previous: { token?: string | null } = {};
      const saved = await commit(
        ++generation,
        async () => {
          previous.token = await tokens.read();
          await tokens.clear();
        },
        signedOut,
      );
      if (!saved || !previous.token) return;
      await revokeSession(previous.token);
    },

    refreshAfterUnauthorized: (rejectedToken) => {
      if (accountScope !== generation) return Promise.resolve(null);
      if (state.accessToken !== null && state.accessToken !== rejectedToken) {
        // A refresh already completed after this request was sent.
        return Promise.resolve(state.accessToken);
      }
      const expected = generation;
      if (inflightRefresh?.generation === expected) return inflightRefresh.promise;
      const promise = runRefresh(expected).finally(() => {
        if (inflightRefresh?.generation === expected) inflightRefresh = null;
      });
      inflightRefresh = { generation: expected, promise };
      return promise;
    },
  };
}
