import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  deriveInputs,
  toAppId,
  toNativeName,
  toScheme,
  toSlug,
  validateAppId,
  validateDisplayName,
  validateInputs,
  validateName,
  validatePackageName,
  validateScheme,
  validateSlug,
} from './identity.mjs';

const valid = {
  name: 'AcmeField',
  displayName: 'Açık Saha',
  slug: 'acme-field',
  scheme: 'acmefield',
  iosBundleIdentifier: 'com.acme.field',
  androidApplicationId: 'com.acme.field',
  packageName: 'acme-field',
  description: 'Field work for Acme.',
  copyrightHolder: 'Acme Ltd',
};

describe('application IDs', () => {
  for (const id of ['com.acme.field', 'io.github.user.app2', 'a.b']) {
    it(`accepts ${id}`, () => assert.deepEqual(validateAppId(id), []));
  }

  const rejected = {
    'com.example.app': /com\.example/,
    'com.example': /com\.example/,
    'com.acme.my_app': /lowercase reverse-DNS/,
    'com.acme.my-app': /lowercase reverse-DNS/,
    'com.acme.new': /keyword/,
    'com.acme.fun': /keyword/,
    'com.when.app': /keyword/,
    acme: /lowercase reverse-DNS/,
    'com.1acme': /lowercase reverse-DNS/,
    'Com.Acme.App': /lowercase reverse-DNS/,
    'com..acme': /lowercase reverse-DNS/,
    'com.acme.': /lowercase reverse-DNS/,
    '': /required/,
  };
  for (const [id, reason] of Object.entries(rejected)) {
    it(`rejects "${id}"`, () => {
      const problems = validateAppId(id);
      assert.ok(problems.length > 0, `expected problems for ${id}`);
      assert.match(problems.join('\n'), reason);
    });
  }

  it('rejects identifiers longer than 150 characters', () => {
    const long = `com.${'a'.repeat(150)}`;
    assert.match(validateAppId(long).join('\n'), /150/);
  });
});

describe('name', () => {
  it('accepts PascalCase ASCII of 2-30 characters', () => {
    assert.deepEqual(validateName('AcmeField'), []);
    assert.deepEqual(validateName('A1'), []);
    assert.deepEqual(validateName(`A${'b'.repeat(29)}`), []);
  });
  for (const name of [
    'acmeField',
    'Acme Field',
    'Açık',
    'A',
    `A${'b'.repeat(30)}`,
    '1Acme',
    'Acme-Field',
  ]) {
    it(`rejects "${name}"`, () => assert.equal(validateName(name).length, 1));
  }
});

describe('displayName', () => {
  it('accepts Unicode and spaces inside', () =>
    assert.deepEqual(validateDisplayName('Açık Saha'), []));
  it('rejects empty, too long, padded and control characters', () => {
    assert.match(validateDisplayName('').join(), /required/);
    assert.match(validateDisplayName('x'.repeat(31)).join(), /30/);
    assert.match(validateDisplayName(' Saha').join(), /spaces/);
    assert.match(validateDisplayName('Saha\n').join(), /control/);
  });
});

describe('slug, scheme and package name', () => {
  it('validates slugs', () => {
    assert.deepEqual(validateSlug('acme-field'), []);
    for (const slug of ['Acme', 'acme--field', '-acme', 'acme_field', 'a'.repeat(41)]) {
      assert.equal(validateSlug(slug).length, 1, slug);
    }
  });

  it('validates schemes and rejects reserved ones', () => {
    assert.deepEqual(validateScheme('acmefield'), []);
    assert.deepEqual(validateScheme('acme.field+app-1'), []);
    for (const scheme of ['https', 'exp', 'expo', 'javascript', 'tel']) {
      assert.match(validateScheme(scheme).join(), /reserved/, scheme);
    }
    for (const scheme of ['Acme', '1acme', 'acme_field', 'acme field']) {
      assert.equal(validateScheme(scheme).length, 1, scheme);
    }
  });

  it('validates npm package names', () => {
    assert.deepEqual(validatePackageName('acme-field'), []);
    assert.equal(validatePackageName('Acme').length, 1);
    assert.equal(validatePackageName('@acme/field').length, 1);
  });
});

describe('validateInputs', () => {
  it('accepts a complete, valid identity', () => {
    assert.deepEqual(validateInputs(valid), { problems: [], warnings: [] });
  });

  it('requires confirmation for different platform identifiers', () => {
    const different = { ...valid, iosBundleIdentifier: 'com.acme.fieldios' };
    assert.match(validateInputs(different).problems.join(), /differ/);
    const confirmed = validateInputs(different, { allowDifferentIds: true });
    assert.deepEqual(confirmed.problems, []);
    assert.equal(confirmed.warnings.length, 1);
  });

  it('reports every problem at once', () => {
    const { problems } = validateInputs({
      ...valid,
      name: 'x',
      scheme: 'https',
      androidApplicationId: 'com.example.app',
      description: '',
      copyrightHolder: ' ',
    });
    assert.ok(problems.length >= 5, problems.join('\n'));
  });
});

describe('derived defaults', () => {
  it('derives valid identifiers from any app name and a domain the owner gives', () => {
    for (const [displayName, domain, name, slug, scheme, appId] of [
      ['Açık Saha', 'acme.com', 'AcikSaha', 'acik-saha', 'aciksaha', 'com.acme.aciksaha'],
      ['123 go', 'https://www.acme.com.tr/x', 'App123Go', '123-go', 'go', 'tr.com.acme.a123go'],
      ['Do', 'int.example.org', 'Do', 'do', 'do', 'org.example.intapp.doapp'],
      ['Expo', 'x.io', 'Expo', 'expo', 'expoapp', 'io.x.expo'],
    ]) {
      assert.equal(toNativeName(displayName), name);
      assert.equal(toSlug(displayName), slug);
      assert.equal(toScheme(slug), scheme);
      assert.equal(toAppId(domain, slug), appId);
      assert.deepEqual(validateAppId(appId), []);
    }
    assert.equal(toAppId('...', 'app'), undefined);
    assert.equal(toAppId('not a domain!', 'app'), undefined);
    assert.equal(toAppId('localhost', 'app'), undefined);
  });

  it('fills only what a config file leaves out', () => {
    const derived = deriveInputs({
      displayName: 'Acme Field',
      androidApplicationId: 'com.acme.field',
    });
    assert.deepEqual(derived, {
      displayName: 'Acme Field',
      name: 'AcmeField',
      slug: 'acme-field',
      scheme: 'acmefield',
      packageName: 'acme-field',
      androidApplicationId: 'com.acme.field',
      iosBundleIdentifier: 'com.acme.field',
    });
    const explicit = {
      name: 'Field',
      displayName: 'Acme Field',
      slug: 'field',
      scheme: 'acme',
      packageName: 'acme-app',
      iosBundleIdentifier: 'com.acme.ios',
      androidApplicationId: 'com.acme.android',
    };
    assert.deepEqual(deriveInputs(explicit), explicit);
  });
});
