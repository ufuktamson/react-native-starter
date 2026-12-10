import NetInfo, { NetInfoStateType } from '@react-native-community/netinfo';
import { focusManager, onlineManager, QueryObserver } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { AppError } from '@/core/errors';

import { onAppStateChange, subscribeToAppStateFocus } from './appStateFocus';
import { createQueryClient, shouldRetryQuery } from './createQueryClient';
import { subscribeToNetwork } from './network';

describe('shouldRetryQuery', () => {
  it('never retries client errors or cancellations', () => {
    expect(shouldRetryQuery(0, new AppError({ kind: 'http', status: 404, message: 'x' }))).toBe(
      false,
    );
    expect(shouldRetryQuery(0, new AppError({ kind: 'cancelled', message: 'x' }))).toBe(false);
  });

  it('retries transient failures at most twice', () => {
    const transient = new AppError({ kind: 'http', status: 503, message: 'x' });
    expect(shouldRetryQuery(0, transient)).toBe(true);
    expect(shouldRetryQuery(1, new AppError({ kind: 'network', message: 'x' }))).toBe(true);
    expect(shouldRetryQuery(2, transient)).toBe(false);
    expect(shouldRetryQuery(0, new AppError({ kind: 'timeout', message: 'x' }))).toBe(true);
    expect(shouldRetryQuery(0, new AppError({ kind: 'http', status: 501, message: 'x' }))).toBe(
      false,
    );
    expect(shouldRetryQuery(0, new Error('unexpected'))).toBe(false);
  });

  it('is the default for queries, while mutations never retry', () => {
    const options = createQueryClient().getDefaultOptions();
    expect(options.queries?.retry).toBe(shouldRetryQuery);
    expect(options.mutations?.retry).toBe(false);
    expect(options.mutations?.networkMode).toBe('always');
  });
});

describe('network reachability', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('pauses an offline read and executes it once on reconnect', async () => {
    const unsubscribeNative = jest.fn();
    const native = jest.mocked(NetInfo.addEventListener).mockReturnValueOnce(unsubscribeNative);
    const unsubscribeNetwork = subscribeToNetwork();
    const onNetworkChange = native.mock.lastCall?.[0];
    if (!onNetworkChange) throw new Error('Expected a native network listener');

    onNetworkChange({
      type: NetInfoStateType.none,
      isConnected: false,
      isInternetReachable: false,
      details: null,
    });
    onNetworkChange({
      type: NetInfoStateType.unknown,
      isConnected: null,
      isInternetReachable: null,
      details: null,
    });
    const client = createQueryClient();
    client.mount();
    const fetchValue = jest.fn(() => Promise.resolve('fresh'));
    const observer = new QueryObserver(client, { queryKey: ['example'], queryFn: fetchValue });
    let unsubscribeQuery: (() => void) | undefined;
    try {
      const fetched = new Promise<string>((resolve, reject) => {
        unsubscribeQuery = observer.subscribe((result) => {
          if (result.isSuccess) resolve(result.data);
          if (result.isError) reject(result.error);
        });
      });
      expect(observer.getCurrentResult().fetchStatus).toBe('paused');
      expect(fetchValue).not.toHaveBeenCalled();
      onNetworkChange({
        type: NetInfoStateType.other,
        isConnected: true,
        isInternetReachable: true,
        details: { isConnectionExpensive: false },
      });
      await expect(fetched).resolves.toBe('fresh');
      expect(fetchValue).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribeQuery?.();
      client.unmount();
      client.clear();
      unsubscribeNetwork();
    }
    expect(unsubscribeNative).toHaveBeenCalledTimes(1);
  });
});

describe('AppState focus', () => {
  it('reports focus when the app becomes active and blur otherwise', () => {
    onAppStateChange('background');
    expect(focusManager.isFocused()).toBe(false);
    onAppStateChange('active');
    expect(focusManager.isFocused()).toBe(true);
  });

  it('subscribes to AppState changes and unsubscribes', () => {
    const remove = jest.fn();
    const addEventListener = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove });

    const unsubscribe = subscribeToAppStateFocus();
    unsubscribe();

    expect(addEventListener).toHaveBeenCalledWith('change', onAppStateChange);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
