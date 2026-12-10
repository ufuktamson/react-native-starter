import { QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorBoundary, reportError } from '@/core/errors';
import { createI18n, detectDeviceLanguage } from '@/core/i18n';
import { createQueryClient, subscribeToAppStateFocus, subscribeToNetwork } from '@/core/query';
import { ThemeProvider, useTheme } from '@/core/theme';
import { useApplyLanguage, useThemePreference } from '@/features/settings';

import { prepareApp } from './bootstrap';
import { ErrorScreen } from './ErrorScreen';
import { featureProviders, featureTranslations } from './features';
import { linking, Navigation } from './navigation/RootNavigator';
import { toNavigationTheme } from './navigation/navigationTheme';
import { NetworkStatus } from './NetworkStatus';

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
    <View style={styles.fill}>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      <NetworkStatus>
        <Navigation
          theme={navigationTheme}
          linking={linking}
          onReady={() => {
            void SplashScreen.hideAsync();
          }}
        />
      </NetworkStatus>
    </View>
  );
}

function ThemedApp() {
  const themePreference = useThemePreference();
  const [queryClient] = useState(createQueryClient);

  return (
    <ThemeProvider preference={themePreference}>
      <ErrorBoundary fallback={({ reset }) => <ErrorScreen onRetry={reset} />}>
        <KeyboardProvider>
          <QueryClientProvider client={queryClient}>
            <FeatureProviders>
              <AppNavigation />
            </FeatureProviders>
          </QueryClientProvider>
        </KeyboardProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

export function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const detachNetwork = subscribeToNetwork();
    const detachFocus = subscribeToAppStateFocus();
    prepareApp(i18n)
      .catch((error: unknown) => {
        reportError(error, { source: 'prepareApp' });
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
      detachFocus();
      detachNetwork();
    };
  }, []);

  // The native splash screen stays visible until the navigation container is ready.
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaProvider>
        <I18nextProvider i18n={i18n}>
          <ThemedApp />
        </I18nextProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
