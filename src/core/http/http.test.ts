import axios from 'axios';

import { AppError } from '@/core/errors';
import { attachFakeServer, networkError, problem, timeoutError } from '@/test-utils/fakeServer';

import { createHttpClient, DEFAULT_TIMEOUT_MS } from './createHttpClient';
import { normalizeHttpError } from './normalizeError';
import { createRequestId } from './requestId';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('createRequestId', () => {
  it('produces distinct RFC 4122 version 4 identifiers', () => {
    const ids = new Set(Array.from({ length: 200 }, () => createRequestId()));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(UUID_V4);
  });

  it('keeps the variant bits valid at the extremes of the random source', () => {
    expect(createRequestId(() => 0)).toMatch(UUID_V4);
    expect(createRequestId(() => 0.9999)).toMatch(UUID_V4);
  });
});

describe('createHttpClient', () => {
  it('applies base URL, timeout and a request id to every request', async () => {
    const client = createHttpClient({ baseURL: 'https://api.test' });
    const server = attachFakeServer(client, () => ({ status: 200, data: { ok: true } }));

    const response = await client.get('/ping');

    expect(response.data).toEqual({ ok: true });
    const [sent] = server.requests;
    expect(sent?.baseURL).toBe('https://api.test');
    expect(sent?.timeout).toBe(DEFAULT_TIMEOUT_MS);
    expect(String(sent?.headers.get('x-request-id'))).toMatch(UUID_V4);
  });

  it('keeps a caller-provided request id', async () => {
    const client = createHttpClient({ baseURL: 'https://api.test' });
    const server = attachFakeServer(client, () => ({ status: 204 }));

    await client.get('/ping', { headers: { 'x-request-id': 'fixed-id' } });

    expect(server.requests[0]?.headers.get('x-request-id')).toBe('fixed-id');
  });

  it('normalizes Problem Details responses into AppError', async () => {
    const client = createHttpClient({ baseURL: 'https://api.test' });
    attachFakeServer(client, () =>
      problem(422, 'VALIDATION_ERROR', {
        detail: 'The request body contains invalid fields.',
        requestId: 'req-1',
        errors: [{ field: 'email', code: 'isEmail', message: 'email must be an email' }],
      }),
    );

    const error = await client.post('/v1/users', {}).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      kind: 'http',
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'The request body contains invalid fields.',
      requestId: 'req-1',
      fieldErrors: [{ field: 'email', code: 'isEmail', message: 'email must be an email' }],
    });
  });

  it('falls back to the response header and a generic message for non-problem bodies', async () => {
    const client = createHttpClient({ baseURL: 'https://api.test' });
    attachFakeServer(client, () => ({
      status: 503,
      data: 'Service Unavailable',
      headers: { 'x-request-id': 'from-header' },
    }));

    const error = await client.get('/x').catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      kind: 'http',
      status: 503,
      code: undefined,
      requestId: 'from-header',
      message: 'Request failed with status 503',
    });
  });

  it('classifies timeouts and network failures and keeps the sent request id', async () => {
    const client = createHttpClient({ baseURL: 'https://api.test' });
    let fail = timeoutError;
    attachFakeServer(client, (config) => fail(config));

    const timeout = await client
      .get('/x', { headers: { 'x-request-id': 'r-1' } })
      .catch((caught: unknown) => caught);
    fail = networkError;
    const network = await client.get('/x').catch((caught: unknown) => caught);

    expect(timeout).toMatchObject({ kind: 'timeout', requestId: 'r-1' });
    expect(network).toMatchObject({ kind: 'network' });
  });

  it('lets hooks add headers and recover from a failed response by retrying', async () => {
    const onResponseError = jest.fn(
      async (_error: unknown, retry: (config: never) => Promise<unknown>) =>
        retry({ url: '/second', method: 'get', headers: new axios.AxiosHeaders() } as never),
    );
    const client = createHttpClient({
      baseURL: 'https://api.test',
      hooks: {
        onRequest: (config) => {
          config.headers.set('x-extra', 'yes');
          return config;
        },
        onResponseError: onResponseError as never,
      },
    });
    const server = attachFakeServer(client, (config) =>
      config.url === '/first' ? problem(500, 'INTERNAL_ERROR') : { status: 200, data: 'ok' },
    );

    const response = await client.get('/first');

    expect(response.data).toBe('ok');
    expect(onResponseError).toHaveBeenCalledTimes(1);
    expect(server.requests.map((request) => request.headers.get('x-extra'))).toEqual([
      'yes',
      'yes',
    ]);
  });

  it('normalizes whatever a hook rethrows', async () => {
    const client = createHttpClient({
      baseURL: 'https://api.test',
      hooks: {
        onResponseError: (error) => Promise.reject(error),
      },
    });
    attachFakeServer(client, () => problem(401, 'ACCESS_TOKEN_INVALID'));

    const error = await client.get('/x').catch((caught: unknown) => caught);

    expect(error).toMatchObject({ kind: 'http', status: 401, code: 'ACCESS_TOKEN_INVALID' });
  });
});

describe('normalizeHttpError', () => {
  it('handles cancellation, foreign errors and existing AppErrors', () => {
    const existing = new AppError({ kind: 'config', message: 'x' });
    expect(normalizeHttpError(existing)).toBe(existing);
    expect(normalizeHttpError(new axios.CanceledError()).kind).toBe('cancelled');
    expect(normalizeHttpError(new Error('plain'))).toMatchObject({
      kind: 'unknown',
      message: 'plain',
    });
    expect(normalizeHttpError(42).message).toBe('Unexpected error');
  });
});
