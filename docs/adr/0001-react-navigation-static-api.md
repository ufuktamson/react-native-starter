# ADR-0001: Use the React Navigation 7 static API

- Status: Accepted
- Date: 2026-12-10
- Scope: react-native-starter

## Context

React Navigation 7 offers a static configuration API (`createNativeStackNavigator({ screens })` with
`createStaticNavigation`) next to the dynamic JSX API. The static API derives deep-link paths and
the `RootParamList` type from one object. Expo Router is the other common option; it maps files to
routes.

## Decision

Navigation is one static native-stack navigator in `src/app/navigation/RootNavigator.tsx`. Screens
are imported from feature public APIs. Auth-dependent screens use static groups with `if` hooks
(`useIsSignedIn` / `useIsSignedOut`). Deep links use `linking.enabled: 'auto'` with the app scheme
as the prefix, so each screen's path comes from the config. `RootParamList` is declared globally
from the navigator's type.

## Alternatives considered

- Dynamic JSX API: more flexible at runtime, but param types and linking config are maintained by
  hand in parallel with the screens.
- Expo Router: file-based routing couples routes to the `app/` directory layout, which conflicts
  with the feature-folder architecture (ecosystem ADR-0005) and with removable modules.

## Consequences

Adding a screen is one entry in the static config; types and deep-link paths follow. Screens whose
presence depends on runtime data beyond the provided `if` hooks need a nested dynamic navigator.
