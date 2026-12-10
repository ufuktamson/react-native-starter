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
    buildTypes {
        release {
            signingConfig signingConfigs.release
        }
    }
    packagingOptions {
    }
}

dependencies {
}
`;

function checkGuard(gradle) {
  assert.match(
    gradle,
    /defaultConfig \{\s*\/\/ @tamson\/e2e-cleartext\s*manifestPlaceholders\['usesCleartextTraffic'\] = 'false'/,
  );
  assert.match(
    gradle,
    /e2e \{\s*initWith release\s*matchingFallbacks = \['release'\]\s*manifestPlaceholders\['usesCleartextTraffic'\] = 'true'/,
  );
  assert.equal(gradle.match(/\['usesCleartextTraffic'\] = 'true'/g)?.length, 1);
  assert.match(gradle, /beforeVariants\(selector\(\)\.withBuildType\('e2e'\)\)/);
  assert.match(
    gradle,
    /variant\.enable = System\.getenv\('EXPO_PUBLIC_APP_ENV'\) == 'development' &&\s*\(findProperty\('APP_E2E_ALLOW_CLEARTEXT'\) \?: System\.getenv\('APP_E2E_ALLOW_CLEARTEXT'\)\) == 'true' &&\s*!System\.getenv\('EAS_BUILD'\) && !System\.getenv\('EAS_BUILD_PROFILE'\)/,
  );
}

function checkBlockedTasks(gradle) {
  const names = gradle.match(/def blockedE2eTasks = \[([^\]]+)\]/)?.[1] ?? '';
  const blocked = [...names.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.match(gradle, /task\.project == project && task\.name in blockedE2eTasks/);
  assert.deepEqual(blocked.sort(), [
    'bundleE2e',
    'packageE2eBundle',
    'publishE2e',
    'publishE2eApk',
    'publishE2eBundle',
    'signE2eBundle',
  ]);
}

describe('with-e2e-cleartext', () => {
  it('isolates the active opt-in to the local development E2E APK', () => {
    checkGuard(applyCleartextPlaceholder(GRADLE));
  });

  it('blocks bundle and publication tasks while allowing APK assembly helpers', () => {
    checkBlockedTasks(applyCleartextPlaceholder(GRADLE));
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
    checkGuard(gradle);
    checkBlockedTasks(gradle);
    assert.match(manifest, /android:usesCleartextTraffic="\$\{usesCleartextTraffic\}"/);
  });
});
