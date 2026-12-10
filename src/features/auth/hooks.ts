import { useMutation, useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import { getCurrentUser } from './api/authApi';
import type { CreateSessionRequest, RegisterUserRequest } from './api/types';
import { AUTH_QUERY_KEY, useAuthServices } from './AuthProvider';
import { useRegistrationStore } from './registration';
import type { SessionStatus } from './session/sessionManager';
import { isAppError } from '@/core/errors';

export function useSessionStatus(): SessionStatus {
  const { session } = useAuthServices();
  return useSyncExternalStore(session.subscribe, () => session.getState().status);
}

/** Navigation group conditions (React Navigation static API). */
export const useIsSignedIn = () => useSessionStatus() === 'signedIn';
export const useIsSignedOut = () => useSessionStatus() === 'signedOut';

/** The configured API client, with session headers and the existing refresh boundary. */
export function useAuthenticatedHttp() {
  return useAuthServices().http;
}

/** Prefix feature queries with the active account scope. A null scope means no active account. */
export function useAccountQueryKey<const Parts extends readonly unknown[]>(...parts: Parts) {
  const { session } = useAuthServices();
  const scope = useSyncExternalStore(session.subscribe, session.getAccountScope);
  return [...AUTH_QUERY_KEY, scope, ...parts] as const;
}

export function useCurrentUser() {
  const http = useAuthenticatedHttp();
  const queryKey = useAccountQueryKey('me');
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => getCurrentUser(http, signal),
    enabled: queryKey[1] !== null,
  });
}

export function useSignIn() {
  const { session } = useAuthServices();
  return useMutation({
    mutationFn: (credentials: CreateSessionRequest) => session.signIn(credentials),
  });
}

export function useSignOut() {
  const { session } = useAuthServices();
  return useMutation({ mutationFn: () => session.signOut() });
}

export function useRestoreSession() {
  const { session } = useAuthServices();
  return useMutation({ mutationFn: () => session.restore() });
}

/** Registers, then signs in with the same credentials. */
export function useRegister() {
  const { api, session } = useAuthServices();
  const markUnavailable = useRegistrationStore((state) => state.markUnavailable);
  return useMutation({
    mutationFn: async (input: RegisterUserRequest) => {
      await api.registerUser(input);
      await session.signIn({ email: input.email, password: input.password });
    },
    onError: (error) => {
      if (isAppError(error) && error.status === 404) markUnavailable();
    },
  });
}
