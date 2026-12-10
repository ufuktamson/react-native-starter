#!/usr/bin/env node
// Sets the marketing version (iOS CFBundleShortVersionString, Android versionName) in
// app.config.ts and both native projects. Build numbers (CFBundleVersion, versionCode) belong
// to the release pipeline and are not changed here.
//
//   npm run app:version -- 1.2.0
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/;

export function validateVersion(version) {
  if (typeof version !== 'string' || !VERSION.test(version)) {
    return 'The version must be MAJOR.MINOR.PATCH with numbers only (for example 1.2.0)';
  }
  return null;
}

function replaceOnce(text, pattern, replacement, what) {
  const matches = text.match(new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`));
  if (matches?.length !== 1) {
    throw new Error(`Expected exactly one ${what}, found ${matches?.length ?? 0}`);
  }
  return text.replace(pattern, replacement);
}

export const setConfigVersion = (text, version) =>
  replaceOnce(text, /^(\s*version: )'[^']*',$/m, `$1'${version}',`, 'version in app.config.ts');

export const setPlistVersion = (text, version) =>
  replaceOnce(
    text,
    /(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]*(<\/string>)/,
    `$1${version}$2`,
    'CFBundleShortVersionString in Info.plist',
  );

export const setGradleVersion = (text, version) =>
  replaceOnce(text, /^(\s*versionName )"[^"]*"$/m, `$1"${version}"`, 'versionName in build.gradle');

export function setAppVersion(root, version) {
  const problem = validateVersion(version);
  if (problem) throw new Error(problem);
  const { name } = JSON.parse(readFileSync(path.join(root, 'app.identity.json'), 'utf8'));
  const targets = [
    ['app.config.ts', setConfigVersion],
    [`ios/${name}/Info.plist`, setPlistVersion],
    ['android/app/build.gradle', setGradleVersion],
  ];
  // Read and transform everything first, so a failure leaves every file untouched.
  const updates = targets.map(([file, update]) => {
    const full = path.join(root, file);
    return [full, update(readFileSync(full, 'utf8'), version)];
  });
  for (const [full, contents] of updates) writeFileSync(full, contents);
  return targets.map(([file]) => file);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = process.argv[2];
  try {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const files = setAppVersion(root, version);
    console.log(`[app:version] Set ${version} in ${files.join(', ')}`);
  } catch (error) {
    console.error(`[app:version] ${error.message}\nUsage: npm run app:version -- <x.y.z>`);
    process.exitCode = 1;
  }
}
