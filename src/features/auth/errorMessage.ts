import type { TFunction } from 'i18next';

import { toAppError } from '@/core/errors';

import { AUTH_ERROR_CODES } from './api/types';

/** Maps an auth failure to a translated, user-facing message. */
export function authErrorMessage(error: unknown, t: TFunction<['auth', 'common']>): string {
  const appError = toAppError(error);
  switch (appError.code) {
    case AUTH_ERROR_CODES.invalidCredentials:
      return t('auth:errors.invalidCredentials');
    case AUTH_ERROR_CODES.emailTaken:
      return t('auth:errors.emailTaken');
    case AUTH_ERROR_CODES.rateLimited:
      return t('common:errors.rateLimited');
    default:
      break;
  }
  if (appError.kind === 'network') return t('common:errors.network');
  if (appError.kind === 'timeout') return t('common:errors.timeout');
  if (appError.status === 404) return t('auth:errors.registrationUnavailable');
  return t('common:errors.unknown');
}
