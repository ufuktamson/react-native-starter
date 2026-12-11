# Dependencies

One row per direct dependency. Versions are in `package.json`; Expo-managed packages (marked
**SDK**) are upgraded only with the Expo SDK (`npx expo install expo@^NN --fix`), and Renovate
ignores them.

## Runtime

| Package                                                      | SDK | Purpose                                                                                                                   |
| ------------------------------------------------------------ | --- | ------------------------------------------------------------------------------------------------------------------------- |
| `expo`                                                       | SDK | Expo runtime, CLI, config plugins, autolinking                                                                            |
| `expo-dev-client`                                            | SDK | Development builds (dev launcher and menu); not in Release builds                                                         |
| `expo-localization`                                          | SDK | Device languages for `system` language preference                                                                         |
| `expo-splash-screen`                                         | SDK | Native splash, held until preferences and the bundled font are ready                                                      |
| `expo-status-bar`                                            | SDK | Status bar style that follows the active theme                                                                            |
| `expo-system-ui`                                             | SDK | Applies `userInterfaceStyle: automatic` and the root background natively                                                  |
| `react`, `react-native`                                      | SDK | UI runtime (React 19.3, React Native 0.88, New Architecture, Hermes)                                                      |
| `react-native-reanimated`, `react-native-worklets`           | SDK | Segmented control indicator animation (respects Reduce Motion)                                                            |
| `react-native-safe-area-context`                             | SDK | Safe-area insets for screens                                                                                              |
| `react-native-screens`                                       | SDK | Native screen containers for the native stack                                                                             |
| `@react-native-async-storage/async-storage`                  | SDK | Persisted preferences ([ADR-0002](adr/0002-asyncstorage-for-preferences.md))                                              |
| `@react-navigation/native`, `@react-navigation/native-stack` |     | Navigation, static API ([ADR-0001](adr/0001-react-navigation-static-api.md))                                              |
| `@tanstack/react-query`                                      |     | Server state, retries, caching                                                                                            |
| `axios`                                                      |     | HTTP client behind `createHttpClient` (interceptors for auth hooks)                                                       |
| `i18next`, `react-i18next`                                   |     | Translations (English, Turkish), typed keys                                                                               |
| `yup`                                                        |     | Environment configuration and form validation schemas                                                                     |
| `zustand`                                                    |     | Client state with persistence                                                                                             |
| `expo-secure-store`                                          | SDK | Refresh token in Keychain / Keystore <!-- @module auth -->                                                                |
| `react-hook-form`, `@hookform/resolvers`                     |     | Core note preview and optional auth forms with Yup                                                                        |
| `@react-native-community/netinfo`                            | SDK | Network reachability for Query and the offline banner                                                                     |
| `react-native-gesture-handler`                               | SDK | Native gesture root around the navigator                                                                                  |
| `react-native-keyboard-controller`                           | SDK | Keyboard-aware scrolling for forms                                                                                        |
| `react-native-svg`                                           | SDK | Decorative offline status icon written in JSX                                                                             |
| `expo-image`                                                 | SDK | Reusable cached image component                                                                                           |
| `expo-font`, `expo-asset`                                    | SDK | Local font at startup. Expo Asset is declared directly because Expo Font imports it and npm otherwise nests it under Expo |
| `react-error-boundary`                                       |     | Error handling with the existing retry UI and reporter                                                                    |

## Development

| Package                                          | SDK | Purpose                                                                                               |
| ------------------------------------------------ | --- | ----------------------------------------------------------------------------------------------------- |
| `typescript`                                     |     | 6.0.x, strict (ecosystem ADR-0004)                                                                    |
| `@types/react`                                   | SDK | React types matching React 19.3                                                                       |
| `@types/jest`, `@types/node`                     |     | Test globals; Node types for the Node-environment integration test                                    |
| `eslint`, `@eslint/js`, `typescript-eslint`      |     | Lint with type-aware rules ([ADR-0004](adr/0004-eslint-10-flat-config-without-eslint-config-expo.md)) |
| `eslint-plugin-react-hooks`                      |     | Rules of Hooks and React Compiler checks                                                              |
| `eslint-config-prettier`                         |     | Turns off rules that conflict with Prettier                                                           |
| `prettier`                                       |     | Formatting                                                                                            |
| `jest`, `jest-expo`                              | SDK | Test runner and Expo preset                                                                           |
| `@testing-library/react-native`, `test-renderer` |     | Component tests (RNTL 14 requires `test-renderer` as a peer)                                          |
| `knip`                                           |     | Expo, React Native and Jest-aware unused dependency and export check                                  |

Deliberately not used:

- `eslint-config-expo`: its `eslint-plugin-react` and `eslint-plugin-import` dependencies do not support ESLint 10 yet ([ADR-0004](adr/0004-eslint-10-flat-config-without-eslint-config-expo.md)).
- `openapi-typescript`: requires TypeScript 5 ([ADR-0005](adr/0005-hand-written-contract-types-with-a-contract-test.md)). <!-- @module auth -->

## Install scripts

npm 11 asks before running dependency install scripts. Two are denied in `package.json`
`allowScripts`: `@parcel/watcher` and `fsevents`, both optional file-watching helpers pulled in by
development tooling; Jest and Metro work without their native builds. Review any new entry before
allowing it.

## Core additions evidence (2026-12-10)

Versions and peers came from `npm view` and SDK selections from
`expo@58.1.2/bundledNativeModules.json`. Download counts are from
`api.npmjs.org/downloads/point/last-week` (Dec 3–9). The GitHub API fields
`archived` and `pushed_at` showed every repository active. None of the selected versions was
deprecated. Native packages are SDK 58 selections for React Native 0.88.2 and were included in the
New Architecture iOS build. The Android runtime remains deferred. The JavaScript error boundary
has React 19 peers and Knip runs on Node 26.

| Package                                                                                 | Selected / latest stable | Weekly downloads | Upstream last push | License | Peers                                               |
| --------------------------------------------------------------------------------------- | ------------------------ | ---------------: | ------------------ | ------- | --------------------------------------------------- |
| [NetInfo](https://github.com/react-native-netinfo/react-native-netinfo)                 | 12.0.1 / 12.0.1          |        5,091,601 | Feb 15             | MIT     | React *, React Native >=0.59                        |
| [Gesture Handler](https://github.com/software-mansion/react-native-gesture-handler)     | 3.3.0 / 3.5.1            |       15,626,899 | Dec 9              | MIT     | React *, React Native *                             |
| [Keyboard Controller](https://github.com/kirillzyusko/react-native-keyboard-controller) | 1.22.7 / 1.25.0          |        5,158,120 | Dec 10             | MIT     | React *, React Native *, Reanimated >=3             |
| [SVG](https://github.com/software-mansion/react-native-svg)                             | 15.16.0 / 15.16.2        |       14,864,934 | Dec 9              | MIT     | React *, React Native *                             |
| [Expo Image](https://github.com/expo/expo/tree/sdk-58/packages/expo-image)              | 58.0.19 / 58.0.19        |        8,590,614 | Dec 10             | MIT     | Expo *, React *, React Native *, React Native Web * |
| [Expo Font](https://github.com/expo/expo/tree/sdk-58/packages/expo-font)                | 58.0.12 / 58.0.12        |       18,277,107 | Dec 10             | MIT     | Expo *, React *, React Native *                     |
| [Expo Asset](https://github.com/expo/expo/tree/sdk-58/packages/expo-asset)              | 58.0.21 / 58.0.21        |       18,254,332 | Dec 10             | MIT     | Expo *, React *, React Native *                     |
| [React Error Boundary](https://github.com/bvaughn/react-error-boundary)                 | 6.1.7 / 6.1.7            |       22,222,330 | Dec 7              | MIT     | React and @types/react ^18 or ^19                   |
| [Knip](https://github.com/webpro-nl/knip)                                               | 6.55.0 / 6.55.0          |       37,041,539 | Dec 10             | ISC     | No package peers. Node ^20.19 or >=22.12            |

`npm run knip` uses Expo, React Native and Jest discovery plus the Node test entries. It
explicitly checks the core configuration, errors, HTTP and storage barrels and the fake HTTP test
server as entry points so downstream projects can use their APIs after removing auth. The
`expo-updates` exception covers Expo plugin detection of the optional EAS Update recipe. Other
dependencies are checked normally.

### Advisory reachability

The final review audit on 2026-12-10 found 25 moderate affected package entries, including 6
with dev dependencies omitted, and zero high or critical entries. The report contains eight
distinct advisories, five in the production dependency graph. The SVG chain is
`react-native-svg@15.16.0 → css-select@5.2.2 → css-what@6.2.2`
([GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4),
[GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942),
[GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff)).
The starter uses a fixed JSX path and does not parse SVG/XML/CSS supplied by users or remote hosts.
Downstream apps that introduce that input must re-check the chain before enabling it.

The existing `glob` entries
([GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4),
[GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c),
[GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g))
reach Jest reporting and coverage, including
`test-exclude@7.0.2 → glob@10.5.0 → minimatch@9.0.9`.
The production dependency graph also contains
`expo@58.1.2 → @expo/fingerprint@0.22.0 → minimatch@10.2.6`
([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249),
[GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4)).
These paths run as Node tooling during local development, CI and Expo fingerprinting. Jest discovers
and instruments workspace files from fixed config globs. Expo fingerprints local project paths and
its own exclusions. The app entry and feature code do not import either tool or pass runtime
input to them. The remaining tooling risks are unexpected filesystem traversal or ignore matches
on atypical checkouts and excess work on untrusted trees. Keep build and test checkouts separate
from secrets. Keep running those
jobs with read-only permissions and track supported updates through Renovate. Retain Expo SDK 58
pins and avoid forced overrides.

Re-checked on 2026-12-11 against the open Dependabot alerts; none has a fix inside the current
ranges. The newest `react-native-svg` (15.16.2) still requires `css-select` ^5.1.0, which uses
`css-what` 6; the patched `css-what` 8.1.0 is two major versions ahead and ESM-only. That parser is
loaded only through the `react-native-svg/css` entry point, which the starter does not import.
`@expo/fingerprint` 0.22.0 is the newest release and requires `minimatch` ^10.2.6, while both
`minimatch` fixes exist only in the rewritten `minimatch` 11. The `glob` fixes exist only in 13.0.7
and 14.0.6, and `babel-plugin-istanbul` 8 still requires `test-exclude` 7 with `glob` 10. The
decision above stands.
