#!/usr/bin/env node
// Initializes a project from this starter: app identity, optional modules, regenerated native
// projects. Stage, verify, apply (ADR-0011). Node.js built-ins only.
//
//   npm run init                                   interactive
//   npm run init -- --config init.json [--yes]    non-interactive (CI, create-tamson-app)
//   npm run init -- --config init.json --dry-run  steps 1-2 and the plan; nothing is written
//
// The script never commits, pushes, contacts hosted services, writes credentials, or runs
// git reset, git clean or git checkout. Setup-only: it removes itself at the end.
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkNativeDrift } from './check-native-drift.mjs';
import {
  deriveInputs,
  toAppId,
  toNativeName,
  toScheme,
  toSlug,
  validateAppId,
  validateDisplayName,
  validateInputs,
  validateName,
  validatePackageName,
  validateScheme,
  validateSlug,
} from './lib/identity.mjs';
import { createPrompter, PromptCancelled } from './lib/prompt.mjs';
import { apiUrlProblem, createEnv } from './setup-env.mjs';

/** The Tamson NestJS API after its own `npm run setup`, as an iOS simulator reaches it. */
const LOCAL_API_URL = 'http://localhost:4000';
/** `npm run auth:stub`, as an iOS simulator reaches it. */
const STUB_API_URL = 'http://localhost:4010';
import { npmCommand, npxCommand, run, runRaw, runStreaming } from './lib/process.mjs';

const MANIFEST = 'starter.modules.json';
const MARKER_FILE = '.starter-kit.json';
const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.yml',
  '.yaml',
  '.xml',
  '.gradle',
  '.kts',
  '.kt',
  '.swift',
  '.plist',
  '.properties',
  '.txt',
  '.env',
  '.example',
  '.h',
  '.m',
  '.mm',
  '.pbxproj',
  '.xcscheme',
  '.storyboard',
  '',
]);
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'Pods',
  'build',
  '.gradle',
  '.expo',
  'coverage',
]);

// --- Pure text transformations (unit tested) -------------------------------------------------

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Applies `@module <name>` markers. Removed modules lose their tagged lines and blocks; kept
 * modules keep their code and lose only the marker comments.
 */
export function applyModuleMarkers(text, { removed = [], kept = [] }) {
  if (!text.includes('@module')) return text;
  const lines = text.split('\n');
  const output = [];
  let skipping = null;
  for (const line of lines) {
    const block = line.match(/@module ([\w-]+):(start|end)\b/);
    if (block) {
      const [, name, edge] = block;
      if (removed.includes(name)) {
        if (edge === 'start') skipping = name;
        else if (skipping === name) skipping = null;
        continue;
      }
      if (kept.includes(name)) continue; // drop the marker line itself
    }
    if (skipping) continue;
    const tag = line.match(/@module ([\w-]+)(?!:)/);
    if (tag && removed.includes(tag[1])) continue;
    if (tag && kept.includes(tag[1])) {
      output.push(stripMarkerComment(line, tag[1]));
      continue;
    }
    output.push(line);
  }
  if (skipping) throw new Error(`Unterminated @module ${skipping}:start block`);
  return output.join('\n');
}

function stripMarkerComment(line, name) {
  const marker = escapeRegExp(`@module ${name}`);
  return line
    .replace(new RegExp(`\\s*\\/\\/\\s*${marker}\\s*$`), '')
    .replace(new RegExp(`\\s*#\\s*${marker}\\s*$`), '')
    .replace(new RegExp(`\\s*\\{?\\/\\*\\s*${marker}\\s*\\*\\/\\}?\\s*$`), '')
    .replace(new RegExp(`\\s*<!--\\s*${marker}\\s*-->`, 'g'), '');
}

/** Removes `@setup:start` ... `@setup:end` blocks (template-only content). */
export function removeSetupBlocks(text) {
  if (!text.includes('@setup:')) return text;
  const output = [];
  let skipping = false;
  for (const line of text.split('\n')) {
    if (/@setup:start\b/.test(line)) {
      skipping = true;
      continue;
    }
    if (/@setup:end\b/.test(line)) {
      skipping = false;
      continue;
    }
    if (!skipping) output.push(line);
  }
  if (skipping) throw new Error('Unterminated @setup:start block');
  return output.join('\n');
}

/** Ordered replacements from the starter's identity to the new one, most specific first. */
export function identityReplacements(previous, next) {
  const pairs = [
    [previous.iosBundleIdentifier, next.iosBundleIdentifier],
    [previous.androidApplicationId, next.androidApplicationId],
    [`${previous.scheme}://`, `${next.scheme}://`],
    [previous.name, next.name],
    [previous.displayName, next.displayName],
    [previous.scheme, next.scheme],
  ];
  const seen = new Set();
  return pairs.filter(([from]) => {
    if (seen.has(from)) return false;
    seen.add(from);
    return true;
  });
}

export function replaceIdentity(text, replacements) {
  let result = text;
  for (const [from, to] of replacements) result = result.split(from).join(to);
  return result;
}

export function setPackageMetadata(pkg, inputs, removedModules, manifest) {
  const next = JSON.parse(JSON.stringify(pkg));
  next.name = inputs.packageName;
  next.version = '0.1.0';
  next.description = inputs.description;
  next.author = inputs.copyrightHolder;
  for (const name of removedModules) {
    const module = manifest.modules[name];
    for (const dependency of module.packages ?? []) {
      delete next.dependencies?.[dependency];
      delete next.devDependencies?.[dependency];
    }
    for (const script of module.scripts ?? []) delete next.scripts?.[script];
  }
  return next;
}

export function setCopyright(license, holder, year) {
  return license.replace(/^Copyright \(c\) .*$/m, () => `Copyright (c) ${year} ${holder}`);
}

/** Replaces the first level-one heading and the paragraph after it. */
export function setReadmeTitle(readme, title, description) {
  return readme.replace(
    /^# .*\n(?:\n(?!#)[^\n]+(?:\n[^\n#][^\n]*)*)?/m,
    `# ${title}\n\n${description}`,
  );
}

/**
 * Problems with a selection of optional modules to keep: unknown or repeated names, and kept
 * modules whose dependencies are not kept (`dependsOn` in starter.modules.json).
 */
export function moduleSelectionProblems(manifest, kept) {
  const known = Object.keys(manifest.modules);
  const problems = [];
  for (const [index, name] of kept.entries()) {
    if (kept.indexOf(name) !== index) {
      problems.push(`Module "${name}" is listed twice`);
      continue;
    }
    if (!manifest.modules[name]) {
      problems.push(`Unknown module "${name}" (modules: ${known.join(', ')})`);
    }
    for (const dependency of manifest.modules[name]?.dependsOn ?? []) {
      if (!kept.includes(dependency)) {
        problems.push(
          `Module "${name}" requires "${dependency}": keep "${dependency}" too, or remove "${name}"`,
        );
      }
    }
  }
  return problems;
}

/** Every valid selection of optional modules, in manifest order (used by the module matrix). */
export function validModuleSelections(manifest) {
  const names = Object.keys(manifest.modules);
  const selections = [];
  for (let mask = 0; mask < 2 ** names.length; mask += 1) {
    const kept = names.filter((_, bit) => mask & (2 ** bit));
    if (moduleSelectionProblems(manifest, kept).length === 0) selections.push(kept);
  }
  return selections;
}

/** Modules each profile keeps; "custom" is any other selection. */
export function profileModules(manifest, profile) {
  const all = Object.keys(manifest.modules);
  if (profile === 'full') return all;
  if (profile === 'minimal') return [];
  if (profile === 'recommended') return all.filter((name) => manifest.modules[name].recommended);
  throw new Error(`Unknown profile "${profile}"`);
}

export function deriveProfile(manifest, keptModules) {
  const same = (profile) => profileModules(manifest, profile).join() === keptModules.join();
  // Full first: when every module is recommended, the full profile keeps its name.
  return ['full', 'minimal', 'recommended'].find(same) ?? 'custom';
}

/**
 * Selecting a module also selects what it needs; deselecting one also deselects what needs it.
 * Returns the selection in manifest order.
 */
export function toggleModule(manifest, kept, name, on) {
  const next = new Set(kept);
  const visit = (current) => {
    if (on ? next.has(current) : !next.has(current)) return;
    if (on) next.add(current);
    else next.delete(current);
    const related = on
      ? (manifest.modules[current].dependsOn ?? [])
      : Object.keys(manifest.modules).filter((other) =>
          (manifest.modules[other].dependsOn ?? []).includes(current),
        );
    for (const other of related) visit(other);
  };
  visit(name);
  return Object.keys(manifest.modules).filter((module) => next.has(module));
}

/**
 * The profile menu: Recommended, Full, Minimal and Custom, without entries that would repeat
 * another one's modules (with a single optional module, Recommended equals Full).
 */
export function profileChoices(manifest) {
  const names = Object.keys(manifest.modules);
  const titles = (list) => list.map((name) => manifest.modules[name].title).join(', ');
  const choices = [
    { value: 'recommended', label: 'Recommended' },
    { value: 'full', label: 'Full' },
    { value: 'minimal', label: 'Minimal' },
  ].map((choice) => {
    const modules = profileModules(manifest, choice.value);
    return { ...choice, modules, description: modules.length > 0 ? `${titles(modules)}.` : '' };
  });
  // A profile identical to an earlier one is merged into it, and the earlier one names it.
  const unique = [];
  for (const choice of choices) {
    const same = unique.find((other) => other.modules.join() === choice.modules.join());
    if (same) same.description = `${same.description} Same as ${choice.label}.`.trim();
    else unique.push(choice);
  }
  if (names.length > 1) {
    unique.push({ value: 'custom', label: 'Custom', description: 'Choose each feature yourself.' });
  }
  return unique;
}

// --- File helpers ----------------------------------------------------------------------------

function isTextFile(file) {
  const base = path.basename(file);
  if (base.startsWith('.') && !base.includes('.', 1)) return true; // .gitignore, .npmrc
  return TEXT_EXTENSIONS.has(path.extname(file));
}

function walk(dir, base = dir, skip = SKIP_DIRS) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skip.has(entry.name)) files.push(...walk(path.join(dir, entry.name), base, skip));
    } else if (entry.isFile()) {
      files.push(path.relative(base, path.join(dir, entry.name)));
    }
  }
  return files;
}

function transformTextFiles(root, transform, { exclude = () => false } = {}) {
  for (const file of walk(root)) {
    if (exclude(file) || !isTextFile(file)) continue;
    const full = path.join(root, file);
    const before = readFileSync(full, 'utf8');
    const after = transform(before, file);
    if (after !== before) writeFileSync(full, after);
  }
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function removeEmptyParents(root, file) {
  let dir = path.dirname(path.join(root, file));
  while (dir.startsWith(root) && dir !== root) {
    try {
      if (readdirSync(dir).length > 0) return;
      rmdirSync(dir);
    } catch {
      return;
    }
    dir = path.dirname(dir);
  }
}

/** Files of the staged project that git would track: honors .gitignore, skips node_modules. */
function listProjectFiles(project) {
  run('git', ['init', '--quiet'], { cwd: project });
  const files = run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: project,
  });
  rmSync(path.join(project, '.git'), { recursive: true, force: true });
  return files.split('\0').filter(Boolean);
}

// --- Inputs ----------------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    config: null,
    dryRun: false,
    yes: false,
    allowDifferentIds: false,
    keepStaging: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--config') args.config = argv[++index];
    else if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--yes') args.yes = true;
    else if (arg === '--allow-different-ids') args.allowDifferentIds = true;
    else if (arg === '--keep-staging') args.keepStaging = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

const firstProblem = (problems) => problems[0];

async function promptModules(prompter, manifest) {
  const choices = profileChoices(manifest);
  choices.find((choice) => choice.value === 'minimal').description =
    'No optional features: settings, themes and languages only.';
  const profile = await prompter.select('Which features do you want?', choices);
  if (profile !== 'custom') return profileModules(manifest, profile);
  return prompter.multiSelect(
    'Choose the features to keep',
    Object.keys(manifest.modules).map((name) => ({
      value: name,
      label: manifest.modules[name].title,
      description: manifest.modules[name].description,
    })),
    {
      initial: profileModules(manifest, 'recommended'),
      toggle: (kept, name, on) => toggleModule(manifest, kept, name, on),
      validate: (kept) => moduleSelectionProblems(manifest, kept)[0],
    },
  );
}

async function promptInputs(manifest, prompter) {
  prompter.heading('Set up your React Native app');
  prompter.note(
    'A few questions; press Enter to accept a suggestion. Identifiers are derived for you.',
  );
  const displayName = await prompter.text('App name', {
    hint: 'Shown under the app icon, e.g. "Acme Field".',
    validate: (value) =>
      firstProblem(validateDisplayName(value)) ??
      (toSlug(value) ? undefined : 'Use at least one Latin letter or digit'),
  });
  const description = await prompter.text('One-sentence description', {
    initial: `${displayName}, a mobile app built with Expo and React Native.`,
    hint: 'Used in README.md and package.json.',
    validate: (value) => (value ? undefined : 'A description is required'),
  });
  const copyrightHolder = await prompter.text('Copyright holder', {
    hint:
      "Who owns this code: your full name, or your company's legal name. It goes into the MIT " +
      'LICENSE as "Copyright (c) <year> <holder>". Ask your employer or client if unsure.',
    validate: (value) => (value ? undefined : 'Enter the owner as it should appear in LICENSE'),
  });
  let slug = toSlug(displayName);
  const domain = await prompter.text("Your organization's domain", {
    hint:
      'App stores identify the app by this domain reversed, e.g. acme.com gives ' +
      `com.acme.${slug.replaceAll('-', '')}. Use a domain you or your company control; the ` +
      'identifier cannot change once the app is published. No domain? One you own, such as ' +
      'your-name.github.io, works too.',
    validate: (value) => {
      const id = toAppId(value, slug);
      if (!id) return 'Enter a domain such as acme.com';
      return firstProblem(validateAppId(id, 'The resulting identifier'));
    },
  });
  const modules = await promptModules(prompter, manifest);
  let localApiUrl;
  if (modules.includes('auth')) {
    localApiUrl = await prompter.select('Which API should sign-in use during development?', [
      {
        value: LOCAL_API_URL,
        label: 'Tamson NestJS API',
        description: `The API from create-tamson-app, at ${LOCAL_API_URL} (its default).`,
      },
      {
        value: STUB_API_URL,
        label: 'Built-in stub',
        description: 'No backend needed: run "npm run auth:stub" beside the app.',
      },
      { value: 'other', label: 'Another URL' },
    ]);
    if (localApiUrl === 'other') {
      localApiUrl = await prompter.text('API URL', {
        initial: LOCAL_API_URL,
        validate: apiUrlProblem,
      });
    }
  }

  let name = toNativeName(displayName);
  let scheme = toScheme(slug);
  let appId = toAppId(domain, slug);
  let packageName = slug;
  prompter.note(
    `Technical settings: app ID ${appId}, native project ${name}, URL scheme ${scheme}://, ` +
      `Expo slug and npm package ${slug}.`,
  );
  const review = await prompter.select('Technical settings', [
    { value: false, label: 'Use these suggestions', description: 'Recommended.' },
    { value: true, label: 'Review and change them' },
  ]);
  if (review) {
    appId = await prompter.text('App identifier (iOS bundle ID and Android application ID)', {
      initial: appId,
      hint: 'Lowercase reverse-DNS; the same on both platforms.',
      validate: (value) => firstProblem(validateAppId(value)),
    });
    name = await prompter.text('Native project name', {
      initial: name,
      hint: 'PascalCase; names the Xcode project and the Android Gradle project.',
      validate: (value) => firstProblem(validateName(value)),
    });
    slug = await prompter.text('Expo slug', {
      initial: slug,
      validate: (value) => firstProblem(validateSlug(value)),
    });
    scheme = await prompter.text('URL scheme for deep links', {
      initial: toScheme(slug),
      hint: 'Links such as <scheme>://settings open the app.',
      validate: (value) => firstProblem(validateScheme(value)),
    });
    packageName = await prompter.text('npm package name', {
      initial: slug,
      validate: (value) => firstProblem(validatePackageName(value)),
    });
  }
  return {
    name,
    displayName,
    slug,
    scheme,
    androidApplicationId: appId,
    iosBundleIdentifier: appId,
    packageName,
    description,
    copyrightHolder,
    modules,
    ...(localApiUrl ? { localApiUrl } : {}),
  };
}

// --- Lifecycle -------------------------------------------------------------------------------

class StepError extends Error {
  constructor(step, message, output) {
    super(message);
    this.step = step;
    this.output = output;
  }
}

const log = (message) => console.log(`[init] ${message}`);
const step = (number, title) => console.log(`\n[init] Step ${number}/8: ${title}`);

function satisfiesEngine(version) {
  const [major, minor] = version.split('.').map(Number);
  return major === 26 && minor >= 15;
}

function stepValidate(args, inputs, manifest) {
  step(1, 'Validate inputs and prerequisites');
  const problems = [];
  if (!satisfiesEngine(process.versions.node)) {
    problems.push(`Node.js >=26.15.0 <27 is required (running ${process.versions.node})`);
  }
  for (const [tool, toolArgs] of [
    ['git', ['--version']],
    [npmCommand, ['--version']],
  ]) {
    try {
      run(tool, toolArgs);
    } catch {
      problems.push(`${tool} is required on PATH`);
    }
  }
  const allowDifferentIds = args.allowDifferentIds || inputs.allowDifferentIds === true;
  const result = validateInputs(inputs, { allowDifferentIds });
  problems.push(...result.problems);
  const kept = Array.isArray(inputs.modules) ? inputs.modules : [];
  problems.push(...moduleSelectionProblems(manifest, kept));
  if (inputs.localApiUrl !== undefined) {
    const issue =
      typeof inputs.localApiUrl === 'string'
        ? apiUrlProblem(inputs.localApiUrl)
        : 'localApiUrl must be a URL';
    if (issue) problems.push(`localApiUrl: ${issue}`);
  }
  if (problems.length > 0) throw new StepError(1, `Invalid input:\n  - ${problems.join('\n  - ')}`);
  for (const warning of result.warnings) log(`Warning: ${warning}`);
  const removed = Object.keys(manifest.modules).filter((name) => !kept.includes(name));
  return { kept, removed, profile: deriveProfile(manifest, kept) };
}

/**
 * Step 2 checks, run again (as step 7) just before applying: the commit is the one that was
 * staged, the tree is clean and the project is not initialized. Returns the verified HEAD.
 */
export function verifyWorkspaceSafety(root, expectedHead) {
  const stepNumber = expectedHead === undefined ? 2 : 7;
  let head;
  try {
    head = run('git', ['rev-parse', '--verify', 'HEAD'], { cwd: root });
  } catch {
    throw new StepError(
      stepNumber,
      'This directory has no commit yet. Commit it once, then run init again:\n' +
        '  git init && git add -A && git commit -m "chore: import starter"',
    );
  }
  if (expectedHead !== undefined && head !== expectedHead) {
    throw new StepError(
      stepNumber,
      'HEAD changed during initialization; no staged files were applied.',
    );
  }
  const status = runRaw('git', ['status', '--porcelain=v1', '--untracked-files=all'], {
    cwd: root,
  });
  if (status.trim() !== '') {
    throw new StepError(
      stepNumber,
      'The working tree must be clean, including untracked files, so that nothing can be lost.\n' +
        `Commit, stash or remove these paths, then run init again:\n${status.trimEnd()}`,
    );
  }
  if (existsSync(path.join(root, MARKER_FILE))) {
    throw new StepError(stepNumber, `${MARKER_FILE} exists: this project was already initialized.`);
  }
  return head;
}

async function stepSafety(root) {
  step(2, 'Verify workspace safety');
  const head = verifyWorkspaceSafety(root);
  log('Running the native drift check (disposable worktree)');
  const drift = await checkNativeDrift({ cwd: root, log: (line) => log(`  ${line}`) });
  if (drift.drift.length > 0) {
    throw new StepError(
      2,
      'Committed ios/ or android/ files differ from what prebuild generates; regeneration would ' +
        `lose them:\n${drift.drift.map((entry) => `  ${entry.file}`).join('\n')}`,
    );
  }
  return head;
}

function stepStage(root, head, inputs, plan, manifest, previousIdentity) {
  step(3, 'Stage the verified commit and remove unselected modules');
  return stageProject(root, head, inputs, plan, manifest, previousIdentity);
}

/**
 * Copies `head` to a temporary directory, removes unselected modules and writes the identity.
 * Native projects are regenerated later (step 5). Also used by the module matrix check
 * (scripts/check-module-matrix.mjs).
 */
export function stageProject(
  root,
  head,
  inputs,
  plan,
  manifest,
  previousIdentity,
  { quiet = false } = {},
) {
  const note = quiet ? () => {} : log;
  const staging = mkdtempSync(path.join(tmpdir(), 'tamson-init-'));
  const project = path.join(staging, 'project');
  mkdirSync(project);
  const archive = path.join(staging, 'head.tar');
  run('git', ['archive', '--format=tar', '-o', archive, head], { cwd: root });
  run('tar', ['-xf', archive, '-C', project]);
  rmSync(archive);
  note(`Staging: ${project}`);

  for (const file of manifest.templateOnly ?? [])
    rmSync(path.join(project, file), { recursive: true, force: true });
  for (const name of plan.removed) {
    for (const file of manifest.modules[name].paths) {
      rmSync(path.join(project, file), { recursive: true, force: true });
    }
    note(`Removed module "${name}"`);
  }

  const identity = {
    name: inputs.name,
    displayName: inputs.displayName,
    slug: inputs.slug,
    scheme: inputs.scheme,
    iosBundleIdentifier: inputs.iosBundleIdentifier,
    androidApplicationId: inputs.androidApplicationId,
    easProjectId: null,
    easOwner: null,
  };
  const replacements = identityReplacements(previousIdentity, identity);
  const setupOnly = manifest.setupOnly.paths;
  const isSetupOnly = (file) =>
    setupOnly.some((entry) => file === entry || file.startsWith(`${entry}/`));
  const native = (file) => file.startsWith('ios/') || file.startsWith('android/');
  // Setup-only files describe the starter itself (and hold marker fixtures); step 8 deletes them.
  // Native projects are regenerated from app.config.ts in step 5.
  transformTextFiles(
    project,
    (text) => replaceIdentity(applyModuleMarkers(text, plan), replacements),
    { exclude: (file) => native(file) || isSetupOnly(file) || file === 'package-lock.json' },
  );

  const readmeFile = path.join(project, 'README.md');
  if (existsSync(readmeFile)) {
    writeFileSync(
      readmeFile,
      setReadmeTitle(readFileSync(readmeFile, 'utf8'), identity.displayName, inputs.description),
    );
  }
  writeJson(path.join(project, 'app.identity.json'), identity);
  const pkgFile = path.join(project, 'package.json');
  writeJson(pkgFile, setPackageMetadata(readJson(pkgFile), inputs, plan.removed, manifest));
  const licenseFile = path.join(project, 'LICENSE');
  writeFileSync(
    licenseFile,
    setCopyright(
      readFileSync(licenseFile, 'utf8'),
      inputs.copyrightHolder,
      new Date().getFullYear(),
    ),
  );
  return { staging, project, identity };
}

async function stepDependencies(project) {
  step(4, 'Reconcile dependencies (npm install, then npm ci)');
  await runStreaming(npmCommand, ['install', '--no-audit', '--no-fund'], { cwd: project });
  await runStreaming(npmCommand, ['ci', '--no-audit', '--no-fund'], { cwd: project });
}

async function stepRegenerate(project) {
  step(5, 'Regenerate native projects in staging (expo prebuild --clean --no-install)');
  const env = { CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_NO_GIT_STATUS: '1' };
  await runStreaming(npxCommand, ['expo', 'prebuild', '--clean', '--no-install'], {
    cwd: project,
    env,
  });
  await runStreaming(npxCommand, ['prettier', '--write', '--log-level', 'warn', '.'], {
    cwd: project,
  });
}

/** Reads the staged native projects and returns a list of identity problems. */
export function verifyNativeIdentity(project, identity) {
  const problems = [];
  const read = (file) => {
    const full = path.join(project, file);
    if (!existsSync(full)) {
      problems.push(`${file} is missing`);
      return '';
    }
    return readFileSync(full, 'utf8');
  };
  const expect = (file, needle, what) => {
    if (!read(file).includes(needle)) problems.push(`${file}: ${what} not found (${needle})`);
  };
  const xml = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const androidPath = identity.androidApplicationId.replaceAll('.', '/');

  const pbxproj = read(`ios/${identity.name}.xcodeproj/project.pbxproj`);
  const bundleIds = [...pbxproj.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = "?([^";]+)"?;/g)].map(
    (match) => match[1],
  );
  if (bundleIds.length === 0 || bundleIds.some((id) => id !== identity.iosBundleIdentifier)) {
    problems.push(
      `project.pbxproj: PRODUCT_BUNDLE_IDENTIFIER is [${bundleIds.join(', ')}], expected ${identity.iosBundleIdentifier}`,
    );
  }
  expect(
    `ios/${identity.name}.xcodeproj/xcshareddata/xcschemes/${identity.name}.xcscheme`,
    `BlueprintName = "${identity.name}"`,
    'Xcode scheme',
  );
  expect(
    `ios/${identity.name}/Info.plist`,
    `<string>${xml(identity.displayName)}</string>`,
    'CFBundleDisplayName',
  );
  expect(`ios/${identity.name}/Info.plist`, `<string>${identity.scheme}</string>`, 'URL scheme');
  expect('ios/Podfile', `target '${identity.name}'`, 'Podfile target');
  expect(
    'android/app/build.gradle',
    `applicationId '${identity.androidApplicationId}'`,
    'applicationId',
  );
  expect('android/app/build.gradle', `namespace '${identity.androidApplicationId}'`, 'namespace');
  for (const file of ['MainActivity.kt', 'MainApplication.kt']) {
    expect(
      `android/app/src/main/java/${androidPath}/${file}`,
      `package ${identity.androidApplicationId}`,
      'Kotlin package',
    );
  }
  expect(
    'android/app/src/main/AndroidManifest.xml',
    `android:scheme="${identity.scheme}"`,
    'URL scheme',
  );
  const strings = read('android/app/src/main/res/values/strings.xml');
  const appName = strings.match(/<string name="app_name">(.*?)<\/string>/)?.[1];
  const decoded = appName
    ?.replace(/\\'/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  if (decoded !== identity.displayName) {
    problems.push(
      `android strings.xml: app_name is "${appName}", expected "${identity.displayName}"`,
    );
  }
  return problems;
}

/** Finds leftovers of removed modules and of the starter identity outside setup-only files. */
export function findResidue(project, { manifest, removed, previousIdentity }) {
  const setupOnly = manifest.setupOnly.paths;
  const patterns = removed.flatMap((name) => manifest.modules[name].residue ?? []);
  const identityPatterns = [previousIdentity.scheme, 'com.example'];
  const findings = [];
  for (const file of walk(project)) {
    if (!isTextFile(file)) continue;
    if (setupOnly.some((entry) => file === entry || file.startsWith(`${entry}/`))) continue;
    const text = removeSetupBlocks(readFileSync(path.join(project, file), 'utf8'));
    for (const pattern of patterns) {
      if (text.includes(pattern)) findings.push(`${file}: "${pattern}" (removed module)`);
    }
    const lower = text.toLowerCase();
    for (const pattern of identityPatterns) {
      if (lower.includes(pattern.toLowerCase()))
        findings.push(`${file}: "${pattern}" (starter identity)`);
    }
  }
  return findings;
}

async function stepVerifyStaging(project, identity, context) {
  step(6, 'Validate the staged project');
  try {
    await runStreaming(npmCommand, ['run', 'validate'], { cwd: project });
  } catch (error) {
    throw new StepError(6, 'npm run validate failed in staging', error.output);
  }
  const problems = [...verifyNativeIdentity(project, identity), ...findResidue(project, context)];
  if (problems.length > 0) {
    throw new StepError(6, `Staged project checks failed:\n  - ${problems.join('\n  - ')}`);
  }
  log('validate passed; native identifiers and module removal verified');
}

function stepApply(root, project, record) {
  step(7, 'Apply to the working tree');
  const tracked = run('git', ['ls-files', '-z'], { cwd: root }).split('\0').filter(Boolean);
  const staged = new Set(listProjectFiles(project));
  for (const file of tracked) {
    if (!staged.has(file) && existsSync(path.join(root, file))) {
      unlinkSync(path.join(root, file));
      removeEmptyParents(root, file);
    }
  }
  for (const file of staged) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(path.join(project, file), target);
    chmodSync(target, statSync(path.join(project, file)).mode);
  }
  log(
    'Files applied; ignored local files (.env, android/local.properties, ios/.xcode.env.local) were left in place',
  );
  return runStreaming(npmCommand, ['ci', '--no-audit', '--no-fund'], { cwd: root }).then(() => {
    writeJson(path.join(root, MARKER_FILE), record);
    log(`Wrote ${MARKER_FILE}`);
  });
}

async function stepCleanup(root, manifest) {
  step(8, 'Remove setup-only files');
  const leftovers = [];
  for (const file of manifest.setupOnly.paths) {
    try {
      rmSync(path.join(root, file), { recursive: true, force: true });
    } catch {
      leftovers.push(file);
    }
  }
  const pkgFile = path.join(root, 'package.json');
  const pkg = readJson(pkgFile);
  for (const script of manifest.setupOnly.scripts) delete pkg.scripts[script];
  writeJson(pkgFile, pkg);
  transformTextFiles(root, (text) => removeSetupBlocks(text), {
    exclude: (file) => file.startsWith('ios/') || file.startsWith('android/'),
  });
  await runStreaming(npxCommand, ['prettier', '--write', '--log-level', 'warn', '.'], {
    cwd: root,
  });
  await runStreaming(npmCommand, ['run', 'lint'], { cwd: root });
  await runStreaming(npmCommand, ['run', 'typecheck'], { cwd: root });
  return leftovers;
}

function printRecovery() {
  console.error(`
[init] The working tree was clean and committed before step 7, so every change is visible
with "git status". To return to HEAD, review and run these commands yourself:

  git restore --source=HEAD --staged --worktree -- .
  git clean -nd     # preview the untracked files that would be removed
  git clean -fd     # remove them

Then run "npm run init" again.`);
}

/** Creates the local .env (public values, ignored by Git) unless one exists. */
function prepareLocalEnv(root, apiUrl = LOCAL_API_URL) {
  const envFile = path.join(root, '.env');
  if (existsSync(envFile)) return { created: false, apiUrl: undefined };
  try {
    const example = readFileSync(path.join(root, '.env.example'), 'utf8');
    // A key the example lacks (auth not kept) is ignored.
    writeFileSync(envFile, createEnv(example, { EXPO_PUBLIC_API_URL: apiUrl }), { flag: 'wx' });
    return { created: true, apiUrl };
  } catch (error) {
    return { created: false, apiUrl: undefined, error: error.message };
  }
}

/** The commands that take a fresh project to a running app, in order. */
export function nextSteps(kept, env) {
  const lines = [
    env.created
      ? 'Created .env (public values only; ignored by Git).'
      : `.env was not created${env.error ? ` (${env.error})` : ''}: run "npm run setup".`,
    '',
    'Next steps',
    '  nvm use                     # Node.js version from .nvmrc (or fnm use / volta)',
    '  npm run setup               # checks Xcode, CocoaPods, JDK 17 and the Android SDK',
  ];
  if (kept.includes('auth')) {
    if (env.apiUrl === STUB_API_URL) {
      lines.push('  npm run auth:stub           # local sign-in API (keep it running)');
    } else {
      lines.push(
        `  # Sign-in uses the API at ${env.apiUrl ?? LOCAL_API_URL}: start it first (Tamson NestJS: npm run start:dev).`,
      );
    }
    lines.push('  # Android emulators automatically map development loopback URLs to 10.0.2.2.');
  }
  lines.push(
    '  npm run ios                 # iOS simulator (runs pod install; macOS with Xcode)',
    '  npm run android             # Android emulator (JDK 17, Android SDK)',
    '',
    'Release signing: docs/release-signing.md. Optional EAS recipe: docs/modules/eas.md.',
    'Commit the changes ("git status" lists them); create-tamson-app commits them for you.',
  );
  return lines.join('\n');
}

export async function main(argv = process.argv.slice(2), { cwd = process.cwd() } = {}) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(
      'Usage: npm run init [-- --config <file>] [--yes] [--dry-run] [--allow-different-ids]',
    );
    return 0;
  }
  const root = run('git', ['rev-parse', '--show-toplevel'], { cwd });
  const manifest = readJson(path.join(root, MANIFEST));
  const previousIdentity = readJson(path.join(root, 'app.identity.json'));
  const prompter = args.config ? undefined : createPrompter();
  let inputs;
  try {
    inputs = args.config
      ? deriveInputs(readJson(path.resolve(cwd, args.config)))
      : await promptInputs(manifest, prompter);
  } catch (error) {
    prompter?.close();
    if (!(error instanceof PromptCancelled)) throw error;
    log('Cancelled; nothing was changed.');
    return 1;
  }
  const started = Date.now();

  let staging;
  let applied = false;
  try {
    const plan = stepValidate(args, inputs, manifest);
    console.log(`
[init] Plan
  App          ${inputs.displayName} (native project ${inputs.name}, slug ${inputs.slug}, npm ${inputs.packageName})
  Identifiers  iOS ${inputs.iosBundleIdentifier}, Android ${inputs.androidApplicationId}, scheme ${inputs.scheme}://
  Features     ${plan.kept.map((name) => manifest.modules[name].title).join(', ') || 'none'} (${plan.profile} profile)
  Modules      keep [${plan.kept.join(', ')}]; remove [${plan.removed.join(', ')}]`);
    const head = await stepSafety(root);
    if (args.dryRun) {
      log('Dry run: steps 1-2 passed; nothing was written.');
      return 0;
    }
    if (prompter && !args.yes) {
      const proceed = await prompter
        .confirm('Create the project with this plan?')
        .catch(() => false);
      if (!proceed) {
        log('Cancelled; nothing was changed.');
        return 1;
      }
    }
    prompter?.close();
    const starterPkg = readJson(path.join(root, 'package.json'));
    const staged = stepStage(root, head, inputs, plan, manifest, previousIdentity);
    staging = staged.staging;
    await stepDependencies(staged.project).catch((error) => {
      throw new StepError(4, 'Dependency reconciliation failed', error.output);
    });
    await stepRegenerate(staged.project).catch((error) => {
      throw new StepError(5, 'Native regeneration failed', error.output);
    });
    await stepVerifyStaging(staged.project, staged.identity, {
      manifest,
      removed: plan.removed,
      previousIdentity,
    });
    const record = {
      starter: manifest.starter,
      starterVersion: `${starterPkg.version}+${head.slice(0, 12)}`,
      standardsVersion: manifest.standardsVersion,
      profile: plan.profile,
      modules: plan.kept,
    };
    verifyWorkspaceSafety(root, head);
    applied = true;
    await stepApply(root, staged.project, record);
    applied = false;
    const leftovers = await stepCleanup(root, manifest).catch((error) => {
      console.error(
        `[init] Step 8 check failed after completion was recorded:\n${error.output ?? error.message}`,
      );
      return manifest.setupOnly.paths.filter((file) => existsSync(path.join(root, file)));
    });
    if (leftovers.length > 0) log(`Delete these setup-only files by hand: ${leftovers.join(', ')}`);
    const env = prepareLocalEnv(root, inputs.localApiUrl);
    const seconds = Math.round((Date.now() - started) / 1000);
    console.log(`
[init] Done in ${seconds} s: ${inputs.displayName} (${plan.profile} profile).
${nextSteps(plan.kept, env)}`);
    return 0;
  } catch (error) {
    const number = error instanceof StepError ? error.step : '?';
    console.error(`\n[init] Failed at step ${number}: ${error.message}`);
    if (error.output) console.error(error.output.split('\n').slice(-40).join('\n'));
    if (applied) printRecovery();
    else
      console.error(
        '[init] The working tree was not changed. Fix the cause and run "npm run init" again.',
      );
    return 1;
  } finally {
    prompter?.close();
    if (staging && !args.keepStaging) rmSync(staging, { recursive: true, force: true });
    else if (staging) log(`Staging kept at ${staging}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
