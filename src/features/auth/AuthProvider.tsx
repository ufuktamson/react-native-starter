import { useQueryClient } from '@tanstack/react-query';
import type { AxiosInstance } from 'axios';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { createHttpClient } from '@/core/http';

import { createAuthApi, type AuthApi } from './api/authApi';
import { getAuthConfig } from './config';
import { createAuthHooks } from './session/authHooks';
import { createSecureRefreshTokenStorage } from './session/refreshTokenStorage';
import { createSessionManager, type SessionManager } from './session/sessionManager';

export interface AuthServices {
  session: SessionManager;
  api: AuthApi;
  /** Authenticated client for API calls that need the signed-in user. */
  http: AxiosInstance;
}

export const AUTH_QUERY_KEY = ['auth'] as const;

const AuthContext = createContext<AuthServices | null>(null);

export function createAuthServices(apiUrl: string): AuthServices {
  const publicHttp = createHttpClient({ baseURL: apiUrl });
  const api = createAuthApi(publicHttp);
  const session = createSessionManager({ api, tokens: createSecureRefreshTokenStorage() });
  const http = createHttpClient({ baseURL: apiUrl, hooks: createAuthHooks(session) });
  return { session, api, http };
}

interface Props {
  children: ReactNode;
  /** Injected in tests; created from the validated auth configuration otherwise. */
  services?: AuthServices;
}

export function AuthProvider({ children, services: injected }: Props) {
  const [services] = useState(() => injected ?? createAuthServices(getAuthConfig().apiUrl));
  const queryClient = useQueryClient();

  useEffect(() => {
    void services.session.restore();
    // Drop cached user data whenever the session ends.
    return services.session.subscribe(() => {
      if (services.session.getState().status === 'signedOut') {
        queryClient.removeQueries({ queryKey: AUTH_QUERY_KEY });
      }
    });
  }, [services, queryClient]);

  return <AuthContext value={services}>{children}</AuthContext>;
}

export function useAuthServices(): AuthServices {
  const services = useContext(AuthContext);
  if (!services) throw new Error('useAuthServices must be used inside <AuthProvider>');
  return services;
}
