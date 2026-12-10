import { render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { AppError, isAppError, toAppError } from './AppError';
import { ErrorBoundary } from './ErrorBoundary';
import { createLogger, redact } from './logger';
import { reportError, setErrorReporter } from './reportError';

describe('AppError', () => {
  it('classifies 4xx responses as client errors', () => {
    expect(new AppError({ kind: 'http', message: 'x', status: 422 }).isClientError).toBe(true);
    expect(new AppError({ kind: 'http', message: 'x', status: 503 }).isClientError).toBe(false);
    expect(new AppError({ kind: 'network', message: 'x' }).isClientError).toBe(false);
  });

  it('wraps unknown values without losing the cause', () => {
    const original = new RangeError('bad');
    const wrapped = toAppError(original);
    expect(isAppError(wrapped)).toBe(true);
    expect(wrapped.kind).toBe('unknown');
    expect(wrapped.message).toBe('bad');
    expect(wrapped.cause).toBe(original);
    expect(toAppError('text').message).toBe('Unexpected error');
    expect(toAppError(wrapped)).toBe(wrapped);
  });
});

describe('logger', () => {
  it('redacts sensitive keys at any depth, case-insensitively', () => {
    expect(
      redact({
        email: 'a@b.co',
        Authorization: 'Bearer x',
        nested: { refreshToken: 'r', list: [{ password: 'p', ok: 1 }] },
      }),
    ).toEqual({
      email: 'a@b.co',
      Authorization: '[REDACTED]',
      nested: { refreshToken: '[REDACTED]', list: [{ password: '[REDACTED]', ok: 1 }] },
    });
  });

  it('drops messages below the minimum level', () => {
    const debug = jest.spyOn(console, 'debug').mockImplementation(() => undefined);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const logger = createLogger('warn');

    logger.debug('hidden');
    logger.info('hidden');
    logger.warn('shown', { token: 't' });

    expect(debug).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('shown', { token: '[REDACTED]' });
  });
});

describe('reportError', () => {
  afterEach(() => {
    setErrorReporter(undefined);
  });

  it('passes a normalized AppError to the configured reporter', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const reporter = jest.fn();
    setErrorReporter(reporter);

    reportError(new Error('boom'), { screen: 'home' });

    expect(reporter).toHaveBeenCalledWith(expect.any(AppError), { screen: 'home' });
  });

  it('never throws when the reporter fails', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    setErrorReporter(() => {
      throw new Error('vendor down');
    });

    expect(() => {
      reportError(new Error('boom'));
    }).not.toThrow();
  });
});

describe('ErrorBoundary', () => {
  function Bomb({ explode }: { explode: boolean }) {
    if (explode) throw new Error('render failed');
    return <Text>content</Text>;
  }

  function Harness() {
    const [explode, setExplode] = useState(true);
    return (
      <ErrorBoundary
        fallback={({ error, reset }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setExplode(false);
              reset();
            }}
          >
            <Text>{`Recover from ${error.message}`}</Text>
          </Pressable>
        )}
      >
        <Bomb explode={explode} />
      </ErrorBoundary>
    );
  }

  it('shows the fallback after a render error and recovers on reset', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await render(<Harness />);

    expect(screen.getByText('Recover from render failed')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button'));
    expect(screen.getByText('content')).toBeOnTheScreen();
  });
});
