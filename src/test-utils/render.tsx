import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createI18n, type Language } from '@/core/i18n';
import { ThemeProvider, type ThemePreference } from '@/core/theme';
import { featureTranslations } from '@/app/features';

export const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

export function createTestI18n(language: Language = 'en') {
  return createI18n(featureTranslations, language);
}

export function createTestQueryClient() {
  return new QueryClient({
    // gcTime Infinity schedules no garbage-collection timers that would outlive the test.
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

interface Options {
  language?: Language;
  theme?: ThemePreference;
  queryClient?: QueryClient;
}

/** Renders with the same providers as the app, minus navigation. */
export async function renderWithProviders(ui: ReactElement, options: Options = {}) {
  const i18n = createTestI18n(options.language);
  const queryClient = options.queryClient ?? createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>
      <I18nextProvider i18n={i18n}>
        <ThemeProvider preference={options.theme ?? 'light'}>
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        </ThemeProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
  const result = await render(ui, { wrapper });
  return { ...result, i18n, queryClient };
}
