import type { i18n as I18n } from 'i18next';

import { reportError } from '@/core/errors';
import { resolveLanguage } from '@/core/i18n';
import { waitForHydration } from '@/core/storage';
import { useSettingsStore } from '@/features/settings';

/** Upper bound for waiting on storage, so a storage failure cannot keep the splash forever. */
export const HYDRATION_TIMEOUT_MS = 3_000;

/**
 * Everything that must be ready before the first frame, so there is no flash of the wrong
 * language or theme: persisted preferences rehydrated and the language applied.
 */
export async function prepareApp(i18n: I18n, timeoutMs = HYDRATION_TIMEOUT_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      resolve('timeout');
    }, timeoutMs);
  });
  const result = await Promise.race([waitForHydration([useSettingsStore]), timeout]);
  clearTimeout(timer);
  if (result === 'timeout') {
    reportError(new Error('Preferences did not load in time; using defaults'), {
      source: 'prepareApp',
    });
  }
  await i18n.changeLanguage(resolveLanguage(useSettingsStore.getState().language));
}
