# Architecture

Rationale for the layering lives in engineering-standards (ADR-0005, feature-oriented architecture);
this page describes this repository.

## Directories

```text
index.ts                 registerRootComponent(App)
app.config.ts            Expo config; identity from app.identity.json
plugins/                 local config plugins (display name, Android release signing)
src/
  app/                   composition root: App, bootstrap, navigation, feature registry
  features/<name>/       one folder per feature: screens, components, state, i18n, index.ts
  core/                  feature-agnostic building blocks
    config/              typed env config (Yup), app identity
    errors/              AppError, logger with redaction, error reporter, ErrorBoundary
    http/                axios client factory, request IDs, Problem Details normalization
    query/               TanStack Query client, retry policy, app-state focus
    storage/             AsyncStorage key-value wrapper, zustand persistence, hydration
    i18n/                i18next instance factory, language detection, common strings
    theme/               tokens, light/dark palettes, ThemeProvider
    ui/                  Text, Button, TextField, Screen, Card
  test-utils/            render helpers and network fakes for tests
e2e/flows/               Maestro flows
scripts/                 Node.js scripts (built-ins only)
ios/, android/           native projects, committed
```

## Dependency rules

`src/app` → `src/features/*` → `src/core`, enforced by ESLint `no-restricted-imports`:

- `core` imports neither features nor `app`.
- Features never import `app`, and import other features only through `@/features/<name>`
  (their `index.ts`), never deeper.
- Only `src/core/config/` and `src/features/*/config.ts` read `process.env`, and only with the
  literal `process.env.EXPO_PUBLIC_NAME` form that Expo inlines at build time.

Features plug into the app through `src/app/features.ts`: `featureTranslations` (i18n namespaces),
`featureProviders` (context providers, outermost first) and `homeSections` (home screen cards).
Navigation is the React Navigation 7 static API in `src/app/navigation/RootNavigator.tsx`
([ADR-0001](adr/0001-react-navigation-static-api.md)).

## Startup and data flow

1. `App` keeps the native splash screen visible while `prepareApp` waits for persisted stores to
   rehydrate (at most 3 seconds; afterwards defaults are used).
2. Providers mount: `ErrorBoundary` → `SafeAreaProvider` → `QueryClientProvider` → i18n →
   `ThemeProvider` → feature providers → `NavigationContainer`. The splash screen hides on the
   navigator's `onReady`.
3. Settings (language, theme) live in a persisted zustand store
   ([ADR-0002](adr/0002-asyncstorage-for-preferences.md)); `system` follows the device.
4. Server state goes through TanStack Query with clients from `createHttpClient`. Every failure is
   an `AppError` (`http`, `network`, `timeout`, `cancelled`, `config`, `unknown`); 4xx and cancelled
   requests are not retried, others at most twice; mutations never retry.
5. Logs pass through `logger`, which redacts credentials, tokens and cookies. `setErrorReporter`
   connects a crash reporter if a project adds one; none is included.

## Optional modules

Optional modules kept at initialization are recorded in `.starter-kit.json`.

- `auth`: sign-in, registration, sign-out and token refresh ([modules/auth.md](modules/auth.md)). <!-- @module auth -->

<!-- @setup:start -->

In the starter, `starter.modules.json` lists each module's paths, packages, scripts and environment
variables; `npm run init` removes the modules a project does not keep.

<!-- @setup:end -->

## Native projects

`ios/` and `android/` are committed. In a generated project they belong to the project: edit them
directly or through config plugins, and review the diff before ever running
`expo prebuild --clean`, which regenerates them and discards manual edits.

<!-- @setup:start -->

In the starter, the committed native projects are exactly the output of
`expo prebuild --clean --no-install` for `HEAD`, **before** `pod install`
([ADR-0006](adr/0006-commit-pre-pod-install-native-state.md)). `npm run check:native` proves it: it
creates a disposable Git worktree of `HEAD` in the system temp directory, runs `npm ci` and
prebuild there, compares, and removes the worktree; your working tree is never modified. Exit codes:
0 no drift, 1 drift (paths listed), 2 the check could not run. Two normalizations are applied:

- Xcode shell-script build phases added by `expo-dev-launcher` receive a random object ID on every
  prebuild (assumption A-RN2 in the compatibility baseline). IDs of `PBXShellScriptBuildPhase`
  objects are replaced by their names before comparing `project.pbxproj`.
- Local, uncommitted changes in `ios/` or `android/` are reported as warnings and ignored, because
  the check compares `HEAD`.

<!-- @setup:end -->
