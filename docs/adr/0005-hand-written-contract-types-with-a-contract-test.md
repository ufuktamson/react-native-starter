# ADR-0005: Hand-written API contract types with a contract test

- Status: Proposed (engineering-standards ADR-0013, pending owner review)
- Date: 2026-12-10
- Scope: react-native-starter (auth module)

## Context

Ecosystem standards prefer types generated from the OpenAPI contract. On 2026-12-10,
`openapi-typescript` 7.13.0, its latest stable release, declared a peer dependency on TypeScript 5
(`npm view openapi-typescript@7.13.0 peerDependencies`), while the approved baseline is TypeScript
6.0. The same finding is recorded in engineering-standards ADR-0013 (Proposed).

## Decision

`src/features/auth/api/types.ts` holds hand-written request, response and error-code types for the
five auth operations. A Jest contract test reads `contracts/openapi.json` and fails when an
operation, a required field, a property set or an error code differs from the types and constants.

## Alternatives considered

- `openapi-typescript` with `--legacy-peer-deps`: forbidden by the dependency policy.
- Runtime validation of every response with a schema library: more code at runtime for a contract
  the test already pins.

## Consequences

A contract change needs an edit to `types.ts`; the contract test makes a missed edit fail CI.
Revisit when `openapi-typescript` supports TypeScript 6.
