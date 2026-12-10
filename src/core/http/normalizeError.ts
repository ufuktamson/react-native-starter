import { isAxiosError, isCancel } from 'axios';

import { AppError, type FieldError } from '@/core/errors';

/** RFC 9457 Problem Details as returned by the Tamson API starters. */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  requestId?: string;
  errors?: FieldError[];
}

function asProblemDetails(data: unknown): ProblemDetails | undefined {
  if (data === null || typeof data !== 'object') return undefined;
  return data;
}

function headerValue(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/** Converts any HTTP-layer failure into an AppError. */
export function normalizeHttpError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (isCancel(error)) {
    return new AppError({ kind: 'cancelled', message: 'Request was cancelled', cause: error });
  }

  if (!isAxiosError(error)) {
    const message = error instanceof Error ? error.message : 'Unexpected error';
    return new AppError({ kind: 'unknown', message, cause: error });
  }

  const sentRequestId = headerValue(error.config?.headers.get('x-request-id'));

  if (error.response) {
    const problem = asProblemDetails(error.response.data);
    const responseHeaders = error.response.headers as Record<string, unknown>;
    return new AppError({
      kind: 'http',
      status: error.response.status,
      code: problem?.code,
      message:
        problem?.detail ?? problem?.title ?? `Request failed with status ${error.response.status}`,
      requestId:
        problem?.requestId ?? headerValue(responseHeaders['x-request-id']) ?? sentRequestId,
      fieldErrors: Array.isArray(problem?.errors) ? problem.errors : undefined,
      cause: error,
    });
  }

  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return new AppError({
      kind: 'timeout',
      message: 'The server did not respond in time',
      requestId: sentRequestId,
      cause: error,
    });
  }

  return new AppError({
    kind: 'network',
    message: 'The server could not be reached',
    requestId: sentRequestId,
    cause: error,
  });
}
