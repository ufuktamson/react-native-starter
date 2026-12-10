import { appConfig } from '@/core/config';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogContext = Record<string, unknown>;

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSITIVE_KEY =
  /^(authorization|cookie|set-cookie|password|refreshtoken|accesstoken|token|secret)$/i;
const REDACTED = '[REDACTED]';

/** Replaces values of sensitive keys at any depth. Central, so call sites cannot forget. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    result[key] = SENSITIVE_KEY.test(key) ? REDACTED : redact(entry, depth + 1);
  }
  return result;
}

export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
}

export function createLogger(minLevel: LogLevel): Logger {
  const write = (level: LogLevel, message: string, context?: LogContext) => {
    if (LEVELS[level] < LEVELS[minLevel]) return;
    const args: unknown[] = context ? [message, redact(context)] : [message];
    // Console is the only sink in core; a reporter can be attached with setErrorReporter.
    console[level](...args);
  };
  return {
    debug: (message, context) => {
      write('debug', message, context);
    },
    info: (message, context) => {
      write('info', message, context);
    },
    warn: (message, context) => {
      write('warn', message, context);
    },
    error: (message, context) => {
      write('error', message, context);
    },
  };
}

/** Development logs everything; preview and production builds keep only warnings and errors. */
export const logger = createLogger(appConfig.appEnv === 'development' ? 'debug' : 'warn');
