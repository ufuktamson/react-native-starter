#!/usr/bin/env node
// Checks every valid selection of optional modules without installing anything: each selection
// is staged exactly as `npm run init` stages it (stageProject), linked to this checkout's
// node_modules, and run through the gates that module removal can break: formatting as init
// does, lint, typecheck, Knip, the script tests and the residue check. npm install, native
// regeneration (expo prebuild) and the native identity check stay with the real initializer,
// which CI runs for the full and minimal profiles; --tests adds Jest with coverage thresholds.
//
//   npm run check:modules                     every valid selection
//   npm run check:modules -- --only auth      one selection ("" for none)
//   npm run check:modules -- --jobs 2         parallel selections (default 2)
//   npm run check:modules -- --tests          also npm run test:coverage
//
// Uncommitted changes to tracked files are included (git stash create); nothing is written to
// the working tree. Setup-only: removed by initialization.
import { readFileSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  findResidue,
  moduleSelectionProblems,
  stageProject,
  validModuleSelections,
} from './init-project.mjs';
import { npmCommand, npxCommand, run, runStreaming } from './lib/process.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const manifest = readJson('starter.modules.json');
const previousIdentity = readJson('app.identity.json');
const baseInputs = readJson('.github/ci/init-minimal.json');

// Rewritten by steps 4 (npm install reconciles the lockfile) and 5 (expo prebuild --clean
// regenerates the native projects from app.config.ts), which this check does not run.
const REGENERATED = ['package-lock.json:', 'ios/', 'android/'];

// [name, command, args, prerequisite: later checks are meaningless if it fails]
const CHECKS = [
  ['format', npxCommand, ['prettier', '--write', '--log-level', 'warn', '.'], true],
  ['lint', npmCommand, ['run', 'lint']],
  ['typecheck', npmCommand, ['run', 'typecheck']],
  ['knip', npmCommand, ['run', 'knip']],
  ['script tests', npmCommand, ['run', 'test:scripts']],
];
const TESTS = ['tests', npmCommand, ['run', 'test:coverage']];

function parseArgs(argv) {
  const args = { only: undefined, jobs: 2, tests: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--only') {
      args.only = (argv[++index] ?? '')
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean);
    } else if (arg === '--jobs') args.jobs = Math.max(1, Number(argv[++index]) || 1);
    else if (arg === '--tests') args.tests = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

async function checkSelection(head, kept, checks) {
  const removed = Object.keys(manifest.modules).filter((name) => !kept.includes(name));
  const inputs = { ...baseInputs, modules: kept };
  const { staging, project } = stageProject(
    root,
    head,
    inputs,
    { kept, removed },
    manifest,
    previousIdentity,
    { quiet: true },
  );
  const failures = [];
  try {
    symlinkSync(path.join(root, 'node_modules'), path.join(project, 'node_modules'), 'dir');
    for (const [name, command, args, prerequisite] of checks) {
      try {
        await runStreaming(command, args, { cwd: project });
      } catch (error) {
        failures.push({ name, output: error.output ?? error.message });
        if (prerequisite) return failures;
      }
    }
    const residue = findResidue(project, { manifest, removed, previousIdentity }).filter(
      (finding) => !REGENERATED.some((prefix) => finding.startsWith(prefix)),
    );
    if (residue.length > 0) failures.push({ name: 'residue', output: residue.join('\n') });
    return failures;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.only) {
    const problems = moduleSelectionProblems(manifest, args.only);
    if (problems.length > 0) {
      console.error(`Invalid selection:\n  - ${problems.join('\n  - ')}`);
      return 2;
    }
  }
  const selections = args.only ? [args.only] : validModuleSelections(manifest);
  const checks = args.tests ? [...CHECKS, TESTS] : CHECKS;
  const head =
    run('git', ['stash', 'create'], { cwd: root }) ||
    run('git', ['rev-parse', 'HEAD'], { cwd: root });
  console.log(
    `Checking ${selections.length} module selection(s) of ${head.slice(0, 12)}, ${args.jobs} at a time`,
  );
  const failures = [];
  let next = 0;
  const worker = async () => {
    while (next < selections.length) {
      const kept = selections[next++];
      const label = kept.length > 0 ? kept.join(',') : '(none)';
      const started = Date.now();
      const result = await checkSelection(head, kept, checks);
      const seconds = Math.round((Date.now() - started) / 1000);
      if (result.length > 0) {
        failures.push(...result.map((failure) => ({ label, ...failure })));
        const names = result.map((failure) => failure.name).join(', ');
        console.log(`FAIL ${label} (${names}; ${seconds}s)`);
      } else console.log(`PASS ${label} (${seconds}s)`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(args.jobs, selections.length) }, worker));
  for (const failure of failures) {
    const output = failure.output.trim().split('\n').slice(-30).join('\n');
    console.log(`\n--- ${failure.label}: ${failure.name}\n${output}`);
  }
  const failed = new Set(failures.map((failure) => failure.label)).size;
  console.log(`\n${selections.length - failed} of ${selections.length} selections passed`);
  return failures.length === 0 ? 0 : 1;
}

process.exitCode = await main();
