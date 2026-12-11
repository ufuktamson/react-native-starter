import { Platform } from 'react-native';
import { object, string } from 'yup';

import { appConfig, emptyToUndefined, parseConfig, type AppEnv } from '@/core/config';

export interface AuthConfig {
  readonly apiUrl: string;
}

/** Where `npm run auth:stub` listens, as seen from a simulator or emulator. */
export function defaultStubUrl(os: string): string {
  // The Android emulator reaches the host machine through 10.0.2.2.
  return os === 'android' ? 'http://10.0.2.2:4010' : 'http://localhost:4010';
}

/** http(s), a host name or IPv4 address, an optional port and path; no query or fragment. */
const HTTP_URL = /^https?:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*(:\d{1,5})?(\/[^\s?#]*)?$/;

const schema = (appEnv: AppEnv) =>
  object({
    apiUrl: string()
      .transform((value: unknown) => emptyToUndefined(value))
      // Yup's url() rejects hosts such as `localhost`, which the local stub needs.
      .matches(HTTP_URL, 'EXPO_PUBLIC_API_URL must be an absolute http(s) URL')
      .test(
        'https-in-production',
        'EXPO_PUBLIC_API_URL must use https in production',
        (value) => value === undefined || appEnv !== 'production' || value.startsWith('https://'),
      )
      .required('EXPO_PUBLIC_API_URL is required outside development'),
  });

/**
 * Validates the auth module's configuration. In development a missing URL falls back to the
 * local stub server; preview and production builds must set it explicitly.
 */
export function createAuthConfig(
  raw: { apiUrl: string | undefined },
  appEnv: AppEnv,
  os: string,
  device?: { Model: string; Fingerprint: string },
): AuthConfig {
  const apiUrl =
    emptyToUndefined(raw.apiUrl) ?? (appEnv === 'development' ? defaultStubUrl(os) : undefined);
  const parsed = parseConfig(schema(appEnv), { apiUrl }, 'auth');
  const isLocalEmulator =
    appEnv === 'development' &&
    os === 'android' &&
    device !== undefined &&
    (/^(sdk_gphone|Android SDK built for |google_sdk)/i.test(device.Model) ||
      /^(google\/sdk_gphone|generic\/(?:sdk|goldfish|ranchu))/i.test(device.Fingerprint));
  const url = parsed.apiUrl.replace(/\/+$/, '');
  return {
    apiUrl: isLocalEmulator
      ? url.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/i, '$110.0.2.2')
      : url,
  };
}

let cached: AuthConfig | undefined;

/** Lazily validated, so a misconfiguration surfaces in the root error boundary. */
export function getAuthConfig(): AuthConfig {
  cached ??= createAuthConfig(
    { apiUrl: process.env.EXPO_PUBLIC_API_URL },
    appConfig.appEnv,
    Platform.OS,
    Platform.OS === 'android' ? Platform.constants : undefined,
  );
  return cached;
}
