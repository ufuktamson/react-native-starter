# ADR-0002: Use AsyncStorage for persisted preferences

- Status: Accepted
- Date: 2026-12-10
- Scope: react-native-starter

## Context

Preferences (language, theme) must survive restarts and be available before the first screen is
shown. Candidates: `@react-native-async-storage/async-storage` (Expo-managed, asynchronous) and
`react-native-mmkv` (synchronous, faster, additional native module).

## Decision

Preferences are a zustand store persisted through `createPersistStorage` on AsyncStorage, under an
`app:` key prefix, with a schema version and a sanitizer that drops unknown values. The native
splash screen stays visible until rehydration finishes, at most 3 seconds. Secrets are never
stored in AsyncStorage (it is not encrypted). <!-- @module auth -->

## Alternatives considered

- MMKV: synchronous reads avoid the rehydration wait, but add a native dependency outside the
  Expo SDK's managed set. Rehydration of one small key was not measurably visible at startup on
  the review machine (iOS simulator); revisit with an ADR if it becomes visible.

## Consequences

Startup waits for one asynchronous read behind the splash screen. Persisted stores must handle
missing or invalid data (the sanitizer and the version field do).
