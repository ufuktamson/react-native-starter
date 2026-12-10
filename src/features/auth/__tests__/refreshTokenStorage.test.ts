import AsyncStorage from '@react-native-async-storage/async-storage';

import { secureStoreContents } from '../test-utils/fakeAuthApi';

import { createSecureRefreshTokenStorage } from '../session/refreshTokenStorage';

beforeEach(async () => {
  await AsyncStorage.clear();
  secureStoreContents().clear();
});

describe('secure refresh token storage', () => {
  it('writes, reads and clears the token in the secure store', async () => {
    const storage = createSecureRefreshTokenStorage();

    await storage.write('refresh-1');
    expect(await storage.read()).toBe('refresh-1');
    expect([...secureStoreContents().values()]).toEqual(['refresh-1']);

    await storage.clear();
    expect(await storage.read()).toBeNull();
  });

  it('discards a token left in the keychain by a previous installation', async () => {
    // The keychain survived an uninstall; AsyncStorage (and its install marker) did not.
    secureStoreContents().set('auth.refreshToken', 'from-old-install');

    expect(await createSecureRefreshTokenStorage().read()).toBeNull();
  });

  it('keeps the token across app restarts of the same installation', async () => {
    // First launch: signing in is the first storage operation.
    await createSecureRefreshTokenStorage().write('refresh-1');

    // Next launch (a new instance) must still see the token.
    expect(await createSecureRefreshTokenStorage().read()).toBe('refresh-1');
  });
});
