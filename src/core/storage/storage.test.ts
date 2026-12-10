import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { waitForHydration } from './hydration';
import { createPersistStorage, keyValueStorage, STORAGE_PREFIX } from './keyValueStorage';

const isCount = (value: unknown): value is { count: number } =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { count?: unknown }).count === 'number';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('keyValueStorage', () => {
  it('stores strings under the app prefix and removes them', async () => {
    await keyValueStorage.setString('greeting', 'hello');
    expect(await AsyncStorage.getItem(`${STORAGE_PREFIX}greeting`)).toBe('hello');
    expect(await keyValueStorage.getString('greeting')).toBe('hello');

    await keyValueStorage.remove('greeting');
    expect(await keyValueStorage.getString('greeting')).toBeNull();
  });

  it('returns validated JSON, and null for missing, corrupt or invalid values', async () => {
    await keyValueStorage.setJSON('counter', { count: 3 });
    expect(await keyValueStorage.getJSON('counter', isCount)).toEqual({ count: 3 });

    expect(await keyValueStorage.getJSON('missing', isCount)).toBeNull();
    await AsyncStorage.setItem(`${STORAGE_PREFIX}corrupt`, '{not json');
    expect(await keyValueStorage.getJSON('corrupt', isCount)).toBeNull();
    await keyValueStorage.setJSON('wrong', { count: 'three' });
    expect(await keyValueStorage.getJSON('wrong', isCount)).toBeNull();
  });
});

describe('persisted Zustand stores', () => {
  const createCounterStore = () =>
    create<{ count: number; increment: () => void }>()(
      persist(
        (set) => ({
          count: 0,
          increment: () => {
            set((state) => ({ count: state.count + 1 }));
          },
        }),
        { name: 'counter', storage: createPersistStorage<{ count: number }>() },
      ),
    );

  it('survive a restart through AsyncStorage', async () => {
    const first = createCounterStore();
    await waitForHydration([first]);
    first.getState().increment();
    first.getState().increment();

    const afterRestart = createCounterStore();
    await waitForHydration([afterRestart]);

    expect(afterRestart.getState().count).toBe(2);
  });

  it('waitForHydration resolves immediately for stores that already hydrated', async () => {
    const store = createCounterStore();
    await waitForHydration([store]);
    await expect(waitForHydration([store])).resolves.toBeUndefined();
  });
});
