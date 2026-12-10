import type { AxiosInstance } from 'axios';

import {
  AUTH_OPERATIONS,
  type CreateSessionRequest,
  type CurrentUser,
  type RegisterUserRequest,
  type TokenPair,
} from './types';

const ops = AUTH_OPERATIONS;

/** Session endpoints. They take no bearer token, so they use a client without auth hooks. */
export function createAuthApi(publicHttp: AxiosInstance) {
  return {
    async createSession(body: CreateSessionRequest): Promise<TokenPair> {
      const response = await publicHttp.post<TokenPair>(ops.createSession.path, body);
      return response.data;
    },
    async refreshSession(refreshToken: string): Promise<TokenPair> {
      const response = await publicHttp.post<TokenPair>(ops.refreshSession.path, { refreshToken });
      return response.data;
    },
    async revokeSession(refreshToken: string): Promise<void> {
      await publicHttp.post(ops.revokeSession.path, { refreshToken });
    },
    async registerUser(body: RegisterUserRequest): Promise<CurrentUser> {
      const response = await publicHttp.post<CurrentUser>(ops.registerUser.path, body);
      return response.data;
    },
  };
}

export type AuthApi = ReturnType<typeof createAuthApi>;

/** Requests that need the signed-in user's access token use the authenticated client. */
export async function getCurrentUser(
  http: AxiosInstance,
  signal?: AbortSignal,
): Promise<CurrentUser> {
  const response = await http.get<CurrentUser>(
    ops.getCurrentUser.path,
    signal ? { signal } : undefined,
  );
  return response.data;
}
