import { setDeviceLanguages } from '@/test-utils/device';
import { createTestI18n } from '@/test-utils/render';

import { createI18n } from './i18n';
import { detectDeviceLanguage, isSupportedLanguage, resolveLanguage } from './languages';

afterEach(() => {
  setDeviceLanguages('en');
});

describe('language detection', () => {
  it('uses the first supported device language', () => {
    setDeviceLanguages('de', 'tr', 'en');
    expect(detectDeviceLanguage()).toBe('tr');
  });

  it('falls back to English when no device language is supported', () => {
    setDeviceLanguages('de', 'fr');
    expect(detectDeviceLanguage()).toBe('en');
  });

  it('resolves an explicit preference without consulting the device', () => {
    setDeviceLanguages('tr');
    expect(resolveLanguage('en')).toBe('en');
    expect(resolveLanguage('system')).toBe('tr');
    expect(isSupportedLanguage('tr')).toBe(true);
    expect(isSupportedLanguage('de')).toBe(false);
  });
});

describe('createI18n', () => {
  it('registers the common namespace and every feature namespace', async () => {
    const i18n = createTestI18n('tr');
    expect(i18n.t('common:actions.tryAgain')).toBe('Tekrar dene');
    expect(i18n.t('settings:title')).toBe('Ayarlar');
    await i18n.changeLanguage('en');
    expect(i18n.t('settings:title')).toBe('Settings');
  });

  it('falls back to English for a missing translation', () => {
    const i18n = createI18n(
      [{ namespace: 'demo', resources: { en: { only: 'English only' }, tr: {} } }],
      'tr',
    );
    // `demo` is an ad-hoc namespace outside the app's typed resources.
    const translate = i18n.t.bind(i18n) as unknown as (key: string) => string;
    expect(translate('demo:only')).toBe('English only');
  });
});
