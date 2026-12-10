export type AppErrorKind = 'http' | 'network' | 'timeout' | 'cancelled' | 'config' | 'unknown';

export interface AppErrorOptions {
  kind: AppErrorKind;
  message: string;
  status?: number | undefined;
  code?: string | undefined;
  requestId?: string | undefined;
  fieldErrors?: readonly FieldError[] | undefined;
  cause?: unknown;
}

export interface FieldError {
  field: string;
  code: string;
  message: string;
}

/**
 * The single error type features handle. HTTP failures are normalized into it in core/http,
 * so features never inspect Axios errors. `code` is the stable server code (Problem Details).
 */
export class AppError extends Error {
  override readonly name = 'AppError';
  readonly kind: AppErrorKind;
  readonly status: number | undefined;
  readonly code: string | undefined;
  readonly requestId: string | undefined;
  readonly fieldErrors: readonly FieldError[];

  constructor(options: AppErrorOptions) {
    super(options.message, { cause: options.cause });
    this.kind = options.kind;
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.fieldErrors = options.fieldErrors ?? [];
  }

  /** 4xx responses describe a problem with the request itself; retrying will not help. */
  get isClientError(): boolean {
    return this.status !== undefined && this.status >= 400 && this.status < 500;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/** Wraps anything thrown into an AppError without losing the original. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const message = error instanceof Error ? error.message : 'Unexpected error';
  return new AppError({ kind: 'unknown', message, cause: error });
}
