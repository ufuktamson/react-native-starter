import { toAppError, type AppError } from './AppError';
import { logger, type LogContext } from './logger';

export type ErrorReporter = (error: AppError, context: LogContext) => void;

let reporter: ErrorReporter | undefined;

/**
 * Hook point for a crash-reporting vendor. Core ships none; a project calls this once in
 * src/app with its own adapter.
 */
export function setErrorReporter(next: ErrorReporter | undefined): void {
  reporter = next;
}

export function reportError(error: unknown, context: LogContext = {}): void {
  const appError = toAppError(error);
  logger.error(appError.message, {
    ...context,
    kind: appError.kind,
    code: appError.code,
    status: appError.status,
    requestId: appError.requestId,
  });
  try {
    reporter?.(appError, context);
  } catch (reporterError) {
    logger.warn('Error reporter failed', { reason: String(reporterError) });
  }
}
