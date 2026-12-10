import * as SecureStore from 'expo-secure-store';

import { keyValueStorage } from '@/core/storage';

export interface RefreshTokenStorage {
  read(): Promise<string | null>;
  write(token: string): Promise<void>;
  clear(): Promise<void>;
}

const TOKEN_KEY = 'auth.refreshToken';
const INSTALL_MARKER_KEY = 'auth.installed';
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/** Refresh token in the platform keystore (iOS Keychain, Android Keystore). */
export function createSecureRefreshTokenStorage(): RefreshTokenStorage {
  let installChecked = false;

  /**
   * The iOS keychain survives uninstalling the app, AsyncStorage does not. A missing marker
   * therefore means a fresh install: drop any refresh token left by a previous installation.
   */
  const discardTokenFromPreviousInstall = async () => {
    if (installChecked) return;
    if ((await keyValueStorage.getString(INSTALL_MARKER_KEY)) === null) {
      await SecureStore.deleteItemAsync(TOKEN_KEY, options);
      await keyValueStorage.setString(INSTALL_MARKER_KEY, '1');
    }
    installChecked = true;
  };

  return {
    async read() {
      await discardTokenFromPreviousInstall();
      return SecureStore.getItemAsync(TOKEN_KEY, options);
    },
    async write(token) {
      await discardTokenFromPreviousInstall();
      await SecureStore.setItemAsync(TOKEN_KEY, token, options);
    },
    async clear() {
      await SecureStore.deleteItemAsync(TOKEN_KEY, options);
    },
  };
}
