import { onlineManager, useQueryClient } from '@tanstack/react-query';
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

function createAuthServices(apiUrl: string): AuthServices {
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
    const { session } = services;
    let previousScope = session.getAccountScope();
    const detachSession = session.subscribe(() => {
      const nextScope = session.getAccountScope();
      if (previousScope !== null && previousScope !== nextScope) {
        // Removal cancels in-flight reads for the previous account as well as clearing data.
        queryClient.removeQueries({ queryKey: [...AUTH_QUERY_KEY, previousScope] });
      }
      previousScope = nextScope;
    });
    const detachNetwork = onlineManager.subscribe((online) => {
      if (online && session.getState().status === 'unavailable') void session.restore();
    });
    void session.restore();
    return () => {
      detachNetwork();
      detachSession();
      if (previousScope !== null) {
        queryClient.removeQueries({ queryKey: [...AUTH_QUERY_KEY, previousScope] });
      }
    };
  }, [services, queryClient]);

  return <AuthContext value={services}>{children}</AuthContext>;
}

export function useAuthServices(): AuthServices {
  const services = useContext(AuthContext);
  if (!services) throw new Error('useAuthServices must be used inside <AuthProvider>');
  return services;
}
