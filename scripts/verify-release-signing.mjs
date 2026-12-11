#!/usr/bin/env node
// Verifies Android release signing end to end (docs/release-signing.md):
//   1. Without credentials, assembleRelease and bundleRelease fail and name the missing values.
//   2. With a disposable keystore (generated outside the repository), both succeed.
//   3. The APK (apksigner) and AAB (keytool -printcert -jarfile) carry the disposable key's
//      SHA-256 fingerprint, which differs from android/app/debug.keystore.
//   4. The disposable keystore is deleted and git status shows no keystore or credential file.
//
// Requires JDK 17+ (keytool), the Android SDK with the project's Build-Tools (apksigner), and
// ANDROID_HOME. Node.js built-ins only. Never uses or prints real signing credentials.
//
//   npm run verify:release-signing
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const android = path.join(root, 'android');
const gradlew = path.join(android, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
const SIGNING_VARS = [
  'APP_RELEASE_STORE_FILE',
  'APP_RELEASE_STORE_PASSWORD',
  'APP_RELEASE_KEY_ALIAS',
  'APP_RELEASE_KEY_PASSWORD',
];

const log = (message) => console.log(`[verify:release-signing] ${message}`);

function exec(command, args, { cwd = root, env = {}, allowFailure = false } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, ...env },
  });
  if (result.error) throw result.error;
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  if (result.status !== 0 && !allowFailure) {
    throw new Error(
      `${command} ${args.join(' ')} failed (exit ${result.status})\n${output.slice(-4000)}`,
    );
  }
  return { status: result.status, output };
}

/** Extracts SHA-256 certificate fingerprints, normalized to upper-case hex without separators. */
export function sha256Fingerprints(output) {
  const fingerprints = new Set();
  for (const match of output.matchAll(/SHA-?256[^:\n]*:\s*([0-9A-Fa-f:]{64,95})/g)) {
    fingerprints.add(match[1].replaceAll(':', '').toUpperCase());
  }
  return [...fingerprints];
}

function findApksigner() {
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (!sdk) throw new Error('ANDROID_HOME is not set');
  const buildTools = path.join(sdk, 'build-tools');
  const versions = existsSync(buildTools) ? readdirSync(buildTools).sort().reverse() : [];
  for (const version of versions) {
    const candidate = path.join(
      buildTools,
      version,
      process.platform === 'win32' ? 'apksigner.bat' : 'apksigner',
    );
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`apksigner not found under ${buildTools}`);
}

function withoutSigningEnv() {
  return Object.fromEntries(SIGNING_VARS.map((name) => [name, '']));
}

export function verifyReleaseIdentity({ androidApplicationId }) {
  if (typeof androidApplicationId !== 'string' || !androidApplicationId) {
    throw new Error(
      'Set androidApplicationId in app.identity.json before verifying release signing.',
    );
  }
  if (/^test\.example(?:\.|$)/i.test(androidApplicationId)) {
    throw new Error(
      'Replace the temporary Android ID in app.identity.json before verifying release signing.',
    );
  }
}

function main() {
  verifyReleaseIdentity(JSON.parse(readFileSync(path.join(root, 'app.identity.json'), 'utf8')));
  const apksigner = findApksigner();
  const temp = mkdtempSync(path.join(tmpdir(), 'release-signing-'));
  try {
    log('1/4 Release tasks without credentials must fail');
    for (const task of ['assembleRelease', 'bundleRelease']) {
      const { status, output } = exec(gradlew, [task, '--console=plain'], {
        cwd: android,
        env: withoutSigningEnv(),
        allowFailure: true,
      });
      const named = SIGNING_VARS.every((name) => output.includes(name));
      if (status === 0 || !output.includes('Release signing is not configured') || !named) {
        throw new Error(`${task} without credentials did not fail with the expected message`);
      }
      log(`  ${task}: failed as expected, naming ${SIGNING_VARS.join(', ')}`);
    }

    log('2/4 Generate a disposable keystore outside the repository and build');
    const keystore = path.join(temp, 'disposable-release.jks');
    const password = randomBytes(18).toString('base64url');
    exec('keytool', [
      '-genkeypair',
      '-noprompt',
      '-keystore',
      keystore,
      '-storetype',
      'PKCS12',
      '-alias',
      'disposable-release',
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '1',
      '-dname',
      'CN=Disposable Release Verification',
      '-storepass',
      password,
      '-keypass',
      password,
    ]);
    const env = {
      APP_RELEASE_STORE_FILE: keystore,
      APP_RELEASE_STORE_PASSWORD: password,
      APP_RELEASE_KEY_ALIAS: 'disposable-release',
      APP_RELEASE_KEY_PASSWORD: password,
    };
    exec(gradlew, ['assembleRelease', 'bundleRelease', '--console=plain'], { cwd: android, env });
    log('  assembleRelease and bundleRelease succeeded');

    log('3/4 Compare certificate fingerprints');
    const [expected] = sha256Fingerprints(
      exec('keytool', ['-list', '-v', '-keystore', keystore, '-storepass', password]).output,
    );
    const [debug] = sha256Fingerprints(
      exec('keytool', [
        '-list',
        '-v',
        '-keystore',
        path.join(android, 'app', 'debug.keystore'),
        '-storepass',
        'android',
      ]).output,
    );
    const apk = path.join(android, 'app/build/outputs/apk/release/app-release.apk');
    const aab = path.join(android, 'app/build/outputs/bundle/release/app-release.aab');
    const apkPrints = sha256Fingerprints(exec(apksigner, ['verify', '--print-certs', apk]).output);
    const aabPrints = sha256Fingerprints(exec('keytool', ['-printcert', '-jarfile', aab]).output);
    for (const [label, prints] of [
      ['APK', apkPrints],
      ['AAB', aabPrints],
    ]) {
      if (prints.length !== 1 || prints[0] !== expected) {
        throw new Error(`${label} is not signed with the disposable key: ${prints.join(', ')}`);
      }
      if (prints[0] === debug) throw new Error(`${label} is signed with the debug keystore`);
      log(`  ${label}: SHA-256 ${prints[0]} (disposable key; debug key is ${debug})`);
    }
  } finally {
    log('4/4 Delete the disposable keystore and check git status');
    rmSync(temp, { recursive: true, force: true });
  }
  const status = exec(
    'git',
    ['status', '--porcelain=v1', '--untracked-files=all', '--ignored'],
    {},
  ).output;
  const leaked = status
    .split('\n')
    .filter((line) => /\.(jks|keystore|p12|pem|key)$|gradle\.properties$/.test(line))
    .filter((line) => !line.endsWith('android/app/debug.keystore'));
  if (leaked.length > 0)
    throw new Error(`Credential files in the working tree:\n${leaked.join('\n')}`);
  log('PASS');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`[verify:release-signing] FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
