# ADR-0003: Provide a dependency-free local auth stub server

- Status: Accepted
- Date: 2026-12-10
- Scope: react-native-starter (auth module)

## Context

The auth module targets the reference auth API (`contracts/openapi.json`) that the NestJS starter
implements in a later phase. Developers and end-to-end flows need a server now, without Docker,
databases or hosted services.

## Decision

`scripts/auth-stub-server.mjs` implements the five contract operations in memory with Node.js
built-ins only: refresh token rotation with a reuse grace window, Problem Details errors with the
contract's codes, a sign-in rate limit, optional latency, and registration that can be disabled.
It listens on `127.0.0.1:4010` and ships one demo account. It is a development tool, not a
reference implementation: tokens are random strings and nothing is persisted. Node tests cover the
stub; a Jest integration test runs the app's real auth client against it.

## Alternatives considered

- Mock Service Worker or a mock server generated from OpenAPI: extra dependencies, and no
  refresh-rotation semantics.
- Waiting for the NestJS starter: blocks the module and its end-to-end flow until Phase 3.

## Consequences

The stub must follow `contracts/openapi.json`; the contract test fails when the client types drift,
and the integration test fails when the stub and client disagree. When the NestJS starter exists,
it becomes the reference server and the stub stays as the offline option.
