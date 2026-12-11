/**
 * @jest-environment node
 */
/// <reference types="node" />
// The real auth client (Axios, hooks, session manager) against a real API that implements
// contracts/openapi.json, such as the NestJS starter. Only secure storage is replaced. Run with
// `npm run test:live` and AUTH_LIVE_API_URL; see docs/modules/auth.md.
import { execFileSync } from 'node:child_process';

import { createHttpClient } from '@/core/http';
import { toAppError } from '@/core/errors';
import { memoryTokenStorage } from '../test-utils/fakeAuthApi';

import { createAuthApi, getCurrentUser } from '../api/authApi';
import { registrationFieldErrors } from '../errorMessage';
import en from '../i18n/en.json';
import tr from '../i18n/tr.json';
import { createAuthHooks } from '../session/authHooks';
import { createSessionManager } from '../session/sessionManager';

const BASE_URL = process.env.AUTH_LIVE_API_URL ?? '';
if (BASE_URL === '') throw new Error('Set AUTH_LIVE_API_URL to the base URL of the auth API.');
const TTL_SECONDS = Number(process.env.LIVE_ACCESS_TOKEN_TTL_SECONDS ?? 0);
const PASSWORD = 'violet anchor maple orbit';
const shared = {
  email: process.env.LIVE_SHARED_EMAIL ?? '',
  password: process.env.LIVE_SHARED_PASSWORD ?? '',
  displayName: process.env.LIVE_SHARED_DISPLAY_NAME ?? '',
};
const mobile = {
  email: process.env.LIVE_MOBILE_EMAIL ?? '',
  password: process.env.LIVE_MOBILE_PASSWORD ?? '',
};

let addressCounter = 0;
/**
 * One device. Each test client reports its own address, as a trusted proxy in front of the API
 * would, so the API's per-client rate limits do not leak between tests.
 */
function client() {
  addressCounter += 1;
  const headers = { 'X-Forwarded-For': `203.0.113.${String(addressCounter)}` };
  const tokens = memoryTokenStorage();
  const publicHttp = createHttpClient({ baseURL: BASE_URL });
  publicHttp.defaults.headers.common = { ...publicHttp.defaults.headers.common, ...headers };
  const api = createAuthApi(publicHttp);
  const session = createSessionManager({ api, tokens });
  const http = createHttpClient({ baseURL: BASE_URL, hooks: createAuthHooks(session) });
  http.defaults.headers.common = { ...http.defaults.headers.common, ...headers };
  return { tokens, api, session, http };
}

const uniqueEmail = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@example.com`;

/** Sign-in sends only the credentials; the API rejects unknown fields such as displayName. */
const credentials = ({ email, password }: { email: string; password: string }) => ({
  email,
  password,
});

const lookup = (messages: object, key: string) =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], messages);

beforeEach(() => {
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('auth client against the live API', () => {
  it('signs in with the account registered on the web and reads it', async () => {
    if (shared.email === '') throw new Error('Set LIVE_SHARED_EMAIL and LIVE_SHARED_PASSWORD.');
    const { session, http } = client();
    await session.signIn(credentials(shared));
    await expect(getCurrentUser(http)).resolves.toMatchObject({
      email: shared.email,
      displayName: shared.displayName,
    });
  });

  it('registers the mobile account and translates server-side password errors', async () => {
    if (mobile.email === '') throw new Error('Set LIVE_MOBILE_EMAIL and LIVE_MOBILE_PASSWORD.');
    const { api } = client();
    const account = { email: mobile.email, displayName: 'Mobile Account' };

    const common = await api
      .registerUser({ ...account, password: 'password1234' })
      .catch((error: unknown) => error);
    expect(toAppError(common)).toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });
    const commonKey = registrationFieldErrors(common).password ?? '';
    expect(commonKey).toBe('validation.passwordCommon');
    expect(lookup(en, commonKey)).toBe('Choose a less common password.');
    expect(lookup(tr, commonKey)).toBe('Daha az kullanılan bir parola seçin.');

    // The server enforces the minimum too, even if a client skipped its own check.
    const short = await api
      .registerUser({ ...account, password: 'eleven char' })
      .catch((error: unknown) => error);
    expect(registrationFieldErrors(short).password).toBe('validation.passwordTooShort');

    await expect(
      api.registerUser({ ...account, password: mobile.password }),
    ).resolves.toMatchObject({ email: mobile.email, displayName: 'Mobile Account', roles: [] });
    const taken = await api
      .registerUser({ ...account, password: mobile.password })
      .catch((error: unknown) => error);
    expect(toAppError(taken)).toMatchObject({ status: 409, code: 'EMAIL_TAKEN' });
  });

  it('answers failures as Problem Details with contract codes and request IDs', async () => {
    const { session, http } = client();
    const failure = await session
      .signIn({ email: uniqueEmail('nobody'), password: 'not the password' })
      .catch((error: unknown) => error);
    expect(toAppError(failure)).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(toAppError(failure).requestId).toEqual(expect.any(String));

    const anonymous = await getCurrentUser(http).catch((error: unknown) => error);
    expect(toAppError(anonymous)).toMatchObject({ status: 401, code: 'ACCESS_TOKEN_INVALID' });
  });

  it('keeps two devices with different accounts isolated', async () => {
    const first = { email: uniqueEmail('mobile-a'), password: PASSWORD, displayName: 'A' };
    const second = { email: uniqueEmail('mobile-b'), password: PASSWORD, displayName: 'B' };
    const a = client();
    const b = client();
    await a.api.registerUser(first);
    await b.api.registerUser(second);
    await Promise.all([
      a.session.signIn(credentials(first)),
      b.session.signIn(credentials(second)),
    ]);
    const [userA, userB] = await Promise.all([getCurrentUser(a.http), getCurrentUser(b.http)]);
    expect(userA.email).toBe(first.email);
    expect(userB.email).toBe(second.email);
    await a.session.signOut();
    await expect(getCurrentUser(b.http)).resolves.toMatchObject({ email: second.email });
  });

  it('refreshes concurrent requests after the access token really expires', async () => {
    if (TTL_SECONDS === 0) throw new Error('Set LIVE_ACCESS_TOKEN_TTL_SECONDS.');
    const account = { email: uniqueEmail('mobile-expiry'), password: PASSWORD, displayName: 'E' };
    const { api, session, http, tokens } = client();
    await api.registerUser(account);
    await session.signIn(credentials(account));
    const firstRefreshToken = tokens.current() ?? '';
    await new Promise((resolve) => setTimeout(resolve, (TTL_SECONDS + 2) * 1000));

    const users = await Promise.all([
      getCurrentUser(http),
      getCurrentUser(http),
      getCurrentUser(http),
    ]);
    expect(users.map((user) => user.email)).toEqual(Array(3).fill(account.email));
    expect(tokens.current()).not.toBe(firstRefreshToken);
    await expect(api.refreshSession(firstRefreshToken)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_SUPERSEDED',
    });
  }, 180_000);

  it('signs out by revoking the token family on the server', async () => {
    const account = { email: uniqueEmail('mobile-out'), password: PASSWORD, displayName: 'O' };
    const { api, session, tokens } = client();
    await api.registerUser(account);
    await session.signIn(credentials(account));
    const refreshToken = tokens.current() ?? '';
    await session.signOut();
    expect(session.getState().status).toBe('signedOut');
    await expect(api.refreshSession(refreshToken)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_INVALID',
    });
  });

  it('keeps the stored session while the API is down and resumes it afterwards', async () => {
    const stop = process.env.LIVE_API_STOP_COMMAND;
    const start = process.env.LIVE_API_START_COMMAND;
    if (!stop || !start) throw new Error('Set LIVE_API_STOP_COMMAND and LIVE_API_START_COMMAND.');
    const [stopFile, ...stopArgs] = JSON.parse(stop) as [string, ...string[]];
    const [startFile, ...startArgs] = JSON.parse(start) as [string, ...string[]];
    const account = { email: uniqueEmail('mobile-down'), password: PASSWORD, displayName: 'D' };
    const { api } = client();
    await api.registerUser(account);
    const signedIn = client();
    await signedIn.session.signIn(credentials(account));
    const stored = signedIn.tokens.current();

    // A restarted app: the refresh token is in secure storage, nothing is in memory.
    const restarted = createSessionManager({ api, tokens: memoryTokenStorage(stored) });
    execFileSync(stopFile, stopArgs, { stdio: 'ignore' });
    try {
      await restarted.restore();
      expect(restarted.getState().status).toBe('unavailable');
    } finally {
      execFileSync(startFile, startArgs, { stdio: 'ignore' });
    }
    await restarted.restore();
    expect(restarted.getState().status).toBe('signedIn');
  }, 180_000);

  it('signs in with the account registered on mobile (checked again on the web)', async () => {
    const { session, http } = client();
    await session.signIn(credentials(mobile));
    await expect(getCurrentUser(http)).resolves.toMatchObject({ email: mobile.email });
  });
});
