import { QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorBoundary, reportError } from '@/core/errors';
import { createI18n, detectDeviceLanguage } from '@/core/i18n';
import { createQueryClient, subscribeToAppStateFocus } from '@/core/query';
import { ThemeProvider, useTheme } from '@/core/theme';
import { useApplyLanguage, useThemePreference } from '@/features/settings';

import { prepareApp } from './bootstrap';
import { ErrorScreen } from './ErrorScreen';
import { featureProviders, featureTranslations } from './features';
import { linking, Navigation } from './navigation/RootNavigator';
import { toNavigationTheme } from './navigation/navigationTheme';

void SplashScreen.preventAutoHideAsync();

const i18n = createI18n(featureTranslations, detectDeviceLanguage());

function FeatureProviders({ children }: { children: ReactNode }) {
  return featureProviders.reduceRight<ReactNode>(
    (tree, Provider) => <Provider>{tree}</Provider>,
    children,
  );
}

function AppNavigation() {
  const theme = useTheme();
  const navigationTheme = useMemo(() => toNavigationTheme(theme), [theme]);
  useApplyLanguage();
  return (
    <>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      <Navigation
        theme={navigationTheme}
        linking={linking}
        onReady={() => {
          void SplashScreen.hideAsync();
        }}
      />
    </>
  );
}

function ThemedApp() {
  const themePreference = useThemePreference();
  const [queryClient] = useState(createQueryClient);

  return (
    <ThemeProvider preference={themePreference}>
      <ErrorBoundary fallback={({ reset }) => <ErrorScreen onRetry={reset} />}>
        <QueryClientProvider client={queryClient}>
          <FeatureProviders>
            <AppNavigation />
          </FeatureProviders>
        </QueryClientProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

export function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    prepareApp(i18n)
      .catch((error: unknown) => {
        reportError(error, { source: 'prepareApp' });
      })
      .finally(() => {
        setReady(true);
      });
    return subscribeToAppStateFocus();
  }, []);

  // The native splash screen stays visible until the navigation container is ready.
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n}>
        <ThemedApp />
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
