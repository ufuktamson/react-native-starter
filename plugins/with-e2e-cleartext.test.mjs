import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { applyCleartextPlaceholder } = require('./with-e2e-cleartext.js');

const GRADLE = `android {
    defaultConfig {
        applicationId 'x.y'
    }
}
`;

describe('with-e2e-cleartext', () => {
  it('derives the manifest placeholder from an explicit opt-in flag, false otherwise', () => {
    const result = applyCleartextPlaceholder(GRADLE);
    assert.match(
      result,
      /defaultConfig \{\n\s*\/\/ @tamson\/e2e-cleartext\n\s*manifestPlaceholders\['usesCleartextTraffic'\]/,
    );
    assert.match(
      result,
      /findProperty\('APP_E2E_ALLOW_CLEARTEXT'\) \?: System\.getenv\('APP_E2E_ALLOW_CLEARTEXT'\)\) == 'true'/,
    );
  });

  it('is idempotent and fails loudly without defaultConfig', () => {
    const result = applyCleartextPlaceholder(GRADLE);
    assert.equal(applyCleartextPlaceholder(result), result);
    assert.throws(() => applyCleartextPlaceholder('android {}\n'), /defaultConfig/);
  });

  it('matches the committed native project', () => {
    const gradle = readFileSync(new URL('../android/app/build.gradle', import.meta.url), 'utf8');
    const manifest = readFileSync(
      new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url),
      'utf8',
    );
    assert.match(gradle, /@tamson\/e2e-cleartext/);
    assert.match(manifest, /android:usesCleartextTraffic="\$\{usesCleartextTraffic\}"/);
  });
});
