import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

/** Unknown reachability leaves Query's current state alone until the native probe resolves. */
export function subscribeToNetwork(): () => void {
  return NetInfo.addEventListener(({ isConnected, isInternetReachable }) => {
    if (isConnected === false || isInternetReachable === false) onlineManager.setOnline(false);
    else if (isConnected === true) onlineManager.setOnline(true);
  });
}

const subscribe = (notify: () => void) => onlineManager.subscribe(notify);
const getSnapshot = () => onlineManager.isOnline();

export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot);
}
