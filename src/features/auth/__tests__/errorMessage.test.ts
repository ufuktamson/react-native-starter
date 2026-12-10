import { AppError } from '@/core/errors';
import { createTestI18n } from '@/test-utils/render';

import { authErrorMessage } from '../errorMessage';

const t = createTestI18n('en').getFixedT<['auth', 'common']>('en', ['auth', 'common']);
const message = (options: ConstructorParameters<typeof AppError>[0]) =>
  authErrorMessage(new AppError(options), t);

describe('authErrorMessage', () => {
  it.each([
    [{ kind: 'http', status: 401, code: 'INVALID_CREDENTIALS' }, 'Email or password is incorrect.'],
    [
      { kind: 'http', status: 409, code: 'EMAIL_TAKEN' },
      'An account with this email already exists.',
    ],
    [
      { kind: 'http', status: 429, code: 'RATE_LIMITED' },
      'Too many attempts. Wait a moment and try again.',
    ],
    [{ kind: 'http', status: 404 }, 'Registration is not available on this server.'],
    [{ kind: 'network' }, 'The server could not be reached. Check your connection and try again.'],
    [{ kind: 'timeout' }, 'The server took too long to respond. Try again.'],
    [{ kind: 'http', status: 500, code: 'INTERNAL_ERROR' }, 'Something went wrong. Try again.'],
  ] as const)('maps %o', (options, expected) => {
    expect(message({ ...options, message: 'x' })).toBe(expected);
  });

  it('handles errors that are not AppErrors', () => {
    expect(authErrorMessage(new Error('boom'), t)).toBe('Something went wrong. Try again.');
  });
});
