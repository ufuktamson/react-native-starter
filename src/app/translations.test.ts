import commonEn from '@/core/i18n/locales/en.json';
import commonTr from '@/core/i18n/locales/tr.json';

import { featureTranslations } from './features';

/** Every key path of a nested translation object. */
function keyPaths(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, entry]) =>
    typeof entry === 'object' && entry !== null
      ? keyPaths(entry as object, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

function leafValues(value: object): unknown[] {
  return Object.values(value).flatMap((entry: unknown): unknown[] =>
    typeof entry === 'object' && entry !== null ? leafValues(entry) : [entry],
  );
}

const namespaces = [
  { namespace: 'common', resources: { en: commonEn, tr: commonTr } },
  ...featureTranslations,
];

describe('translations', () => {
  it.each(namespaces.map((ns) => [ns.namespace, ns] as const))(
    '%s has the same keys in English and Turkish and no empty strings',
    (_name, { resources }) => {
      expect(keyPaths(resources.tr).sort()).toEqual(keyPaths(resources.en).sort());
      for (const value of [...leafValues(resources.en), ...leafValues(resources.tr)]) {
        expect(typeof value).toBe('string');
        expect((value as string).trim()).not.toBe('');
      }
    },
  );

  it('registers every feature namespace once', () => {
    const names = featureTranslations.map((feature) => feature.namespace);
    expect(new Set(names).size).toBe(names.length);
  });
});
