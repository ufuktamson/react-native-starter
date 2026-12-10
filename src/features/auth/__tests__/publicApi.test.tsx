import { act, screen } from '@testing-library/react-native';
import { useQuery } from '@tanstack/react-query';
import { Text } from 'react-native';

import { createHttpClient } from '@/core/http';
import { AuthProvider, useAccountQueryKey, useAuthenticatedHttp } from '@/features/auth';
import { attachFakeServer, problem, type FakeResponse } from '@/test-utils/fakeServer';
import { renderWithProviders } from '@/test-utils/render';

import { createAuthHooks } from '../session/authHooks';
import { createSessionManager } from '../session/sessionManager';
import { deferred, fakeAuthApi, memoryTokenStorage, tokenPair } from '../test-utils/fakeAuthApi';

// A consumer uses only the public module exports, as a real feature would.
function useInvoiceQuery(resource: string) {
  const http = useAuthenticatedHttp();
  const queryKey = useAccountQueryKey('invoices', resource);
  return useQuery({
    queryKey,
    enabled: queryKey[1] !== null,
    queryFn: async ({ signal }) =>
      (await http.get<string>(`/invoices/${resource}`, { signal })).data,
  });
}

function InvoiceFeature() {
  const invoices = useInvoiceQuery('list');
  const details = useInvoiceQuery('details');
  return (
    <>
      <Text>{invoices.data}</Text>
      <Text>{details.data}</Text>
    </>
  );
}

it('evicts a feature cache and cancels its pending request when the account switches', async () => {
  const api = fakeAuthApi();
  api.refreshSession.mockResolvedValueOnce(tokenPair('first'));
  api.createSession.mockResolvedValueOnce(tokenPair('second'));
  const session = createSessionManager({ api, tokens: memoryTokenStorage('refresh-first') });
  const http = createHttpClient({ baseURL: 'https://api.test', hooks: createAuthHooks(session) });
  const pending = deferred<FakeResponse>();
  const requestStarted = deferred<boolean>();
  const aborted = jest.fn();

  attachFakeServer(http, (config) => {
    const bearer = config.headers.get('Authorization');
    if (bearer === 'Bearer access-first') {
      if (config.url === '/invoices/list') return { status: 200, data: 'First account invoices' };
      config.signal?.addEventListener?.('abort', aborted);
      requestStarted.resolve(true);
      return pending.promise;
    }
    if (bearer === 'Bearer access-second') {
      return {
        status: 200,
        data:
          config.url === '/invoices/list' ? 'Second account invoices' : 'Second account details',
      };
    }
    return problem(401, 'ACCESS_TOKEN_INVALID');
  });
  const { queryClient } = await renderWithProviders(
    <AuthProvider services={{ api, session, http }}>
      <InvoiceFeature />
    </AuthProvider>,
  );

  expect(await screen.findByText('First account invoices')).toBeOnTheScreen();
  await requestStarted.promise;
  const previousScope = session.getAccountScope();
  const previousQueries = queryClient
    .getQueryCache()
    .findAll({
      predicate: ({ queryKey }) => queryKey[1] === previousScope && queryKey[2] === 'invoices',
    })
    .map(({ queryKey }) => queryKey);
  expect(previousQueries).toHaveLength(2);
  queryClient.setQueryData(['public'], 'keep');

  await act(() => session.signIn({ email: 'second@example.com', password: 'test-only' }));
  expect(await screen.findByText('Second account invoices')).toBeOnTheScreen();
  expect(await screen.findByText('Second account details')).toBeOnTheScreen();
  expect(aborted).toHaveBeenCalledTimes(1);

  await act(async () => {
    pending.resolve({ status: 200, data: 'Late first account details' });
    await pending.promise;
  });
  expect(screen.queryByText('First account invoices')).toBeNull();
  expect(screen.queryByText('Late first account details')).toBeNull();
  expect(previousQueries.map((key) => queryClient.getQueryState(key))).toEqual([
    undefined,
    undefined,
  ]);
  expect(queryClient.getQueryData(['public'])).toBe('keep');
});
