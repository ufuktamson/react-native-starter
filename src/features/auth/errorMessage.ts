import type { TFunction } from 'i18next';

import { toAppError } from '@/core/errors';

import { AUTH_ERROR_CODES } from './api/types';
import type { RegisterValues, ValidationMessageKey } from './schemas';

/** Maps an auth failure to a translated, user-facing message. */
export function authErrorMessage(error: unknown, t: TFunction<['auth', 'common']>): string {
  const appError = toAppError(error);
  switch (appError.code) {
    case AUTH_ERROR_CODES.invalidCredentials:
      return t('auth:errors.invalidCredentials');
    case AUTH_ERROR_CODES.emailTaken:
      return t('auth:errors.emailTaken');
    case AUTH_ERROR_CODES.validation:
      return t('auth:errors.registrationInvalid');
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

/** Maps only known fields to local copy. Server messages are kept out of the UI. */
export function registrationFieldErrors(error: unknown) {
  const problem = toAppError(error);
  const fields: Partial<Record<keyof RegisterValues, ValidationMessageKey>> = {};
  if (problem.code !== AUTH_ERROR_CODES.validation) return fields;

  for (const { field, code } of problem.fieldErrors) {
    if (field === 'password') {
      switch (code) {
        case 'minLength':
          fields.password = 'validation.passwordTooShort';
          break;
        case 'maxLength':
          fields.password = 'validation.passwordTooLong';
          break;
        case 'commonPassword':
          fields.password = 'validation.passwordCommon';
          break;
        default:
          fields.password = 'validation.passwordRejected';
      }
    } else if (field === 'email') fields.email = 'validation.emailInvalid';
    else if (field === 'displayName')
      fields.displayName =
        code === 'maxLength' ? 'validation.displayNameTooLong' : 'validation.displayNameRequired';
  }
  return fields;
}
