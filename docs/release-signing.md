# Android release signing

Replace a temporary `test.example.*` Android application ID in `app.identity.json`
before verifying release signing. Debug builds can use the temporary ID.

The Expo template signs release builds with the public debug keystore. The local config plugin
`plugins/with-release-signing.js` replaces that: release builds are signed only with your upload
key, and Gradle refuses to build a release otherwise. Debug builds keep the debug keystore.

## Configure

Provide four values as Gradle properties (`-P`, or `~/.gradle/gradle.properties` outside the
repository) or as environment variables with the same names:

| Name                         | Value                                |
| ---------------------------- | ------------------------------------ |
| `APP_RELEASE_STORE_FILE`     | Absolute path to the upload keystore |
| `APP_RELEASE_STORE_PASSWORD` | Keystore password                    |
| `APP_RELEASE_KEY_ALIAS`      | Key alias                            |
| `APP_RELEASE_KEY_PASSWORD`   | Key password                         |

Keep the keystore and passwords outside the repository (`.gitignore` blocks `*.jks`, `*.keystore`
except the debug keystore, `*.p12` and similar). In CI, use the provider's secret store.

```sh
cd android
APP_RELEASE_STORE_FILE=/secure/upload.jks APP_RELEASE_STORE_PASSWORD=... \
APP_RELEASE_KEY_ALIAS=upload APP_RELEASE_KEY_PASSWORD=... \
./gradlew bundleRelease
```

Release tasks (`assembleRelease`, `bundleRelease`, `installRelease`, ...) fail when a value is
missing (the message names it), when the keystore file does not exist, or when the debug keystore
or the `androiddebugkey` alias would be used.

Store Release builds block cleartext regardless of test flags. A separate E2E APK inherits the
Release bundle and signing setup. Gradle enables the E2E variant only with
`EXPO_PUBLIC_APP_ENV=development` and `APP_E2E_ALLOW_CLEARTEXT=true`, and disables it on EAS.
Gradle rejects the E2E app-bundle and publication tasks by exact name. The APK assembly and
installation tasks can still run their normal helpers. Use a disposable key for E2E.

## Verify

`npm run verify:release-signing` runs the whole check with a disposable key:

1. `assembleRelease` and `bundleRelease` without credentials fail and name the missing values.
2. A keystore generated with `keytool -genkeypair` in the system temp directory signs both.
3. The SHA-256 certificate fingerprint of the APK (`apksigner verify --print-certs`) and the AAB
   (`keytool -printcert -jarfile`) equals the disposable key's and differs from
   `android/app/debug.keystore`.
4. The keystore is deleted and `git status` shows no keystore or credential file.

It needs JDK 17, the Android SDK with Build-Tools 37.0.0 (for `apksigner`) and `ANDROID_HOME`.

## iOS

iOS release signing needs an Apple Developer account and is configured in Xcode or through EAS
([modules/eas.md](modules/eas.md)). It is outside this repository's verified scope.
