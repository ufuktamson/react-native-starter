import { createHttpClient } from '@/core/http';
import { attachFakeServer, problem } from '@/test-utils/fakeServer';
import { tokenPair } from '../test-utils/fakeAuthApi';

import { createAuthApi } from '../api/authApi';

const user = { id: 'u1', email: 'ada@example.com', displayName: 'Ada', roles: [] };

function setup() {
  const http = createHttpClient({ baseURL: 'https://api.test' });
  const server = attachFakeServer(http, (config) => {
    switch (`${config.method} ${config.url}`) {
      case 'post /v1/auth/sessions':
        return { status: 201, data: tokenPair('created') };
      case 'post /v1/auth/sessions/refresh':
        return { status: 200, data: tokenPair('rotated') };
      case 'post /v1/auth/sessions/revoke':
        return { status: 204 };
      case 'post /v1/users':
        return { status: 201, data: user };
      default:
        return problem(404, 'NOT_FOUND');
    }
  });
  const sent = (index: number) => {
    const request = server.requests[index];
    return {
      method: request?.method,
      url: request?.url,
      body: JSON.parse(String(request?.data)) as unknown,
    };
  };
  return { api: createAuthApi(http), sent };
}

describe('createAuthApi', () => {
  it('sends each operation to the contract path with the contract body', async () => {
    const { api, sent } = setup();

    await expect(api.createSession({ email: 'a@b.co', password: 'pw' })).resolves.toMatchObject({
      accessToken: 'access-created',
    });
    await expect(api.refreshSession('r1')).resolves.toMatchObject({
      refreshToken: 'refresh-rotated',
    });
    await expect(api.revokeSession('r2')).resolves.toBeUndefined();
    await expect(
      api.registerUser({ email: 'a@b.co', password: 'password1', displayName: 'Ada' }),
    ).resolves.toEqual(user);

    expect([sent(0), sent(1), sent(2), sent(3)]).toEqual([
      { method: 'post', url: '/v1/auth/sessions', body: { email: 'a@b.co', password: 'pw' } },
      { method: 'post', url: '/v1/auth/sessions/refresh', body: { refreshToken: 'r1' } },
      { method: 'post', url: '/v1/auth/sessions/revoke', body: { refreshToken: 'r2' } },
      {
        method: 'post',
        url: '/v1/users',
        body: { email: 'a@b.co', password: 'password1', displayName: 'Ada' },
      },
    ]);
  });
});
