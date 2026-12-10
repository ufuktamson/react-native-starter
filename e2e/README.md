# End-to-end flows

[Maestro](https://maestro.dev) flows for the smoke paths. They run against a **Release** build with
the JavaScript bundle embedded, so no Metro server is needed.

- `flows/launch.yaml`: the app starts offline and shows the home screen.
- `flows/settings-persist.yaml`: language and theme survive an app restart.
- `flows/deep-link.yaml`: `<scheme>://settings` opens settings.
- `flows/auth-sign-in-out.yaml`: sign-in and sign-out against the local stub. <!-- @module auth -->

## Run

```sh
# iOS simulator (no signing needed)
EXPO_PUBLIC_APP_ENV=development npx expo run:ios --configuration Release

# Android emulator: release builds need a signing key (docs/release-signing.md), and
# APP_E2E_ALLOW_CLEARTEXT lets this build reach local HTTP servers (never set it for store builds)
EXPO_PUBLIC_APP_ENV=development APP_E2E_ALLOW_CLEARTEXT=true npx expo run:android --variant release

npm run auth:stub &   # @module auth
npm run test:e2e
```

`EXPO_PUBLIC_APP_ENV=development` selects the development app environment (local defaults, such as
the stub URL) for a Release build; it does not enable developer tooling. The flows assume a fresh
install: they clear app state on launch.
