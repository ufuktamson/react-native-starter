/**
 * @jest-environment node
 */
/// <reference types="node" />
// The real auth client (Axios, hooks, session manager) against the real stub server
// (scripts/auth-stub-server.mjs) over HTTP. Only secure storage is replaced.
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

import { createHttpClient } from '@/core/http';
import { memoryTokenStorage } from '../test-utils/fakeAuthApi';

import { createAuthApi, getCurrentUser } from '../api/authApi';
import { createAuthHooks } from '../session/authHooks';
import { createSessionManager } from '../session/sessionManager';

const PORT = 4900 + Math.floor(Math.random() * 90);
const BASE_URL = `http://127.0.0.1:${PORT}`;
let stub: ChildProcess;

beforeAll(async () => {
  stub = spawn(
    process.execPath,
    [path.join(__dirname, '../../../../scripts/auth-stub-server.mjs')],
    {
      env: { ...process.env, AUTH_STUB_PORT: String(PORT), ACCESS_TOKEN_TTL_SECONDS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  await new Promise<void>((resolve, reject) => {
    stub.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('listening')) resolve();
    });
    stub.on('exit', (code) => {
      reject(new Error(`stub exited with ${String(code)}`));
    });
  });
});

afterAll(() => {
  stub.kill();
});

beforeEach(() => {
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

function client() {
  const tokens = memoryTokenStorage();
  const api = createAuthApi(createHttpClient({ baseURL: BASE_URL }));
  const session = createSessionManager({ api, tokens });
  const http = createHttpClient({ baseURL: BASE_URL, hooks: createAuthHooks(session) });
  return { tokens, session, http };
}

const credentials = { email: 'demo@example.com', password: 'demo-password' };

describe('auth client against the stub server', () => {
  it('signs in and reads the current user', async () => {
    const { session, http } = client();
    await session.signIn(credentials);

    await expect(getCurrentUser(http)).resolves.toMatchObject({ email: 'demo@example.com' });
  });

  it('reports invalid credentials with the contract code', async () => {
    const { session } = client();
    await expect(session.signIn({ ...credentials, password: 'wrong' })).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('recovers concurrent requests after the access token expires with one refresh', async () => {
    const { session, http, tokens } = client();
    await session.signIn(credentials);
    const firstRefreshToken = tokens.current();
    await new Promise((resolve) => setTimeout(resolve, 1_100)); // access token TTL is 1 s

    const users = await Promise.all([
      getCurrentUser(http),
      getCurrentUser(http),
      getCurrentUser(http),
    ]);

    expect(users.map((user) => user.email)).toEqual(Array(3).fill('demo@example.com'));
    // Exactly one rotation: the stored token changed once and the old one is now superseded.
    expect(tokens.current()).not.toBe(firstRefreshToken);
    const api = createAuthApi(createHttpClient({ baseURL: BASE_URL }));
    await expect(api.refreshSession(firstRefreshToken ?? '')).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_SUPERSEDED',
    });
  });

  it('signs out by revoking the token family', async () => {
    const { session, tokens } = client();
    await session.signIn(credentials);
    const refreshToken = tokens.current() ?? '';

    await session.signOut();

    const api = createAuthApi(createHttpClient({ baseURL: BASE_URL }));
    await expect(api.refreshSession(refreshToken)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_INVALID',
    });
    expect(session.getState().status).toBe('signedOut');
  });
});
