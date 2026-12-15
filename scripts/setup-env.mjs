#!/usr/bin/env node
// Prepares local development. Creates .env from .env.example, then checks the prerequisites:
// Node.js version and, per platform, Xcode and CocoaPods (iOS) or JDK 17 and the Android SDK
// (Android). It installs nothing and never overwrites .env. EXPO_PUBLIC_* values are public, so
// .env holds no secret; it is ignored by Git.
//
//   npm run setup                  create .env if missing, check both platforms
//   npm run setup -- --check ios   check only (runs before npm run ios)
// @module auth:start
// With the auth module, it also sets the API to sign in with:
//   npm run setup -- --api-url http://localhost:4010   the local stub instead of the NestJS API
// @module auth:end
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util'; // @module auth
import { fileURLToPath } from 'node:url';

const COCOAPODS_MINIMUM = [1, 16];
// @module auth:start
/** The Tamson NestJS API after its own `npm run setup`, as an iOS simulator reaches it. */
const LOCAL_API_URL = 'http://localhost:4000';
// @module auth:end

/** An absolute http(s) URL without a trailing slash, or the reason it is not. */
export function apiUrlProblem(value) {
  const url = URL.parse(value);
  if (
    !/^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/.test(value) ||
    value.endsWith('/') ||
    !url ||
    url.port === '0'
  ) {
    return 'The API URL must be an absolute http(s) URL without a trailing slash, e.g. http://localhost:4000';
  }
  if (url.username || url.password) return 'The API URL must not contain credentials';
  return undefined;
}

// @module auth:start
// Resolve each key independently in Expo's development precedence order.
export function useDemo(env, files) {
  const [base, ...overrides] = files;
  const key = 'EXPO_PUBLIC_API_URL';
  return (
    (env.NODE_ENV ?? 'development') === 'development' &&
    base.TAMSON_LOCAL_DEMO === '1' &&
    base[key] === 'http://localhost:4010' &&
    ![env, ...overrides].some((source) => Object.hasOwn(source, key)) &&
    Object.assign({}, ...files, env).EXPO_PUBLIC_APP_ENV === 'development'
  );
}

export function demoEnabled(env) {
  return useDemo(
    env,
    ['.env', '.env.development', '.env.local', '.env.development.local'].map((file) =>
      existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {},
    ),
  );
}

/** The Android emulator reaches the host machine through 10.0.2.2 instead of localhost. */
export function androidUrl(url) {
  return url.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/, '$110.0.2.2');
}
// @module auth:end

/** Builds .env from .env.example with the given values (keys the example defines). */
export function createEnv(example, values = {}) {
  let text = example;
  for (const [key, value] of Object.entries(values)) {
    text = text.replace(new RegExp(`^${key}=.*$`, 'm'), () => `${key}=${value}`);
  }
  const header =
    '# Created by `npm run setup` for local development (public values only).\n' +
    '# Android emulator: localhost is the emulator itself; 10.0.2.2 is this computer.\n' +
    "# On a phone, use this computer's network address, and run servers on 0.0.0.0.\n";
  return `${header}\n${text}`;
}

/** Node.js engine floor (same major, at least the declared minimum). */
export function nodeVersionProblem(required, actual = process.versions.node) {
  const want = required
    .trim()
    .replace(/^(>=|v)/, '')
    .split(/\s/, 1)[0]
    .split('.')
    .map(Number);
  const have = actual.split('.').map(Number);
  const older = have[1] < want[1] || (have[1] === want[1] && (have[2] ?? 0) < (want[2] ?? 0));
  if (have[0] === want[0] && !older) return undefined;
  return (
    `Node.js ${required.trim()} is required; this is ${actual}. ` +
    'Switch with "nvm install && nvm use" (or "fnm use", or Volta), then run the command again.'
  );
}

/** First line of a tool's version output, or undefined when it is not installed. */
function version(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.error || result.status !== 0) return undefined;
  return `${result.stdout}${result.stderr}`.trim().split('\n')[0];
}

/**
 * Prerequisite problems, each with the fix. `tools(command, args)` returns a version line or
 * undefined; it is replaceable for tests.
 */
export function checkSetup(
  root,
  {
    platforms = ['ios', 'android'],
    tools = version,
    os = process.platform,
    env = process.env,
  } = {},
) {
  const problems = [];
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const nodeIssue = nodeVersionProblem(pkg.engines.node);
  if (nodeIssue) problems.push(nodeIssue);
  if (platforms.includes('ios')) {
    if (os !== 'darwin') {
      problems.push('iOS builds need macOS with Xcode. Use "npm run android" on this machine.');
    } else {
      if (!tools('xcodebuild', ['-version'])) {
        problems.push(
          'Xcode was not found. Install Xcode from the App Store, open it once to finish ' +
            'setup, then run: sudo xcode-select --switch /Applications/Xcode.app',
        );
      }
      const pods = tools('pod', ['--version']);
      const [major = 0, minor = 0] = (pods ?? '').split('.').map(Number);
      const tooOld =
        major < COCOAPODS_MINIMUM[0] ||
        (major === COCOAPODS_MINIMUM[0] && minor < COCOAPODS_MINIMUM[1]);
      if (!pods || tooOld) {
        problems.push(
          `CocoaPods ${COCOAPODS_MINIMUM.join('.')} or later is required to build for iOS` +
            `${pods ? ` (found ${pods})` : ''}. Install or update it with Homebrew: ` +
            '"brew install cocoapods" (or "brew upgrade cocoapods"). npm run ios then runs ' +
            '"pod install" itself.',
        );
      }
    }
  }
  if (platforms.includes('android')) {
    const java = tools('java', ['-version']);
    if (!java || !/version "17[."]/.test(java)) {
      problems.push(
        `JDK 17 is required to build for Android${java ? ` (found: ${java})` : ''}. Install it ` +
          '(for example Temurin 17) and set JAVA_HOME to it.',
      );
    }
    const sdk = env.ANDROID_HOME ?? env.ANDROID_SDK_ROOT;
    if (!sdk || !existsSync(sdk)) {
      problems.push(
        'The Android SDK was not found. Install Android Studio, add SDK Platform 37 and ' +
          'Build-Tools 37.0.0 in its SDK Manager, and set ANDROID_HOME to the SDK folder ' +
          '(macOS: ~/Library/Android/sdk).',
      );
    } else {
      const exe = os === 'win32' ? '.exe' : '';
      const required = [
        ['platforms/android-37/android.jar', 'Android SDK Platform 37'],
        ['build-tools/37.0.0/aapt2' + exe, 'Android SDK Build-Tools 37.0.0'],
        ['platform-tools/adb' + exe, 'Android SDK Platform-Tools'],
      ];
      const missing = required.filter(([file]) => !existsSync(path.join(sdk, file)));
      if (missing.length > 0) {
        problems.push(
          'Install the missing packages in Android Studio SDK Manager: ' +
            missing.map(([, name]) => name).join(', ') +
            '. Check that ANDROID_HOME names that SDK folder.',
        );
      }
    }
  }
  return problems;
}

function argument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const check = argument('--check');
  const envFile = path.join(root, '.env');
  if (check === undefined) {
    const values = {};
    // @module auth:start
    const apiUrl = argument('--api-url') ?? LOCAL_API_URL;
    const issue = apiUrlProblem(apiUrl);
    if (issue) {
      console.error(`✖ ${issue}`);
      return 1;
    }
    values.EXPO_PUBLIC_API_URL = apiUrl;
    // @module auth:end
    if (existsSync(envFile)) {
      console.log('✔ .env already exists; it was left unchanged.');
    } else {
      const example = readFileSync(path.join(root, '.env.example'), 'utf8');
      writeFileSync(envFile, createEnv(example, values), { flag: 'wx' });
      console.log('✔ Created .env (public values only; ignored by Git).');
      // @module auth:start
      console.log(`  Sign-in uses ${apiUrl} (Android emulator: ${androidUrl(apiUrl)}).`);
      // @module auth:end
    }
  }
  const platforms = check === 'ios' || check === 'android' ? [check] : ['ios', 'android'];
  const problems = checkSetup(root, { platforms });
  for (const problem of problems) console.error(`✖ ${problem}`);
  if (problems.length === 0) console.log(`✔ Ready to build for ${platforms.join(' and ')}.`);
  // Only the platform being built is a hard requirement.
  return problems.length > 0 && check !== undefined ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main();
