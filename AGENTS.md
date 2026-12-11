# AGENTS.md — React Native app

Primary contract for AI agents and humans in this repository. `CLAUDE.md` imports it.

- **Purpose:** an Expo SDK 58 / React Native 0.88 app with development builds, typed configuration, settings, i18n (English, Turkish) and theming. Based on Tamson Starter Kits' `react-native-starter`.
- **Follows:** engineering-standards `2026-12-baseline` (rationale only; not needed to build or run).
- **Architecture:** [docs/architecture.md](docs/architecture.md). **Decisions:** [docs/adr/](docs/adr/README.md).

## Read first

`AGENTS.md` → `README.md` → `docs/architecture.md` → `package.json` scripts → the feature you change and its tests. Never scan `node_modules/`, `ios/Pods/`, `ios/build/`, `android/build/`, `android/app/build/`, `android/.gradle/` or `coverage/`.

## Commands

| Command                          | Verifies                                                                                | Requires                                   |
| -------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| `npm ci`                         | Clean install from lockfile                                                             | Node 26.15+ (`.nvmrc`), npm 11             |
| `npm run validate`               | Format, lint (zero warnings), typecheck, Knip, Jest with coverage, Node script tests    | Nothing else                               |
| `npm run ios`                    | iOS debug build, installed on a simulator, Metro started                                | macOS, Xcode 27, CocoaPods (`pod install`) |
| `npm run android`                | Android debug build on an emulator, Metro started                                       | JDK 17, Android SDK 37, Build-Tools 37.0.0 |
| `npm run test:e2e`               | Maestro smoke flows against an installed Release build ([e2e/README.md](e2e/README.md)) | Maestro, simulator or emulator             |
| `npm run verify:release-signing` | Android release APK/AAB signing with a disposable key                                   | JDK 17, Android SDK, `ANDROID_HOME`        |
| `npm run app:version -- <x.y.z>` | Sets the marketing version in `app.config.ts`, `Info.plist`, `build.gradle`             | Nothing else                               |
| `npm run auth:stub`              | Local auth API on port 4010 <!-- @module auth -->                                       | Nothing else                               |
| `npm run test:live`              | Auth client against a real API <!-- @module auth -->                                    | `AUTH_LIVE_API_URL` (docs/modules/auth.md) |

<!-- @setup:start -->

Starter only (removed by `npm run init`): `npm run check:native` checks that committed `ios/` and `android/` equal `expo prebuild` output for `HEAD`; `npm run init` initializes a project on a clean, committed tree. Lines tagged `@module <name>` and `@setup` blocks are processed by initialization.

<!-- @setup:end -->

## Architecture rules

- `src/app` (composition root) → `src/features/*` → `src/core`. `core` never imports features or app; features never import `app`; features import each other only through their `index.ts`. ESLint (`no-restricted-imports`) enforces this.
- `process.env` is read only in `src/core/config/` and `src/features/*/config.ts`, with literal `process.env.EXPO_PUBLIC_*` access (Expo inlines only that form). Validate with Yup through `parseConfig`.
- New code goes into the owning feature; promote to `core` only when a second feature needs it. Register a feature's translations, providers and home sections in `src/app/features.ts`, and the type of its translations in `src/app/i18next.d.ts` (typed keys).
- Server state: TanStack Query. Client state: zustand (persisted with AsyncStorage when needed). Core forms use React Hook Form and Yup, including in projects without auth. HTTP: `createHttpClient` (errors are always `AppError`).
- Query uses NetInfo for connectivity and AppState for focus. Authenticated queries include the active account scope. Mutations never retry or wait for reconnection.
- Every user-visible string goes through i18next with keys in both `en.json` and `tr.json` (a test checks parity).
- `ios/` and `android/` are committed and owned by this project. Change them through `app.config.ts` and config plugins in `plugins/` when possible, and never run `expo prebuild --clean` on them without reviewing the diff.
- Optional modules (recorded in `.starter-kit.json` in generated projects) stay self-contained: code, packages, env variables, docs.

## Tests

Cover the success and main failure paths; bug fixes get a failing-first test. Mock only at boundaries (network through `src/test-utils/fakeServer.ts`, native modules in `jest.setup.ts`, time). Render with `renderWithProviders`. No snapshot-only tests, no assertions on mocks you configured yourself, no committed `.only`, no `.skip` without an issue link. Coverage thresholds (80% lines and branches) are not lowered. Report the commands you ran and their real results.

## Dependencies

Prefer platform, framework and existing packages. Install with `npx expo install <package>` (it picks the SDK-compatible version); never `--force` or `--legacy-peer-deps`; stable releases only. Expo-managed packages change only with an Expo SDK upgrade. Record each direct dependency in `docs/dependencies.md`. Packages with install scripts must be reviewed and listed in `package.json` `allowScripts`.

## Boundaries

- Never read or print `.env` files, keystores, certificates, provisioning profiles, tokens or private keys; use `.env.example`. Never commit secrets. `EXPO_PUBLIC_` values are public.
- Local checkpoint commits only when the task asks for them. Never push, tag, publish, create remotes, install global tools or run destructive Git commands.
- Stop and ask before: changing an accepted ADR; adding a runtime dependency or credentialed service; touching authentication, token storage, cryptography, native identifiers, signing or release workflows; weakening any test, lint rule, type check or threshold; retrying a gate that failed twice.

## Definition of Done

`npm run validate` passes; for native changes, an iOS or Android build was run; tests, docs (`docs/architecture.md`, `docs/dependencies.md`, module docs, `.env.example`, ADRs) and native files are updated in the same change; the commit message is a Conventional Commit; evidence is reported.
