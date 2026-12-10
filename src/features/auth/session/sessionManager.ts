import { logger, toAppError } from '@/core/errors';

import type { AuthApi } from '../api/authApi';
import { AUTH_ERROR_CODES, type CreateSessionRequest } from '../api/types';
import type { RefreshTokenStorage } from './refreshTokenStorage';

/**
 * - `restoring`: reading the stored session at startup
 * - `unavailable`: a stored session exists but the server could not be reached to resume it
 */
export type SessionStatus = 'restoring' | 'signedOut' | 'signedIn' | 'unavailable';

export interface SessionState {
  status: SessionStatus;
  /** Kept in memory only; the refresh token lives in secure storage. */
  accessToken: string | null;
}

export interface SessionManager {
  getState: () => SessionState;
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
  let inflightRefresh: Promise<string | null> | null = null;
  const listeners = new Set<() => void>();

  const setState = (next: SessionState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const endSession = async () => {
    await tokens.clear();
    setState({ status: 'signedOut', accessToken: null });
  };

  const refreshWith = async (refreshToken: string, mayRetrySuperseded: boolean) => {
    try {
      const pair = await api.refreshSession(refreshToken);
      // Persist the rotated refresh token before using the new access token.
      await tokens.write(pair.refreshToken);
      setState({ status: 'signedIn', accessToken: pair.accessToken });
      return pair.accessToken;
    } catch (error) {
      const appError = toAppError(error);
      if (appError.code === AUTH_ERROR_CODES.refreshTokenSuperseded && mayRetrySuperseded) {
        // Another refresh rotated the token in the meantime; use the stored one if it changed.
        const latest = await tokens.read();
        if (latest !== null && latest !== refreshToken) return refreshWith(latest, false);
      }
      if (appError.status === 401) {
        // INVALID, REUSED (family revoked) or SUPERSEDED without a newer token: start over.
        logger.info('Session ended by the server', { code: appError.code });
        await endSession();
        return null;
      }
      throw appError;
    }
  };

  const runRefresh = async () => {
    const stored = await tokens.read();
    if (stored === null) {
      await endSession();
      return null;
    }
    return refreshWith(stored, true);
  };

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getAccessToken: () => state.accessToken,

    restore: async () => {
      setState({ status: 'restoring', accessToken: null });
      try {
        const stored = await tokens.read();
        if (stored === null) {
          setState({ status: 'signedOut', accessToken: null });
          return;
        }
        await refreshWith(stored, true);
      } catch (error) {
        logger.warn('Could not resume the session', { reason: toAppError(error).kind });
        setState({ status: 'unavailable', accessToken: null });
      }
    },

    signIn: async (credentials) => {
      const pair = await api.createSession(credentials);
      await tokens.write(pair.refreshToken);
      setState({ status: 'signedIn', accessToken: pair.accessToken });
    },

    signOut: async () => {
      const refreshToken = await tokens.read();
      await endSession();
      if (refreshToken === null) return;
      try {
        await api.revokeSession(refreshToken);
      } catch (error) {
        // Local sign-out already happened; the token family expires on its own.
        logger.warn('Could not revoke the session on the server', {
          reason: toAppError(error).kind,
        });
      }
    },

    refreshAfterUnauthorized: (rejectedToken) => {
      if (state.accessToken !== null && state.accessToken !== rejectedToken) {
        // A refresh already completed after this request was sent.
        return Promise.resolve(state.accessToken);
      }
      inflightRefresh ??= runRefresh().finally(() => {
        inflightRefresh = null;
      });
      return inflightRefresh;
    },
  };
}
