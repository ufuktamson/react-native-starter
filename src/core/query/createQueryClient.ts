import { QueryClient } from '@tanstack/react-query';

import { isAppError } from '@/core/errors';

const MAX_RETRIES = 2;

/** Retries transient failures only: never 4xx responses, never more than twice. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES || !isAppError(error)) return false;
  if (error.kind === 'network' || error.kind === 'timeout') return true;
  return (
    error.kind === 'http' &&
    error.status !== undefined &&
    error.status >= 500 &&
    error.status < 600 &&
    error.status !== 501 &&
    error.status !== 505
  );
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetryQuery, staleTime: 30_000, refetchOnReconnect: true },
      // Do not queue writes for later replay or retry. Local operations such as sign-out
      // must still execute offline; network writes can fail and the user can retry.
      mutations: { retry: false, networkMode: 'always' },
    },
  });
}
