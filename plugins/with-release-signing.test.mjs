import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { applyReleaseSigning } = require('./with-release-signing.js');

// The relevant part of the Expo SDK 58 template's android/app/build.gradle.
const TEMPLATE = `apply plugin: "com.android.application"

android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

describe('with-release-signing', () => {
  const result = applyReleaseSigning(TEMPLATE);

  it('signs release builds with the release config, never the debug one', () => {
    const release = result.slice(result.indexOf('        release {\n            // Caution'));
    assert.match(release, /signingConfig signingConfigs\.release/);
    assert.doesNotMatch(release, /signingConfig signingConfigs\.debug/);
  });

  it('keeps debug builds on the debug keystore', () => {
    assert.match(result, /debug \{\n\s*signingConfig signingConfigs\.debug/);
  });

  it('reads all four values from Gradle properties or the environment', () => {
    for (const name of [
      'APP_RELEASE_STORE_FILE',
      'APP_RELEASE_STORE_PASSWORD',
      'APP_RELEASE_KEY_ALIAS',
      'APP_RELEASE_KEY_PASSWORD',
    ]) {
      assert.match(result, new RegExp(`${name}: releaseSigningValue\\('${name}'\\)`));
    }
    assert.match(result, /findProperty\(name\) \?: System\.getenv\(name\)/);
  });

  it('fails release tasks when values are missing or point at the debug key', () => {
    assert.match(result, /Release signing is not configured\. Missing:/);
    assert.match(result, /Refusing to sign a release build with the debug keystore/);
    assert.match(result, /androiddebugkey/);
  });

  it('is idempotent', () => {
    assert.equal(applyReleaseSigning(result), result);
  });

  it('fails loudly when the template changes shape', () => {
    assert.throws(
      () => applyReleaseSigning('android {\n}\n'),
      /could not find the debug signing config/,
    );
  });

  it('matches the committed android/app/build.gradle', () => {
    const committed = readFileSync(new URL('../android/app/build.gradle', import.meta.url), 'utf8');
    assert.match(committed, /\/\/ @tamson\/release-signing/);
    assert.match(
      committed,
      /release \{\n(?:\s*\/\/[^\n]*\n)*\s*signingConfig signingConfigs\.release/,
    );
  });
});
