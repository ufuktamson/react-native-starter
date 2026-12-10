#!/usr/bin/env node
// Native drift check (ADR-0006): proves that ios/ and android/ in HEAD are exactly what
// `expo prebuild --clean` generates from app.config.ts, so regeneration cannot lose custom
// native work. Runs in a disposable Git worktree of HEAD and never touches the working tree.
//
// Usage: npm run check:native            exit 0 = no drift, 1 = drift, 2 = could not run
// Setup-only: removed from generated projects by `npm run init`.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { npmCommand, npxCommand, run, runRaw, runStreaming } from './lib/process.mjs';

export const NATIVE_DIRS = ['ios', 'android'];

/**
 * Paths that prebuild does not own and that may legitimately differ. Keep this list short and
 * documented in docs/architecture.md; every entry weakens the check.
 */
export const EXCLUDED_PATHS = [];

/** Parses `git status --porcelain=v1` output into classified native paths. */
export function parsePorcelain(output) {
  return output
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const code = line.slice(0, 2);
      const file = line.slice(3).replace(/^"|"$/g, '');
      return { code, file };
    });
}

/** Describes what regeneration did to a committed path. */
export function classifyRegeneration({ code }) {
  if (code === '??') return 'added by regeneration (committed tree is missing this generated file)';
  if (code.includes('D'))
    return 'deleted by regeneration (committed file that prebuild does not generate)';
  return 'modified by regeneration (committed content differs from generated output)';
}

/** Describes a local, uncommitted change in the user's working tree. */
export function classifyLocalChange({ code }) {
  if (code === '??') return 'untracked';
  if (code.includes('D')) return 'deleted, not committed';
  return 'modified, not committed';
}

const SHELL_PHASE = /\b([0-9A-F]{24}) \/\* (.+?) \*\/ = \{\s*isa = PBXShellScriptBuildPhase;/g;

/**
 * Some config plugins (expo-dev-launcher in SDK 58) add Xcode shell script build phases with a
 * random object ID on every prebuild (finding A-RN2). Replacing those IDs with the phase name
 * makes two otherwise identical projects compare equal; any other difference still counts.
 */
export function normalizePbxproj(text) {
  const ids = new Map();
  for (const match of text.matchAll(SHELL_PHASE)) ids.set(match[1], match[2]);
  let normalized = text;
  for (const [id, name] of ids) normalized = normalized.replaceAll(id, `PHASE<${name}>`);
  return normalized;
}

function isExcluded(file) {
  return EXCLUDED_PATHS.some((excluded) => file === excluded || file.startsWith(`${excluded}/`));
}

/**
 * Runs the check. Returns { drift, localChanges }; throws when the check itself cannot run.
 * `log` receives progress lines; `verbose` streams npm and prebuild output too.
 */
export async function checkNativeDrift({
  cwd = process.cwd(),
  log = () => {},
  verbose = false,
} = {}) {
  const root = run('git', ['rev-parse', '--show-toplevel'], { cwd });
  const head = run('git', ['rev-parse', 'HEAD'], { cwd: root });

  // Read-only look at the user's own uncommitted native changes; the check below ignores them.
  const localChanges = parsePorcelain(
    runRaw('git', ['status', '--porcelain=v1', '--untracked-files=all', '--', ...NATIVE_DIRS], {
      cwd: root,
    }),
  );

  const tempRoot = mkdtempSync(path.join(tmpdir(), 'native-drift-'));
  const worktree = path.join(tempRoot, 'worktree');
  const env = { CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_NO_GIT_STATUS: '1' };
  const stream = verbose ? (text) => process.stdout.write(text) : undefined;
  let added = false;
  try {
    log(`Creating a disposable worktree of ${head.slice(0, 12)} in ${tempRoot}`);
    run('git', ['worktree', 'add', '--detach', '--quiet', worktree, head], { cwd: root });
    added = true;

    log('Installing dependencies in the worktree (npm ci)');
    await runStreaming(npmCommand, ['ci', '--no-audit', '--no-fund'], {
      cwd: worktree,
      env,
      log: stream,
    });

    log('Regenerating native projects (expo prebuild --clean --no-install)');
    await runStreaming(npxCommand, ['expo', 'prebuild', '--clean', '--no-install'], {
      cwd: worktree,
      env,
      log: stream,
    });

    const drift = parsePorcelain(
      runRaw('git', ['status', '--porcelain=v1', '--untracked-files=all', '--', ...NATIVE_DIRS], {
        cwd: worktree,
      }),
    )
      .filter((entry) => !isExcluded(entry.file))
      .filter((entry) => {
        if (entry.code !== ' M' || !entry.file.endsWith('.pbxproj')) return true;
        const committed = runRaw('git', ['show', `HEAD:${entry.file}`], { cwd: worktree });
        const generated = readFileSync(path.join(worktree, entry.file), 'utf8');
        return normalizePbxproj(committed) !== normalizePbxproj(generated);
      });
    return { head, drift, localChanges };
  } finally {
    if (added) {
      try {
        run('git', ['worktree', 'remove', '--force', worktree], { cwd: root });
      } catch {
        // Fall through to the directory removal and prune below.
      }
    }
    rmSync(tempRoot, { recursive: true, force: true });
    run('git', ['worktree', 'prune'], { cwd: root });
  }
}

async function main() {
  const verbose = process.argv.includes('--verbose');
  const log = (line) => console.log(`[check:native] ${line}`);
  let result;
  try {
    result = await checkNativeDrift({ log, verbose });
  } catch (error) {
    console.error(`[check:native] The check could not run: ${error.message}`);
    if (error.output && !verbose) console.error(error.output.split('\n').slice(-30).join('\n'));
    process.exit(2);
  }

  if (result.localChanges.length > 0) {
    console.warn('\n[check:native] Warning: uncommitted native changes in your working tree.');
    console.warn('These are not part of HEAD, were not checked and were not modified:');
    for (const entry of result.localChanges) {
      console.warn(`  ${entry.file}  (${classifyLocalChange(entry)})`);
    }
  }

  if (result.drift.length === 0) {
    console.log(
      `\n[check:native] PASS: ios/ and android/ in ${result.head.slice(0, 12)} match prebuild output.`,
    );
    return;
  }
  console.error(
    `\n[check:native] FAIL: ${result.drift.length} native path(s) differ from prebuild output:`,
  );
  for (const entry of result.drift) {
    console.error(`  ${entry.file}  (${classifyRegeneration(entry)})`);
  }
  console.error(
    '\nMove native customizations into a config plugin in plugins/ and regenerate, or, in a generated\n' +
      'project, stop running prebuild --clean (native directories are project-owned after init).',
  );
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
