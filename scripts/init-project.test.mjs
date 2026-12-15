import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import {
  applyModuleMarkers,
  deriveProfile,
  findResidue,
  identityReplacements,
  main,
  moduleSelectionProblems,
  nextSteps,
  profileChoices,
  profileModules,
  removeSetupBlocks,
  replaceIdentity,
  setCopyright,
  setPackageMetadata,
  setReadmeTitle,
  validModuleSelections,
  verifyNativeIdentity,
  verifyWorkspaceSafety,
} from './init-project.mjs';

const MARK = '@module';
const SETUP_START = '@setup:start';
const SETUP_END = '@setup:end';

const STARTER = {
  name: 'StarterApp',
  displayName: 'Starter',
  slug: 'starter-app',
  scheme: 'starterapp',
  iosBundleIdentifier: 'com.example.starterapp',
  androidApplicationId: 'com.example.starterapp',
};
const NEXT = {
  name: 'AcmeField',
  displayName: 'Açık Saha',
  slug: 'acme-field',
  scheme: 'acmefield',
  iosBundleIdentifier: 'com.acme.field',
  androidApplicationId: 'com.acme.field',
};
const MANIFEST = {
  starter: 'react-native-starter',
  standardsVersion: 'test',
  templateOnly: [],
  setupOnly: { paths: ['scripts/init-project.mjs', 'scripts/lib'], scripts: ['init'] },
  modules: {
    auth: {
      description: 'Auth',
      paths: ['src/features/auth'],
      packages: ['expo-secure-store'],
      scripts: ['auth:stub'],
      residue: ['features/auth', 'expo-secure-store'],
    },
  },
};

const temps = [];
const tempDir = (prefix) => {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
};
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const write = (root, file, content) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
};

describe('applyModuleMarkers', () => {
  const source = [
    "import { a } from './a';",
    `import { Auth } from '@/features/auth'; // ${MARK} auth`,
    `// ${MARK} auth:start`,
    'const authOnly = 1;',
    `// ${MARK} auth:end`,
    `  {/* ${MARK} auth */}`,
    `EXPO_PUBLIC_API_URL= # ${MARK} auth`,
    `<!-- ${MARK} auth -->`,
    `| \`npm run auth:stub\` | Stub <!-- ${MARK} auth --> |`,
    'export const keep = true;',
  ].join('\n');

  it('removes tagged lines and blocks of a removed module', () => {
    assert.equal(
      applyModuleMarkers(source, { removed: ['auth'], kept: [] }),
      "import { a } from './a';\nexport const keep = true;",
    );
  });

  it('keeps the code of a kept module and strips only the marker comments', () => {
    assert.equal(
      applyModuleMarkers(source, { removed: [], kept: ['auth'] }),
      [
        "import { a } from './a';",
        "import { Auth } from '@/features/auth';",
        'const authOnly = 1;',
        '',
        'EXPO_PUBLIC_API_URL=',
        '',
        '| `npm run auth:stub` | Stub |',
        'export const keep = true;',
      ].join('\n'),
    );
  });

  it('leaves other modules and unmarked text untouched', () => {
    const other = `const x = 1; // ${MARK} payments`;
    assert.equal(applyModuleMarkers(other, { removed: ['auth'], kept: [] }), other);
    assert.equal(applyModuleMarkers('plain', { removed: ['auth'], kept: [] }), 'plain');
  });

  it('rejects an unterminated block', () => {
    assert.throws(
      () => applyModuleMarkers(`// ${MARK} auth:start\nx`, { removed: ['auth'], kept: [] }),
      /Unterminated/,
    );
  });
});

describe('module selections', () => {
  const starterManifest = JSON.parse(
    readFileSync(path.join(import.meta.dirname, '..', 'starter.modules.json'), 'utf8'),
  );
  // A manifest with a dependency, to cover the rule the starter's own module does not need yet.
  const chained = { modules: { auth: {}, profile: { dependsOn: ['auth'] } } };

  it('accepts both selections of the starter and every dependency-complete one', () => {
    assert.deepEqual(validModuleSelections(starterManifest), [[], ['auth']]);
    assert.deepEqual(
      validModuleSelections(chained).map((kept) => kept.join()),
      ['', 'auth', 'auth,profile'],
    );
  });

  it('rejects missing dependencies, unknown and repeated names with a way out', () => {
    assert.deepEqual(moduleSelectionProblems(chained, ['profile']), [
      'Module "profile" requires "auth": keep "auth" too, or remove "profile"',
    ]);
    assert.deepEqual(moduleSelectionProblems(starterManifest, ['payments']), [
      'Unknown module "payments" (modules: auth)',
    ]);
    assert.deepEqual(moduleSelectionProblems(starterManifest, ['auth', 'auth']), [
      'Module "auth" is listed twice',
    ]);
  });
});

describe('profiles and next steps', () => {
  const starterManifest = JSON.parse(
    readFileSync(path.join(import.meta.dirname, '..', 'starter.modules.json'), 'utf8'),
  );

  it('offers Recommended and Minimal when the only module is recommended', () => {
    assert.deepEqual(profileModules(starterManifest, 'recommended'), ['auth']);
    assert.equal(deriveProfile(starterManifest, ['auth']), 'full');
    assert.deepEqual(
      profileChoices(starterManifest).map((choice) => choice.value),
      ['recommended', 'minimal'],
    );
    // The plan reports "full profile" for this selection, so the merged choice says so.
    assert.equal(profileChoices(starterManifest)[0].description, 'Account sign-in. Same as Full.');
    const several = {
      modules: { auth: { title: 'Sign-in', recommended: true }, maps: { title: 'Maps' } },
    };
    assert.deepEqual(
      profileChoices(several).map((choice) => choice.value),
      ['recommended', 'full', 'minimal', 'custom'],
    );
    assert.equal(deriveProfile(several, ['auth']), 'recommended');
  });

  it('lists the commands to a running app for the chosen API', () => {
    const nest = nextSteps(['auth'], { created: true, apiUrl: 'http://localhost:4000' });
    assert.match(nest, /Sign-in uses the API at http:\/\/localhost:4000/);
    assert.match(nest, /10\.0\.2\.2/);
    assert.match(nest, /npm run ios .*Xcode/);
    assert.match(
      nextSteps(['auth'], { created: true, demo: true }),
      /demo@example.com . demo-password/,
    );
    assert.doesNotMatch(nextSteps([], { created: true }), /Sign-in|auth:stub/);
  });
});

describe('removeSetupBlocks', () => {
  it('removes template-only blocks and keeps the rest', () => {
    const text = `a\n<!-- ${SETUP_START} -->\nstarter only\n<!-- ${SETUP_END} -->\nb`;
    assert.equal(removeSetupBlocks(text), 'a\nb');
  });

  it('rejects an unterminated block', () => {
    assert.throws(() => removeSetupBlocks(`# ${SETUP_START}\nx`), /Unterminated/);
  });
});

describe('identity replacement', () => {
  it('replaces the most specific identifiers first', () => {
    const replacements = identityReplacements(STARTER, NEXT);
    const text = [
      'id com.example.starterapp',
      'link starterapp://settings',
      'project StarterApp',
      'title Starter',
      'scheme starterapp',
    ].join('\n');
    assert.equal(
      replaceIdentity(text, replacements),
      [
        'id com.acme.field',
        'link acmefield://settings',
        'project AcmeField',
        'title Açık Saha',
        'scheme acmefield',
      ].join('\n'),
    );
  });

  it('deduplicates identical iOS and Android identifiers', () => {
    const froms = identityReplacements(STARTER, NEXT).map(([from]) => from);
    assert.equal(new Set(froms).size, froms.length);
  });
});

describe('metadata', () => {
  it('sets package metadata and removes module packages and scripts', () => {
    const pkg = {
      name: 'react-native-starter',
      version: '0.0.0-development',
      scripts: { lint: 'eslint .', 'auth:stub': 'node x' },
      dependencies: { expo: '1', 'expo-secure-store': '1' },
    };
    const next = setPackageMetadata(
      pkg,
      { packageName: 'acme-field', description: 'Field app.', copyrightHolder: 'Acme Ltd' },
      ['auth'],
      MANIFEST,
    );
    assert.deepEqual(next, {
      name: 'acme-field',
      version: '0.1.0',
      description: 'Field app.',
      author: 'Acme Ltd',
      scripts: { lint: 'eslint .' },
      dependencies: { expo: '1' },
    });
    assert.equal(pkg.name, 'react-native-starter', 'input is not mutated');
  });

  it('sets the LICENSE holder and year', () => {
    const license =
      'MIT License\n\nCopyright (c) 2026 Someone Else\n\nPermission is hereby granted';
    assert.match(setCopyright(license, 'Acme Ltd', 2027), /^Copyright \(c\) 2027 Acme Ltd$/m);
    assert.ok(
      setCopyright(license, 'Acme $& Partners', 2027).includes(
        'Copyright (c) 2027 Acme $& Partners',
      ),
    );
  });

  it('sets the README title and lead paragraph', () => {
    const readme = '# React Native Starter\n\nA starter.\nSecond line.\n\n## Quick start\n';
    assert.equal(
      setReadmeTitle(readme, 'Açık Saha', 'Field app.'),
      '# Açık Saha\n\nField app.\n\n## Quick start\n',
    );
  });

  it('derives the profile from the kept modules', () => {
    assert.equal(deriveProfile(MANIFEST, ['auth']), 'full');
    assert.equal(deriveProfile(MANIFEST, []), 'minimal');
    const two = { modules: { a: {}, b: {} } };
    assert.equal(deriveProfile(two, ['a']), 'custom');
  });
});

function nativeFixture(identity, overrides = {}) {
  const root = tempDir('init-native-');
  const files = {
    [`ios/${identity.name}.xcodeproj/project.pbxproj`]: `PRODUCT_BUNDLE_IDENTIFIER = "${identity.iosBundleIdentifier}";\nPRODUCT_BUNDLE_IDENTIFIER = "${identity.iosBundleIdentifier}";`,
    [`ios/${identity.name}.xcodeproj/xcshareddata/xcschemes/${identity.name}.xcscheme`]: `BlueprintName = "${identity.name}"`,
    [`ios/${identity.name}/Info.plist`]: `<string>${identity.displayName}</string>\n<string>${identity.scheme}</string>`,
    'ios/Podfile': `target '${identity.name}' do`,
    'android/app/build.gradle': `namespace '${identity.androidApplicationId}'\napplicationId '${identity.androidApplicationId}'`,
    'android/app/src/main/AndroidManifest.xml': `<data android:scheme="${identity.scheme}"/>`,
    'android/app/src/main/res/values/strings.xml': `<string name="app_name">${identity.displayName}</string>`,
    ...overrides,
  };
  const javaPath = identity.androidApplicationId.replaceAll('.', '/');
  for (const kotlin of ['MainActivity.kt', 'MainApplication.kt']) {
    files[`android/app/src/main/java/${javaPath}/${kotlin}`] ??=
      `package ${identity.androidApplicationId}`;
  }
  for (const [file, content] of Object.entries(files)) write(root, file, content);
  return root;
}

describe('verifyNativeIdentity', () => {
  it('accepts native projects that carry the new identity', () => {
    assert.deepEqual(verifyNativeIdentity(nativeFixture(NEXT), NEXT), []);
  });

  it('reports each identifier that does not match', () => {
    const root = nativeFixture(NEXT, {
      'android/app/src/main/res/values/strings.xml': '<string name="app_name">Starter</string>',
      'android/app/build.gradle':
        "namespace 'com.acme.field'\napplicationId 'com.example.starterapp'",
      'ios/AcmeField.xcodeproj/project.pbxproj':
        'PRODUCT_BUNDLE_IDENTIFIER = "com.acme.field";\nPRODUCT_BUNDLE_IDENTIFIER = com.example.starterapp;',
    });
    const problems = verifyNativeIdentity(root, NEXT);
    assert.equal(problems.length, 3);
    assert.match(
      problems.join('\n'),
      /PRODUCT_BUNDLE_IDENTIFIER is \[com\.acme\.field, com\.example\.starterapp\]/,
    );
    assert.match(problems.join('\n'), /applicationId/);
    assert.match(problems.join('\n'), /app_name is "Starter"/);
  });

  it('reports missing files', () => {
    const root = tempDir('init-native-empty-');
    assert.match(verifyNativeIdentity(root, NEXT).join('\n'), /Podfile is missing/);
  });
});

describe('findResidue', () => {
  it('finds removed-module and starter-identity leftovers outside setup-only files', () => {
    const root = tempDir('init-residue-');
    write(root, 'src/app/features.ts', "import x from '@/features/auth';");
    write(root, 'app.config.ts', "scheme: 'starterapp'");
    write(
      root,
      'README.md',
      `ok\n<!-- ${SETUP_START} -->\nexpo-secure-store\n<!-- ${SETUP_END} -->\n`,
    );
    write(root, 'scripts/lib/identity.mjs', 'com.example');
    write(root, 'node_modules/expo-secure-store/index.js', 'expo-secure-store');
    const findings = findResidue(root, {
      manifest: MANIFEST,
      removed: ['auth'],
      previousIdentity: STARTER,
    });
    assert.deepEqual(findings.sort(), [
      'app.config.ts: "starterapp" (starter identity)',
      'src/app/features.ts: "features/auth" (removed module)',
    ]);
  });
});

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

function starterRepo() {
  const root = tempDir('init-repo-');
  git(root, 'init', '--quiet');
  write(root, 'starter.modules.json', JSON.stringify(MANIFEST));
  write(root, 'app.identity.json', JSON.stringify(STARTER));
  write(
    root,
    'init.json',
    JSON.stringify({
      ...NEXT,
      packageName: 'acme-field',
      description: 'Field app.',
      copyrightHolder: 'Acme Ltd',
      modules: [],
    }),
  );
  return root;
}

async function runMain(root, argv) {
  const errors = [];
  const originalError = console.error;
  const originalLog = console.log;
  console.error = (...parts) => errors.push(parts.join(' '));
  console.log = () => {};
  try {
    return { code: await main(argv, { cwd: root }), errors: errors.join('\n') };
  } finally {
    console.error = originalError;
    console.log = originalLog;
  }
}

describe('main refuses unsafe or invalid runs before writing anything', () => {
  it('rejects invalid input at step 1', async () => {
    const root = starterRepo();
    write(root, 'bad.json', JSON.stringify({ name: 'x', modules: ['payments'] }));
    const { code, errors } = await runMain(root, ['--config', 'bad.json']);
    assert.equal(code, 1);
    assert.match(errors, /Failed at step 1/);
    assert.match(errors, /Unknown module "payments"/);
    assert.match(errors, /working tree was not changed/);
  });

  it('refuses a directory without a commit', async () => {
    const root = starterRepo();
    const { code, errors } = await runMain(root, ['--config', 'init.json', '--dry-run']);
    assert.equal(code, 1);
    assert.match(errors, /Failed at step 2: This directory has no commit yet/);
  });

  it('refuses a dirty tree, including untracked native files', async () => {
    const root = starterRepo();
    git(root, 'add', '-A');
    git(root, '-c', 'user.name=t', '-c', 'user.email=t@t.invalid', 'commit', '--quiet', '-m', 'x');
    write(root, 'android/app/src/main/java/CustomModule.kt', 'class CustomModule');
    const before = readFileSync(path.join(root, 'app.identity.json'), 'utf8');
    const { code, errors } = await runMain(root, ['--config', 'init.json', '--dry-run']);
    assert.equal(code, 1);
    assert.match(errors, /Failed at step 2: The working tree must be clean/);
    assert.match(errors, /\?\? android\/app\/src\/main\/java\/CustomModule.kt/);
    assert.equal(readFileSync(path.join(root, 'app.identity.json'), 'utf8'), before);
  });

  it('refuses an already initialized project', async () => {
    const root = starterRepo();
    write(root, '.starter-kit.json', '{}');
    git(root, 'add', '-A');
    git(root, '-c', 'user.name=t', '-c', 'user.email=t@t.invalid', 'commit', '--quiet', '-m', 'x');
    const { code, errors } = await runMain(root, ['--config', 'init.json', '--dry-run']);
    assert.equal(code, 1);
    assert.match(errors, /already initialized/);
  });
});

describe('workspace safety before apply', () => {
  it('preserves intervening edits and rejects a different clean HEAD', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'tamson-init-safety-'));
    const git = (...args) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const commit = (message) =>
      git(
        '-c',
        'user.name=Init Test',
        '-c',
        'user.email=init@example.invalid',
        '-c',
        'commit.gpgsign=false',
        'commit',
        '-qm',
        message,
      );
    const file = path.join(root, 'example.txt');
    try {
      git('init', '-q');
      writeFileSync(file, 'original');
      git('add', 'example.txt');
      commit('initial');
      const head = verifyWorkspaceSafety(root);
      assert.equal(verifyWorkspaceSafety(root, head), head);

      writeFileSync(file, 'intervening edit');
      assert.throws(() => verifyWorkspaceSafety(root, head), /working tree must be clean/);
      assert.equal(readFileSync(file, 'utf8'), 'intervening edit');

      git('add', 'example.txt');
      commit('do not replace');
      assert.throws(() => verifyWorkspaceSafety(root, head), /HEAD changed/);
      assert.equal(readFileSync(file, 'utf8'), 'intervening edit');

      writeFileSync(path.join(root, 'fresh.txt'), 'untracked');
      assert.throws(
        () => verifyWorkspaceSafety(root, git('rev-parse', 'HEAD').trim()),
        /fresh.txt/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
