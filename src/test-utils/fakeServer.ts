import {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';

export interface FakeResponse {
  status: number;
  data?: unknown;
  headers?: Record<string, string>;
}

export type FakeHandler = (
  config: InternalAxiosRequestConfig,
) => FakeResponse | Error | Promise<FakeResponse | Error>;

/**
 * Replaces the network transport of an Axios instance (the process boundary). Everything
 * above it, including interceptors and error normalization, runs for real.
 */
export function attachFakeServer(client: AxiosInstance, handler: FakeHandler) {
  const requests: InternalAxiosRequestConfig[] = [];
  const adapter: AxiosAdapter = async (config) => {
    requests.push(config);
    const result = await handler(config);
    if (result instanceof Error) throw result;
    const response: AxiosResponse = {
      data: result.data,
      status: result.status,
      statusText: String(result.status),
      headers: new AxiosHeaders(result.headers ?? {}),
      config,
    };
    const validate = config.validateStatus ?? ((status: number) => status >= 200 && status < 300);
    if (!validate(result.status)) {
      throw new AxiosError(
        `Request failed with status code ${result.status}`,
        result.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
        config,
        null,
        response,
      );
    }
    return response;
  };
  client.defaults.adapter = adapter;
  return { requests };
}

export function timeoutError(config: InternalAxiosRequestConfig): AxiosError {
  return new AxiosError('timeout of 15000ms exceeded', AxiosError.ECONNABORTED, config, {});
}

export function networkError(config: InternalAxiosRequestConfig): AxiosError {
  return new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {});
}

export function problem(status: number, code: string, extra: Record<string, unknown> = {}) {
  return {
    status,
    data: { type: 'about:blank', title: code, status, code, ...extra },
    headers: { 'content-type': 'application/problem+json' },
  };
}

/** Resolves after pending promise callbacks have run. */
export const flushPromises = () => new Promise<void>((resolve) => setImmediate(resolve));
