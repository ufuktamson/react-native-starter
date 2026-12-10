import { createStaticNavigation, type StaticParamList } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { appIdentity } from '@/core/config';
import { useScreenTitle } from '@/core/ui';
// @module auth:start
import {
  AccountScreen,
  RegisterScreen,
  SignInScreen,
  useIsSignedIn,
  useIsSignedOut,
} from '@/features/auth';
// @module auth:end
import { HomeScreen } from '@/features/home';
import { SettingsScreen } from '@/features/settings';

import { homeSections } from '../features';

function HomeRoute() {
  const { t } = useTranslation('home');
  useScreenTitle(t('title'));
  return <HomeScreen sections={homeSections} />;
}

function SettingsRoute() {
  const { t } = useTranslation('settings');
  useScreenTitle(t('title'));
  return <SettingsScreen />;
}

// @module auth:start
function SignInRoute() {
  const { t } = useTranslation('auth');
  useScreenTitle(t('signIn.title'));
  return <SignInScreen />;
}

function RegisterRoute() {
  const { t } = useTranslation('auth');
  useScreenTitle(t('register.title'));
  return <RegisterScreen />;
}

function AccountRoute() {
  const { t } = useTranslation('auth');
  useScreenTitle(t('account.title'));
  return <AccountScreen />;
}
// @module auth:end

const RootStack = createNativeStackNavigator({
  screenOptions: { title: '' },
  screens: {
    Home: { screen: HomeRoute, linking: '' },
    Settings: { screen: SettingsRoute, linking: 'settings' },
  },
  groups: {
    // @module auth:start
    SignedOut: {
      if: useIsSignedOut,
      screens: {
        SignIn: { screen: SignInRoute, linking: 'sign-in' },
        Register: { screen: RegisterRoute, linking: 'register' },
      },
    },
    SignedIn: {
      if: useIsSignedIn,
      screens: {
        Account: { screen: AccountRoute, linking: 'account' },
      },
    },
    // @module auth:end
  },
});

export type RootStackParamList = StaticParamList<typeof RootStack>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}

/** Deep links use the identity scheme, for example `<scheme>://settings`. */
export const linking = {
  enabled: 'auto' as const,
  prefixes: [`${appIdentity.scheme}://`],
};

export const Navigation = createStaticNavigation(RootStack);
