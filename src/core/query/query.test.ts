import { focusManager } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { AppError } from '@/core/errors';

import { onAppStateChange, subscribeToAppStateFocus } from './appStateFocus';
import { createQueryClient, shouldRetryQuery } from './createQueryClient';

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
  });

  it('is the default for queries, while mutations never retry', () => {
    const options = createQueryClient().getDefaultOptions();
    expect(options.queries?.retry).toBe(shouldRetryQuery);
    expect(options.mutations?.retry).toBe(false);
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
