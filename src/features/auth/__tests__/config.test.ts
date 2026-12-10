import { ConfigError } from '@/core/config';

import { createAuthConfig, defaultStubUrl } from '../config';

describe('createAuthConfig', () => {
  it('defaults to the local stub in development, per platform', () => {
    expect(createAuthConfig({ apiUrl: undefined }, 'development', 'ios').apiUrl).toBe(
      'http://localhost:4010',
    );
    expect(createAuthConfig({ apiUrl: '' }, 'development', 'android').apiUrl).toBe(
      'http://10.0.2.2:4010',
    );
    expect(defaultStubUrl('web')).toBe('http://localhost:4010');
  });

  it('requires the URL outside development', () => {
    expect(() => createAuthConfig({ apiUrl: undefined }, 'preview', 'ios')).toThrow(ConfigError);
    expect(() => createAuthConfig({ apiUrl: undefined }, 'production', 'ios')).toThrow(
      /EXPO_PUBLIC_API_URL is required/,
    );
  });

  it('requires https in production only', () => {
    expect(() =>
      createAuthConfig({ apiUrl: 'http://api.example.com' }, 'production', 'ios'),
    ).toThrow(/https/);
    expect(createAuthConfig({ apiUrl: 'http://api.example.com' }, 'preview', 'ios').apiUrl).toBe(
      'http://api.example.com',
    );
    expect(
      createAuthConfig({ apiUrl: 'https://api.example.com/' }, 'production', 'ios').apiUrl,
    ).toBe('https://api.example.com');
  });

  it.each(['localhost:4010', 'ftp://example.com', 'https://api.example.com?x=1', 'not a url'])(
    'rejects %s',
    (apiUrl) => {
      expect(() => createAuthConfig({ apiUrl }, 'development', 'ios')).toThrow(/absolute http/);
    },
  );

  it.each(['http://192.168.1.20:4010', 'https://api.example.com/base/v1'])(
    'accepts %s',
    (apiUrl) => {
      expect(createAuthConfig({ apiUrl }, 'development', 'ios').apiUrl).toBe(apiUrl);
    },
  );
});
