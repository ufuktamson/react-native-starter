import { QueryClient } from '@tanstack/react-query';

import { isAppError } from '@/core/errors';

const MAX_RETRIES = 2;

/** Retries transient failures only: never 4xx responses, never more than twice. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (isAppError(error) && (error.isClientError || error.kind === 'cancelled')) return false;
  return failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetryQuery, staleTime: 30_000 },
      // Mutations are not idempotent in general; never retry them automatically.
      mutations: { retry: false },
    },
  });
}
