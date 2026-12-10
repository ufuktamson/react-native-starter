# EAS (optional recipe, unverified)

[EAS](https://docs.expo.dev/eas/) Build, Submit and Update are hosted Expo services. They are
**not** part of this project: no EAS package is installed, no `eas.json` is committed, and nothing
here has been verified. Local builds (`npm run ios`, Gradle, Xcode) need no account.

## When to use it

Cloud builds without local Xcode or Android SDK, managed signing credentials, store submission, or
over-the-air JavaScript updates.

## Setup outline

1. Create an Expo account and decide the **owner**: a personal account or an organization. Prefer
   an organization for anything shared, so the project survives people leaving.
2. `npx eas-cli@latest init` links the project; put the resulting IDs into `app.identity.json`
   (`easProjectId`, `easOwner`), which `app.config.ts` already reads.
3. Add `eas.json`, for example:

```json
{
  "cli": { "appVersionSource": "remote" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal" },
    "preview": { "distribution": "internal", "env": { "EXPO_PUBLIC_APP_ENV": "preview" } },
    "production": { "autoIncrement": true, "env": { "EXPO_PUBLIC_APP_ENV": "production" } }
  },
  "submit": { "production": {} }
}
```

4. Set environment values (such as an API URL) per build profile in `eas.json` or as EAS
   environment variables; `EXPO_PUBLIC_` values remain public in the bundle.
5. With `appVersionSource: remote`, EAS owns build numbers; marketing versions still come from
   `npm run app:version`.

## EAS Update

Install `expo-updates` with `npx expo install expo-updates`, then set a `runtimeVersion` policy in
`app.config.ts`. Use `{ policy: 'fingerprint' }` so an update is offered only to binaries with the
same native fingerprint; JavaScript that needs new native code must ship as a new store build.

## Native projects

This project commits `ios/` and `android/`, so EAS Build uses them as they are; changes to
`app.config.ts` that affect native code must also be applied to the native projects.
