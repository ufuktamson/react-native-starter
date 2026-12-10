import { focusManager } from '@tanstack/react-query';
import { AppState, Platform, type AppStateStatus } from 'react-native';

/** Tells TanStack Query that the app regained focus when it returns to the foreground. */
export function onAppStateChange(status: AppStateStatus): void {
  if (Platform.OS !== 'web') {
    focusManager.setFocused(status === 'active');
  }
}

/** Wires AppState into TanStack Query's focus manager; returns the unsubscribe function. */
export function subscribeToAppStateFocus(): () => void {
  const subscription = AppState.addEventListener('change', onAppStateChange);
  return () => {
    subscription.remove();
  };
}
