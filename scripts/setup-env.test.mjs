import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import {
  useDemo, // @module auth
  androidUrl, // @module auth
  apiUrlProblem,
  checkSetup,
  createEnv,
  nodeVersionProblem,
} from './setup-env.mjs';

const example = readFileSync(path.join(import.meta.dirname, '..', '.env.example'), 'utf8');
const temps = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});
const project = () => {
  const root = mkdtempSync(path.join(tmpdir(), 'setup-env-'));
  temps.push(root);
  writeFileSync(path.join(root, '.nvmrc'), '26\n');
  writeFileSync(path.join(root, 'package.json'), '{"engines":{"node":">=26.15.0 <27"}}');
  return root;
};
const installed = (versions) => (command) => versions[command];
const ready = { xcodebuild: 'Xcode 27.2', pod: '1.16.2', java: 'openjdk version "17.0.17"' };

describe('createEnv', () => {
  it('copies the example and marks the file as local', () => {
    assert.match(createEnv(example), /^# Created by `npm run setup`/);
    assert.doesNotMatch(createEnv(example, { NOT_IN_EXAMPLE: 'x' }), /NOT_IN_EXAMPLE/);
    assert.match(apiUrlProblem('localhost:4000'), /absolute http\(s\) URL/);
    assert.equal(apiUrlProblem('http://localhost:4010'), undefined);
  });

  it('rejects credential-bearing URLs and invalid ports without echoing the input', () => {
    const issue = apiUrlProblem('https://demo:placeholder@api.example.com');
    assert.match(issue, /must not contain credentials/);
    assert.doesNotMatch(issue, /demo|placeholder/);
    for (const port of ['0', '65536', 'bad']) assert.ok(apiUrlProblem('http://localhost:' + port));
  });

  // @module auth:start
  it('points the app at the chosen API and explains the Android address', () => {
    const text = createEnv(example, { EXPO_PUBLIC_API_URL: 'http://localhost:4010' });
    assert.match(text, /^EXPO_PUBLIC_API_URL=http:\/\/localhost:4010$/m);
    assert.match(text, /Android emulator: .*10\.0\.2\.2 is this computer/);
    assert.equal(androidUrl('http://127.0.0.1:4000/v1'), 'http://10.0.2.2:4000/v1');
    assert.equal(androidUrl('https://api.acme.com'), 'https://api.acme.com');
  });
  // @module auth:end
});

describe('checkSetup', () => {
  it('passes with every prerequisite present', () => {
    const sdk = project();
    for (const file of [
      'platforms/android-37/android.jar',
      'build-tools/37.0.0/aapt2',
      'platform-tools/adb',
    ]) {
      const target = path.join(sdk, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, '');
    }
    const env = { ANDROID_HOME: sdk };
    assert.deepEqual(checkSetup(project(), { tools: installed(ready), os: 'darwin', env }), []);
  });

  it('lists the missing Android SDK packages even when the SDK directory exists', () => {
    const issues = checkSetup(project(), {
      platforms: ['android'],
      tools: installed(ready),
      env: { ANDROID_HOME: project() },
    });
    assert.equal(issues.length, 1);
    assert.match(issues[0], /Platform 37.*Build-Tools 37\.0\.0.*Platform-Tools/);
  });

  it('explains a missing or old CocoaPods and a missing Xcode for iOS', () => {
    const problems = checkSetup(project(), {
      platforms: ['ios'],
      tools: installed({ pod: '1.15.2' }),
      os: 'darwin',
    });
    assert.match(problems[0], /Xcode was not found/);
    assert.match(problems[1], /CocoaPods 1\.16 or later.*found 1\.15\.2.*brew upgrade cocoapods/);
    assert.match(
      checkSetup(project(), { platforms: ['ios'], tools: installed({}), os: 'linux' })[0],
      /iOS builds need macOS/,
    );
  });

  it('explains a missing JDK 17 and Android SDK', () => {
    const problems = checkSetup(project(), {
      platforms: ['android'],
      tools: installed({ java: 'openjdk version "21.0.1"' }),
      env: {},
    });
    assert.match(problems[0], /JDK 17 is required.*21\.0\.1/);
    assert.match(problems[1], /Android SDK was not found.*ANDROID_HOME/);
  });

  it('explains a wrong Node.js version', () => {
    assert.match(nodeVersionProblem('26.15.0', '22.0.0'), /nvm install && nvm use/);
    assert.match(nodeVersionProblem('>=26.15.0 <27', '26.13.1'), />=26\.15\.0 <27/);
    assert.equal(nodeVersionProblem('>=26.15.0 <27', '26.15.0'), undefined);
  });
});

// @module auth:start
it('uses the demo only for unmodified development defaults', () => {
  const base = {
    TAMSON_LOCAL_DEMO: '1',
    EXPO_PUBLIC_API_URL: 'http://localhost:4010',
    EXPO_PUBLIC_APP_ENV: 'development',
  };
  assert.equal(useDemo({}, [base, { OTHER: '1' }]), true);
  for (const override of [
    { EXPO_PUBLIC_API_URL: 'https://custom.example' },
    { EXPO_PUBLIC_API_URL: base.EXPO_PUBLIC_API_URL },
    { EXPO_PUBLIC_APP_ENV: 'production' },
  ]) {
    assert.equal(useDemo({}, [base, override]), false);
    assert.equal(useDemo(override, [base]), false);
  }
});
// @module auth:end
