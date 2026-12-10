import { object, string } from 'yup';

import { emptyToUndefined, parseConfig } from './parseConfig';

export const APP_ENVS = ['development', 'preview', 'production'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

const appConfigSchema = object({
  appEnv: string()
    .transform((value: unknown) => emptyToUndefined(value))
    .oneOf(APP_ENVS, 'EXPO_PUBLIC_APP_ENV must be one of: ${values}')
    .default('development'),
});

export interface AppConfig {
  readonly appEnv: AppEnv;
}

export function createAppConfig(raw: { appEnv: string | undefined }): AppConfig {
  const parsed = parseConfig(appConfigSchema, raw, 'app');
  return { appEnv: parsed.appEnv };
}

/** Validated core configuration. Values are inlined at bundle time by Expo. */
export const appConfig: AppConfig = createAppConfig({
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
});
