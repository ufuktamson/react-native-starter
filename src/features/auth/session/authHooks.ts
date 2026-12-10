import { AxiosHeaders } from 'axios';

import type { HttpHooks } from '@/core/http';
import { AppError } from '@/core/errors';

import { AUTH_ERROR_CODES } from '../api/types';
import type { SessionManager } from './sessionManager';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Set on the single retry after a refresh, so a second 401 is not retried again. */
    authRetried?: boolean;
    /** Local account identity attached by the private client on first send. */
    authScope?: number | null;
  }
}

function bearerToken(headers: AxiosHeaders): string | null {
  const value = headers.get('Authorization');
  return typeof value === 'string' && value.startsWith('Bearer ') ? value.slice(7) : null;
}

/**
 * HTTP hooks that attach the access token and implement the retry boundary of the reference
 * auth API: only `401 ACCESS_TOKEN_INVALID` triggers a refresh, and the original request is
 * retried at most once, only after the refresh succeeded.
 */
export function createAuthHooks(session: SessionManager): HttpHooks {
  return {
    onRequest(config) {
      const scope = session.getAccountScope();
      if (config.authScope !== undefined && config.authScope !== scope) {
        throw new AppError({
          kind: 'cancelled',
          message: 'The account changed before the request',
        });
      }
      config.authScope = scope;
      const token = session.getAccessToken();
      if (token !== null && !config.headers.has('Authorization')) {
        config.headers.set('Authorization', `Bearer ${token}`);
      }
      return config;
    },

    async onResponseError(error, retry) {
      const { config, response } = error;
      const code = (response?.data as { code?: unknown } | undefined)?.code;
      if (!config) throw error;
      if (
        config.authScope !== session.getAccountScope() ||
        config.authRetried === true ||
        response?.status !== 401 ||
        code !== AUTH_ERROR_CODES.accessTokenInvalid
      ) {
        throw error;
      }
      const rejected = bearerToken(config.headers);
      if (rejected === null) throw error;

      const fresh = await session.refreshAfterUnauthorized(rejected);
      if (fresh === null || config.authScope !== session.getAccountScope()) throw error;

      // Copy: the failed request's config must not change (AxiosHeaders.from reuses instances).
      const headers = new AxiosHeaders(config.headers.toJSON());
      headers.set('Authorization', `Bearer ${fresh}`);
      return retry({ ...config, headers, authRetried: true });
    },
  };
}
