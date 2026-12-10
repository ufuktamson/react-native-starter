import { createAppConfig } from './appConfig';
import { ConfigError, parseConfig } from './parseConfig';
import { object, string } from 'yup';

describe('createAppConfig', () => {
  it('defaults to development when the variable is missing or empty', () => {
    expect(createAppConfig({ appEnv: undefined }).appEnv).toBe('development');
    expect(createAppConfig({ appEnv: '  ' }).appEnv).toBe('development');
  });

  it.each(['development', 'preview', 'production'])('accepts %s', (appEnv) => {
    expect(createAppConfig({ appEnv }).appEnv).toBe(appEnv);
  });

  it('rejects unknown environments with a message naming the variable', () => {
    expect(() => createAppConfig({ appEnv: 'staging' })).toThrow(ConfigError);
    expect(() => createAppConfig({ appEnv: 'staging' })).toThrow(/EXPO_PUBLIC_APP_ENV/);
  });
});

describe('parseConfig', () => {
  it('reports every problem at once', () => {
    const schema = object({ a: string().required('a missing'), b: string().required('b missing') });

    try {
      parseConfig(schema, {}, 'test');
      throw new Error('expected parseConfig to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as ConfigError).issues).toEqual(['a missing', 'b missing']);
      expect((error as ConfigError).source).toBe('test');
    }
  });

  it('rethrows errors that are not validation errors', () => {
    const schema = object({
      a: string().test('boom', 'unused', () => {
        throw new TypeError('bug in a test function');
      }),
    });

    expect(() => parseConfig(schema, { a: 'x' }, 'test')).toThrow(TypeError);
  });
});
