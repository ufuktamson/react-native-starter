import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage, type PersistStorage } from 'zustand/middleware';

/** Prefix for every key this app writes, so app data is easy to find and clear. */
export const STORAGE_PREFIX = 'app:';

/**
 * Typed wrapper over AsyncStorage for **non-sensitive** data (preferences, caches).
 * Secrets belong in a secure store owned by the module that needs them.
 */
export const keyValueStorage = {
  async getString(key: string): Promise<string | null> {
    return AsyncStorage.getItem(STORAGE_PREFIX + key);
  },
  async setString(key: string, value: string): Promise<void> {
    await AsyncStorage.setItem(STORAGE_PREFIX + key, value);
  },
  async remove(key: string): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_PREFIX + key);
  },
  /** Returns null when the value is missing, unparsable or rejected by `isValid`. */
  async getJSON<T>(key: string, isValid: (value: unknown) => value is T): Promise<T | null> {
    const raw = await AsyncStorage.getItem(STORAGE_PREFIX + key);
    if (raw === null) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isValid(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },
  async setJSON(key: string, value: unknown): Promise<void> {
    await AsyncStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  },
};

/** Zustand `persist` storage backed by AsyncStorage, under the app prefix. */
export function createPersistStorage<T>(): PersistStorage<T> {
  const storage = createJSONStorage<T>(() => ({
    getItem: (name) => keyValueStorage.getString(name),
    setItem: (name, value) => keyValueStorage.setString(name, value),
    removeItem: (name) => keyValueStorage.remove(name),
  }));
  if (!storage) throw new Error('AsyncStorage is unavailable');
  return storage;
}
