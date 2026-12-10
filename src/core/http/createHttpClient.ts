import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';

import { normalizeHttpError } from './normalizeError';
import { createRequestId } from './requestId';

export const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Extension points for modules such as `auth`, so core never imports them.
 * `onRequest` may add headers; `onResponseError` may recover (for example by refreshing a
 * session and calling `retry` once) or rethrow. Whatever it throws is normalized to AppError.
 */
export interface HttpHooks {
  onRequest?: (
    config: InternalAxiosRequestConfig,
  ) => InternalAxiosRequestConfig | Promise<InternalAxiosRequestConfig>;
  onResponseError?: (
    error: AxiosError,
    retry: (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>,
  ) => Promise<AxiosResponse>;
}

export interface HttpClientOptions {
  baseURL: string;
  timeoutMs?: number;
  hooks?: HttpHooks;
}

export function createHttpClient({
  baseURL,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  hooks = {},
}: HttpClientOptions): AxiosInstance {
  const client = axios.create({
    baseURL,
    timeout: timeoutMs,
    headers: { Accept: 'application/json' },
  });

  client.interceptors.request.use(async (config) => {
    if (!config.headers.has('x-request-id')) {
      config.headers.set('x-request-id', createRequestId());
    }
    return hooks.onRequest ? hooks.onRequest(config) : config;
  });

  client.interceptors.response.use(undefined, async (error: unknown) => {
    if (hooks.onResponseError && axios.isAxiosError(error)) {
      try {
        return await hooks.onResponseError(error, (config) => client.request(config));
      } catch (hookError) {
        throw normalizeHttpError(hookError);
      }
    }
    throw normalizeHttpError(error);
  });

  return client;
}
