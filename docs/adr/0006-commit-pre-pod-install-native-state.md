# ADR-0006: Commit native projects in their pre-`pod install` state

- Status: Accepted
- Date: 2026-12-10
- Scope: react-native-starter

## Context

The starter commits `ios/` and `android/` and proves with `npm run check:native` that they equal
`expo prebuild --clean --no-install` output. `pod install` then rewrites `project.pbxproj` and
`Info.plist` and adds `Podfile.lock`, the workspace and a privacy manifest. The CocoaPods
integration adds objects with random IDs, so the post-install state cannot be reproduced and
compared.

## Decision

The starter commits the prebuild output before `pod install`. Initialization must run before the
first `pod install`, or after restoring `ios/` with Git; the README says so. Generated projects own
their native projects and commit them after `pod install` like any React Native app. Random
build-phase IDs that prebuild itself produces are normalized by the drift check
(assumption A-RN2).

## Alternatives considered

- Committing the post-install state: not reproducible, so drift could not be checked.
- Not committing native projects (continuous native generation): contradicts the approved decision
  that generated projects own `ios/` and `android/`.

## Consequences

In the starter, `pod install` leaves a dirty tree; contributors restore `ios/` before committing.
Expo's own templates ship the same pre-install state.
