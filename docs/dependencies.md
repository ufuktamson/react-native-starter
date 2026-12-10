# Dependencies

One row per direct dependency. Versions are in `package.json`; Expo-managed packages (marked
**SDK**) are upgraded only with the Expo SDK (`npx expo install expo@^NN --fix`), and Renovate
ignores them.

## Runtime

| Package                                                      | SDK | Purpose                                                                      |
| ------------------------------------------------------------ | --- | ---------------------------------------------------------------------------- |
| `expo`                                                       | SDK | Expo runtime, CLI, config plugins, autolinking                               |
| `expo-dev-client`                                            | SDK | Development builds (dev launcher and menu); not in Release builds            |
| `expo-localization`                                          | SDK | Device languages for `system` language preference                            |
| `expo-splash-screen`                                         | SDK | Native splash, held until preferences are rehydrated                         |
| `expo-status-bar`                                            | SDK | Status bar style that follows the active theme                               |
| `expo-system-ui`                                             | SDK | Applies `userInterfaceStyle: automatic` and the root background natively     |
| `react`, `react-native`                                      | SDK | UI runtime (React 19.3, React Native 0.88, New Architecture, Hermes)         |
| `react-native-reanimated`, `react-native-worklets`           | SDK | Segmented control indicator animation (respects Reduce Motion)               |
| `react-native-safe-area-context`                             | SDK | Safe-area insets for screens                                                 |
| `react-native-screens`                                       | SDK | Native screen containers for the native stack                                |
| `@react-native-async-storage/async-storage`                  | SDK | Persisted preferences ([ADR-0002](adr/0002-asyncstorage-for-preferences.md)) |
| `@react-navigation/native`, `@react-navigation/native-stack` |     | Navigation, static API ([ADR-0001](adr/0001-react-navigation-static-api.md)) |
| `@tanstack/react-query`                                      |     | Server state, retries, caching                                               |
| `axios`                                                      |     | HTTP client behind `createHttpClient` (interceptors for auth hooks)          |
| `i18next`, `react-i18next`                                   |     | Translations (English, Turkish), typed keys                                  |
| `yup`                                                        |     | Environment configuration and form validation schemas                        |
| `zustand`                                                    |     | Client state with persistence                                                |
| `expo-secure-store`                                          | SDK | Refresh token in Keychain / Keystore <!-- @module auth -->                   |
| `react-hook-form`, `@hookform/resolvers`                     |     | Sign-in and registration forms with Yup resolvers <!-- @module auth -->      |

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

Deliberately not used:

- `eslint-config-expo`: its `eslint-plugin-react` and `eslint-plugin-import` dependencies do not support ESLint 10 yet ([ADR-0004](adr/0004-eslint-10-flat-config-without-eslint-config-expo.md)).
- `openapi-typescript`: requires TypeScript 5 ([ADR-0005](adr/0005-hand-written-contract-types-with-a-contract-test.md)). <!-- @module auth -->

## Install scripts

npm 11 asks before running dependency install scripts. Two are denied in `package.json`
`allowScripts`: `@parcel/watcher` and `fsevents`, both optional file-watching helpers pulled in by
development tooling; Jest and Metro work without their native builds. Review any new entry before
allowing it.
