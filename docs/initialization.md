# Initialization (starter only)

Use `npm run init -- --plain` for numbered menus and unstyled output. Add
`--verbose` for diagnostics. The review shows the code owner, profile and included features.
The normal path uses development identities. Production addresses and identifiers are
set through Advanced settings or the existing explicit config fields.

`npm run init` turns a copy of this starter into a project. It follows the lifecycle in
engineering-standards (`docs/process/project-initialization.md`, ADR-0011) and uses Node.js
built-ins only. This page is removed from generated projects.

## Inputs

Interactive prompts, or `--config <file>` with the fields shown in the README. Validation rules:

| Field                                         | Rule                                                                                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `name`                                        | PascalCase ASCII, 2–30 characters: Xcode project, target and scheme, Gradle project name                                        |
| `displayName`                                 | 1–30 characters, any script, no control characters or outer spaces: name under the icon                                         |
| `slug`                                        | kebab-case, at most 40 characters                                                                                               |
| `scheme`                                      | lowercase URL scheme (`a-z`, digits, `+ . -`), not a reserved one such as `http` or `expo`                                      |
| `iosBundleIdentifier`, `androidApplicationId` | lowercase reverse-DNS, segments start with a letter, no `_` or `-`, no Java keywords, not `com.example`, at most 150 characters |
| `packageName`                                 | npm kebab-case name                                                                                                             |
| `description`, `copyrightHolder`              | required                                                                                                                        |
| `modules`                                     | optional modules to keep (`[]` for the minimal profile)                                                                         |

Different iOS and Android identifiers need `--allow-different-ids` (or `"allowDifferentIds": true`).

In a config file, `name`, `slug`, `scheme` and `packageName` are derived from `displayName` when
omitted, and one store identifier from the other; given values always win. `localApiUrl`
(optional, only with `auth`) sets `EXPO_PUBLIC_API_URL` in the local `.env`. Omit it for the automatic local demo.

Interactive setup asks for the app name, a suggested description, the code owner and a
feature profile. With sign-in enabled, it asks which local API to use. The development
app ID is derived under `test.example`. Use Advanced settings to choose release identifiers
that you control. After setup, `npm run ios` and `npm run android` check the relevant
platform prerequisites and start the app.

## Steps

1. **Validate** inputs, Node.js and npm.
2. **Safety:** a commit exists, the tree is clean including untracked files, `.starter-kit.json` is
   absent, and the native drift check passes (committed `ios/` and `android/` equal prebuild
   output, so regenerating them loses nothing).
3. **Stage** a copy of `HEAD` (`git archive`) in the system temp directory; write the identity,
   remove unselected modules (paths, tagged lines, packages, scripts), replace the starter
   identity in text files, update `package.json`, `LICENSE` and the README title.
4. **Dependencies:** `npm install` to update the lockfile, then `npm ci` to prove it.
5. **Regenerate** `ios/` and `android/` in staging with `expo prebuild --clean --no-install`.
6. **Verify** staging: `npm run validate`; native identifiers (bundle ID in every build
   configuration, `applicationId`, `namespace`, Kotlin packages and paths, Xcode target and scheme,
   Podfile target, URL schemes, display names); no residue of removed modules, `com.example` or the
   starter scheme.
7. **Apply** to the working tree: delete files the new project no longer has, copy staged files
   (ignored local files such as `.env` stay), `npm ci`, write `.starter-kit.json`.
8. **Clean up** setup-only files (this script, the drift check, the module matrix check, the module
   manifest, starter-only README sections and CI jobs), then lint and typecheck.

Nothing is committed, pushed or sent anywhere. Steps 1–6 never touch the working tree: a failure
there prints the cause and leaves your files as they were. If step 7 fails, the script prints the
Git commands that restore `HEAD` and leaves running them to you.

Options: `--dry-run` (steps 1–2 and the plan only), `--yes` (skip the confirmation),
`--keep-staging` (keep the temp directory for inspection).

## Module selections

`modules` may keep any selection that includes each module's `dependsOn`; with `auth` as the only
optional module, that is `[]` and `["auth"]`. Step 1 rejects unknown and repeated names and missing
dependencies, with the fix in the message.

`npm run check:modules` (starter only) checks every valid selection without installing anything.
It stages each one exactly as step 3 does, links this checkout's `node_modules`, and runs Prettier,
lint, typecheck, Knip, the script tests and the residue check. `--tests` adds
`npm run test:coverage`, and `--only auth` checks one selection. CI runs it after
`npm run validate`. Dependency installation, `expo prebuild` and the native identity check stay
with the real initializer, which CI runs for both profiles.

## Before running it

- Commit or stash everything. Run it before the first `pod install` (see
  [ADR-0006](adr/0006-commit-pre-pod-install-native-state.md)), or restore `ios/` first.
- It needs network access for `npm install` and takes about one minute on the review machine.
