/** The part of a Zustand `persist` store API needed to wait for rehydration. */
export interface HydratableStore {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (listener: () => void) => () => void;
  };
}

/** Resolves once every store has finished rehydrating from storage. */
export function waitForHydration(stores: readonly HydratableStore[]): Promise<void> {
  return Promise.all(
    stores.map(
      (store) =>
        new Promise<void>((resolve) => {
          if (store.persist.hasHydrated()) {
            resolve();
            return;
          }
          const unsubscribe = store.persist.onFinishHydration(() => {
            unsubscribe();
            resolve();
          });
        }),
    ),
  ).then(() => undefined);
}
