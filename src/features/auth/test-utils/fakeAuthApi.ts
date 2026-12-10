import * as SecureStore from 'expo-secure-store';

import { AppError } from '@/core/errors';

import type { AuthApi } from '../api/authApi';
import type {
  CreateSessionRequest,
  CurrentUser,
  RegisterUserRequest,
  TokenPair,
} from '../api/types';
import type { RefreshTokenStorage } from '../session/refreshTokenStorage';

let counter = 0;

export function tokenPair(label = `t${++counter}`): TokenPair {
  return {
    accessToken: `access-${label}`,
    accessTokenExpiresAt: '2030-01-01T00:15:00.000Z',
    refreshToken: `refresh-${label}`,
    refreshTokenExpiresAt: '2030-01-31T00:00:00.000Z',
    tokenType: 'Bearer',
  };
}

export function authError(status: number, code: string): AppError {
  return new AppError({ kind: 'http', status, code, message: code });
}

export function memoryTokenStorage(initial: string | null = null) {
  let value = initial;
  const storage: RefreshTokenStorage & { current: () => string | null } = {
    read: () => Promise.resolve(value),
    write: (token) => {
      value = token;
      return Promise.resolve();
    },
    clear: () => {
      value = null;
      return Promise.resolve();
    },
    current: () => value,
  };
  return storage;
}

/** A promise that the test resolves or rejects, to control response timing. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Auth API double: every operation succeeds unless a test overrides it with mock* methods. */
export function fakeAuthApi(): jest.Mocked<AuthApi> {
  return {
    createSession: jest.fn((_body: CreateSessionRequest) => Promise.resolve(tokenPair())),
    refreshSession: jest.fn((_refreshToken: string) => Promise.resolve(tokenPair())),
    revokeSession: jest.fn((_refreshToken: string) => Promise.resolve()),
    registerUser: jest.fn((_body: RegisterUserRequest) =>
      Promise.resolve<CurrentUser>({
        id: 'u1',
        email: 'a@b.co',
        displayName: 'Ada',
        roles: ['user'],
      }),
    ),
  };
}

interface SecureStoreMock {
  __store: Map<string, string>;
}

/** Direct access to the in-memory secure store that replaces the native keystore (jest.setup.ts). */
export function secureStoreContents(): Map<string, string> {
  return (SecureStore as unknown as SecureStoreMock).__store;
}
