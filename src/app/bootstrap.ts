import type { i18n as I18n } from 'i18next';

import { reportError } from '@/core/errors';
import { resolveLanguage } from '@/core/i18n';
import { waitForHydration } from '@/core/storage';
import { loadAppFonts } from '@/core/theme/fonts';
import { useSettingsStore } from '@/features/settings';

/** Upper bound for storage and fonts so an unavailable resource cannot keep the splash forever. */
const HYDRATION_TIMEOUT_MS = 3_000;

/**
 * Everything that must be ready before the first frame, so there is no flash of the wrong
 * language, theme or typeface. A font failure falls back to the system font.
 */
export async function prepareApp(i18n: I18n, timeoutMs = HYDRATION_TIMEOUT_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      resolve('timeout');
    }, timeoutMs);
  });
  try {
    const fonts = loadAppFonts().catch((error: unknown) => {
      reportError(error, { source: 'loadAppFonts' });
    });
    const result = await Promise.race([
      Promise.all([waitForHydration([useSettingsStore]), fonts]),
      timeout,
    ]);
    if (result === 'timeout') {
      reportError(new Error('Startup resources did not load in time; using available defaults'), {
        source: 'prepareApp',
      });
    }
  } finally {
    clearTimeout(timer);
  }
  await i18n.changeLanguage(resolveLanguage(useSettingsStore.getState().language));
}
