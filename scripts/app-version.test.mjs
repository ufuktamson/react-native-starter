import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import { setAppVersion, validateVersion } from './app-version.mjs';

const CONFIG =
  "export default {\n  name: 'X',\n  version: '1.0.0',\n  orientation: 'portrait',\n};\n";
const PLIST =
  '<dict>\n    <key>CFBundleShortVersionString</key>\n    <string>1.0.0</string>\n' +
  '    <key>CFBundleVersion</key>\n    <string>7</string>\n</dict>\n';
const GRADLE = '    defaultConfig {\n        versionCode 7\n        versionName "1.0.0"\n    }\n';

const temps = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

function fixture({ gradle = GRADLE } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'app-version-'));
  temps.push(root);
  const files = {
    'app.identity.json': JSON.stringify({ name: 'AcmeField' }),
    'app.config.ts': CONFIG,
    'ios/AcmeField/Info.plist': PLIST,
    'android/app/build.gradle': gradle,
  };
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
}

const read = (root, file) => readFileSync(path.join(root, file), 'utf8');

describe('app:version', () => {
  it('accepts MAJOR.MINOR.PATCH only', () => {
    for (const ok of ['0.1.0', '1.2.3', '10.0.12']) assert.equal(validateVersion(ok), null);
    for (const bad of ['1.2', '1.2.3-beta.1', 'v1.2.3', '01.2.3', '1.2.3.4', '', undefined]) {
      assert.match(validateVersion(bad), /MAJOR\.MINOR\.PATCH/);
    }
  });

  it('sets the marketing version everywhere and leaves build numbers alone', () => {
    const root = fixture();
    setAppVersion(root, '1.4.2');
    assert.match(read(root, 'app.config.ts'), /version: '1\.4\.2',/);
    assert.match(
      read(root, 'ios/AcmeField/Info.plist'),
      /ShortVersionString<\/key>\s*<string>1\.4\.2</,
    );
    assert.match(read(root, 'ios/AcmeField/Info.plist'), /CFBundleVersion<\/key>\s*<string>7</);
    assert.match(read(root, 'android/app/build.gradle'), /versionName "1\.4\.2"/);
    assert.match(read(root, 'android/app/build.gradle'), /versionCode 7/);
  });

  it('changes no file when one target cannot be updated', () => {
    const root = fixture({ gradle: 'defaultConfig {}\n' });
    assert.throws(() => setAppVersion(root, '2.0.0'), /versionName in build\.gradle/);
    assert.equal(read(root, 'app.config.ts'), CONFIG);
    assert.equal(read(root, 'ios/AcmeField/Info.plist'), PLIST);
  });

  it('rejects an invalid version before touching files', () => {
    const root = fixture();
    assert.throws(() => setAppVersion(root, '2.0'), /MAJOR\.MINOR\.PATCH/);
    assert.equal(read(root, 'app.config.ts'), CONFIG);
  });
});
