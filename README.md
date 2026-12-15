# React Native Starter

An Expo SDK 58 app (React Native 0.88, TypeScript, development builds) with settings, theming,
English and Turkish, and an optional authentication module.

<!-- @setup:start -->

Part of [Tamson Starter Kits](https://ufuktamson.github.io/tamson-starter-kits/). This README describes the starter; run `npm run init` to
turn it into your own project (identity, optional modules, regenerated native projects).
Initialization rewrites this file's title and first paragraph and removes the sections marked as
starter-only. The [React Native Starter guide](https://ufuktamson.github.io/tamson-starter-kits/docs/react-native.html) explains each
technology and feature. To create a project in one step, run
`npm create tamson-app -- my-app --starter react-native` ([create-tamson-app](https://www.npmjs.com/package/create-tamson-app)).

<!-- @setup:end -->

## Prerequisites

- Node.js 26.15 or later 26.x (`.nvmrc`) and npm 11
- iOS: macOS with Xcode 27 and CocoaPods 1.16, an iOS simulator
- Android: JDK 17, Android SDK Platform 37 and Build-Tools 37.0.0, an emulator
- Optional, for end-to-end flows: [Maestro](https://maestro.dev)

No hosted service or account is required to build and run the app.

<!-- @setup:start -->

## Create your project

```sh
git clone <this repository> my-app && cd my-app
git remote remove origin             # optional: start your own history
npm ci
npm run init                         # prompts; or: npm run init -- --config init.json
git add -A && git commit -m "chore: initialize project"
```

`npm run init` validates the identity (app name, display name, slug, URL scheme, bundle and
application IDs), refuses to run on a dirty tree or when committed native files differ from what
`expo prebuild` generates, builds the new project in a temporary copy, runs `npm run validate`
there, and only then applies it. A failure before the apply step leaves your files untouched. Run
it **before** the first `pod install`, or restore `ios/` first: `pod install` rewrites committed
Xcode files. Details: [docs/initialization.md](docs/initialization.md).

Example `init.json` (all fields required; `modules` lists the optional modules to keep):

```json
{
  "name": "AcmeField",
  "displayName": "Açık Saha",
  "slug": "acme-field",
  "scheme": "acmefield",
  "iosBundleIdentifier": "com.acme.field",
  "androidApplicationId": "com.acme.field",
  "packageName": "acme-field",
  "description": "Field service app for Acme technicians.",
  "copyrightHolder": "Acme Field Services Ltd",
  "modules": ["auth"]
}
```

<!-- @setup:end -->

## Quick start

After generation, run `npm run ios` or `npm run android`. The install and setup steps below are for a fresh clone.

```sh
nvm install && nvm use               # Node.js from .nvmrc (or fnm use / volta)
npm ci
npm run setup                        # creates .env; checks Xcode, CocoaPods, JDK 17, Android SDK
npm run ios                          # or: npm run android
```

`npm run ios` and `npm run android` first check that platform's prerequisites and name the fix
(for example `brew install cocoapods`), then build the development client, install it and start
Metro. `npm run ios` runs `pod install` itself when needed. The app runs without network access;
`npm run setup` never overwrites `.env`, which holds only public values. Measured on the review machine (Apple silicon,
warm npm and CocoaPods caches, no Xcode build cache) on 2026-12-10: `npm ci` 6 s, `pod install` 22 s,
first iOS debug build 95 s; about 2 minutes from clone to a built app.

To start Metro for an already installed development build: `npm start`.

<!-- @module auth:start -->

### Sign-in

Generated standalone projects default to **Local demo** when you omit `localApiUrl`.
Run `npm run ios` or `npm run android` and open the account section on Home.
Use `demo@example.com` / `demo-password`. The app command starts the in-memory API on a free loopback port. Accounts reset on exit.
Choosing a real API keeps it separate. Start that server first (`npm run dev` for a new NestJS project), then register.
The full stack uses its own API. The manual `npm run auth:stub` command remains available for tests on port 4010.

See [docs/modules/auth.md](docs/modules/auth.md).

<!-- @module auth:end -->

Replace the home examples in `src/features/home` as you build. Optional home sections
are registered in `src/app/features.ts`. English is the default and Turkish is a
translation example. To add a language, register it in the core i18n settings and add
matching catalogs to the core and each feature.
Before distributing the app, set your own reverse-DNS iOS bundle identifier and Android
application ID. The default `test.example.*` is for development. Choose identifiers before
publishing and configure platform signing. See [release signing](docs/release-signing.md).

## Scripts

| Script                               | Purpose                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| `npm start`                          | Metro for the development build                                                    |
| `npm run ios` / `npm run android`    | Build, install and run the development build                                       |
| `npm run validate`                   | Format check, lint, typecheck, Knip, tests with coverage, script tests             |
| `npm run lint` / `npm run typecheck` | ESLint (zero warnings) / `tsc --noEmit`                                            |
| `npm test` / `npm run test:coverage` | Jest unit and component tests                                                      |
| `npm run test:scripts`               | Node tests for `scripts/` and `plugins/`                                           |
| `npm run test:e2e`                   | Maestro flows in `e2e/flows` ([e2e/README.md](e2e/README.md))                      |
| `npm run format`                     | Prettier                                                                           |
| `npm run app:version -- 1.2.0`       | Set the marketing version in `app.config.ts` and both native projects              |
| `npm run verify:release-signing`     | Android release signing check ([docs/release-signing.md](docs/release-signing.md)) |
| `npm run auth:stub`                  | Local auth API stub <!-- @module auth -->                                          |

<!-- @setup:start -->

Starter-only scripts, removed by initialization: `npm run init` and `npm run check:native` (the
[native drift check](docs/architecture.md#native-projects)).

<!-- @setup:end -->

## Core examples

Home previews a local note with React Hook Form and Yup. It works offline and without auth. Form
screens keep the focused field visible with Keyboard Controller. An accessible banner shows when
network reads are paused. Run `npm run knip` to check dependency and export usage.

## Configuration

Copy `.env.example` to `.env` when you need to override a value. Variables prefixed with
`EXPO_PUBLIC_` are embedded in the app bundle and are **public**; never put secrets in them.

| Variable              | Values                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `EXPO_PUBLIC_APP_ENV` | `development` (default), `preview`, `production`                                           |
| `EXPO_PUBLIC_API_URL` | Auth API base URL; required outside development, HTTPS in production <!-- @module auth --> |

App identity (name, display name, IDs, scheme) lives in `app.identity.json` and is read by
`app.config.ts`.

## Documentation

- [docs/architecture.md](docs/architecture.md): layers, data flow, native projects
- [docs/dependencies.md](docs/dependencies.md): every direct dependency and why
- [docs/release-signing.md](docs/release-signing.md): Android release signing
- [docs/modules/auth.md](docs/modules/auth.md): the optional auth module <!-- @module auth -->
- [docs/modules/eas.md](docs/modules/eas.md): optional, unverified EAS recipes
- [docs/adr/](docs/adr/README.md): decisions specific to this repository
- [AGENTS.md](AGENTS.md): the contract for AI agents and contributors

## License

[MIT](LICENSE)
