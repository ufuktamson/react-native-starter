# ADR-0004: ESLint 10 flat config without `eslint-config-expo`

- Status: Proposed (engineering-standards ADR-0014, pending owner review)
- Date: 2026-12-10
- Scope: react-native-starter

## Context

The approved baseline uses ESLint 10. On 2026-12-10, `eslint-config-expo` 58.0.4 itself accepted
`eslint >=8.10`, but it depends on `eslint-plugin-react` 7.37.5 (peer `eslint` up to `^9.7`) and
`eslint-plugin-import` 2.32.0 (peer `eslint` up to `^9`), the latest stable releases of both
(`npm view <package> peerDependencies`). Installing it with ESLint 10 would require
`--legacy-peer-deps`, which the dependency policy forbids.

## Decision

`eslint.config.mjs` composes `@eslint/js` recommended, `typescript-eslint` `strictTypeChecked` and
`stylisticTypeChecked` with the project service, `eslint-plugin-react-hooks` recommended (including
React Compiler checks) and `eslint-config-prettier`. Repository rules add the layer boundaries
(`no-restricted-imports`) and the environment-variable rules (`no-restricted-properties`,
`no-restricted-syntax`). Lint runs with `--max-warnings=0`.

## Alternatives considered

- ESLint 9 with `eslint-config-expo`: contradicts the approved baseline.
- `--legacy-peer-deps`: forbidden; hides real incompatibilities.

## Consequences

Expo-specific lint rules (for example `expo/no-env-var-destructuring`) are replaced by the
repository's own `no-restricted-syntax` rules. Revisit when `eslint-plugin-react` and `eslint-plugin-import` support ESLint 10.
