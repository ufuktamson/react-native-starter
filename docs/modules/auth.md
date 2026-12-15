# Auth module (optional)

Email and password sign-in, registration and sign-out against a REST API that implements
`contracts/openapi.json`, with access and refresh tokens. Removable at initialization.

Registration uses the shared 12–128 character password rule. Existing-account sign-in
continues to accept shorter passwords. The client translates server-side registration
validation, including rejected common passwords. The local stub exercises a representative
common-password rejection. NestJS owns the production password policy.

## What it does

| Operation         | Contract                         |
| ----------------- | -------------------------------- |
| Sign in           | `POST /v1/auth/sessions`         |
| Refresh           | `POST /v1/auth/sessions/refresh` |
| Sign out (revoke) | `POST /v1/auth/sessions/revoke`  |
| Current user      | `GET /v1/users/me`               |
| Register          | `POST /v1/users`                 |

- **Token storage:** the access token stays in memory. The refresh token is stored with
  `expo-secure-store` (iOS Keychain, Android Keystore-backed encryption), readable only when the
  device is unlocked and never migrated to other devices or backups. A token left by a previous
  install (the iOS Keychain survives uninstall) is discarded on first use.
- **Session states:** `restoring` → `signedIn`, `signedOut` or `unavailable` (the server could not
  be reached; the stored token is kept and the app works signed out until retry).
- **Refresh:** a 401 on an authenticated request triggers one refresh shared by all concurrent
  requests (single flight); each request is retried at most once. Any 401 from the refresh ends the
  session. `REFRESH_TOKEN_SUPERSEDED` (another request rotated the token first) re-reads the stored
  token once.
- **Sign-out:** clears local state first, then revokes on the server; a failed revoke does not keep
  the user signed in. If sign-out overtakes a sign-in, the client attempts to revoke the discarded
  session using only its own refresh token.
- **Registration:** the Register screen is offered only when the server supports it (a 404 from
  `POST /v1/users` hides it).
- **Errors:** Problem Details responses map to translated messages by `code`; field errors appear
  under their inputs.

## Configuration

| Variable              | Default                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `EXPO_PUBLIC_API_URL` | Development: `http://localhost:4010` (iOS), `http://10.0.2.2:4010` (Android emulator). Required in `preview` and `production`; must be `https://` in `production`. |

The value is public (embedded in the bundle). A missing or invalid value fails fast at startup: the
app shows its error screen and the logged `ConfigError` names the invalid field.

## Local stub

Generated standalone projects default to **Local demo** when you omit `localApiUrl`.
Run `npm run ios` or `npm run android` and open the account section on Home.
Use `demo@example.com` / `demo-password`. The app command starts the in-memory API on a free loopback port. Accounts reset on exit.
An API URL set in the shell or a higher-priority Expo environment file disables the automatic demo. Start that server first (`npm run dev` for a new NestJS project), then register.
The full stack uses its own API. The manual `npm run auth:stub` command remains available for tests on port 4010.

```sh
npm run auth:stub
```

Serves the contract in memory on `http://127.0.0.1:4010` with the account `demo@example.com` /
`demo-password` ([ADR-0003](../adr/0003-local-auth-stub-server.md)). Environment variables:
`AUTH_STUB_PORT`, `AUTH_STUB_HOST`, `ACCESS_TOKEN_TTL_SECONDS` (900), `REFRESH_TOKEN_TTL_SECONDS`
(30 days), `REFRESH_REUSE_GRACE_SECONDS` (10), `REGISTRATION_ENABLED` (`true`),
`AUTH_STUB_LATENCY_MS` (0). After five failed sign-ins in a minute it answers `RATE_LIMITED`.

On a physical device, run the stub with `AUTH_STUB_HOST=0.0.0.0` and set `EXPO_PUBLIC_API_URL` to
the computer's LAN address; only do this on a trusted network.

## Code

```text
src/features/auth/
  api/            contract types and the HTTP calls (types are hand-written: ADR-0005)
  session/        sessionManager (state machine), refresh token storage, HTTP hooks
  screens/        SignIn, Register, Account
  components/     AccountSection (home screen card)
  AuthProvider.tsx, hooks.ts, schemas.ts, errorMessage.ts, config.ts, i18n/
contracts/openapi.json
scripts/auth-stub-server.mjs
e2e/flows/auth-sign-in-out.yaml
```

The module plugs into the app through `src/app/features.ts` (translations, provider, home
section), the auth screens in `src/app/navigation/RootNavigator.tsx`, and `createHttpClient` hooks
(`onRequest` adds the bearer token, `onResponseError` refreshes and retries).

## Authenticated requests from another feature

Import both hooks from `@/features/auth` and call them under the app's auth provider. Use a
feature name as the first key part, followed by the resource and its parameters. The second
element of the returned key is the account scope. Disable the query when that scope is `null`.
Always forward TanStack Query's abort signal. When the account changes, the provider removes
queries for the previous scope and aborts pending reads that consume the signal.

```tsx
import { useQuery } from '@tanstack/react-query';
import { useAccountQueryKey, useAuthenticatedHttp } from '@/features/auth';

interface Invoice {
  id: string;
}

function useInvoices() {
  const http = useAuthenticatedHttp();
  const queryKey = useAccountQueryKey('invoices', 'list');
  return useQuery({
    queryKey,
    enabled: queryKey[1] !== null,
    queryFn: async ({ signal }) => (await http.get<Invoice[]>('/v1/invoices', { signal })).data,
  });
}
```

Keep consumers in auth-dependent features. Register downstream optional consumers with
`dependsOn: ["auth"]` in the starter's module manifest so they can be removed with auth.

## Tests

- Jest: session manager (refresh races, supersede, reuse), HTTP hooks, storage, config, error
  messages, API calls, UI flows through the real navigator, and a contract test against
  `contracts/openapi.json`.
- `src/features/auth/__tests__/stub.integration.test.ts` runs the real client against the stub.
- `npm run test:scripts` covers the stub; `e2e/flows/auth-sign-in-out.yaml` signs in and out on a
  device.

## Against a real API

`npm run test:live` runs `src/features/auth/__tests__/api.live.test.ts` against the API at
`AUTH_LIVE_API_URL` (for example the NestJS starter) instead of the stub. It uses the real Axios
client, hooks and session manager; only secure storage is in memory. It covers sign-in with an account
registered on the web, server-side password errors in both languages, Problem Details, two isolated
devices, refresh after real access-token expiry, sign-out and an API outage. The outage test takes
`LIVE_API_STOP_COMMAND` and `LIVE_API_START_COMMAND` as JSON arrays containing the executable followed
by its arguments. The engineering-standards integration runner provides them. `npm run test:live`
runs separately from `npm test`.

## Removing it

<!-- @setup:start -->

In the starter: initialize without `auth` in `modules` (`npm run init`). Initialization deletes the
paths and packages listed in `starter.modules.json` and every line tagged for the module.

<!-- @setup:end -->

In a generated project, delete the paths listed under Code, the tagged lines in
`src/app/features.ts`, `src/app/i18next.d.ts`, `src/app/navigation/RootNavigator.tsx`,
`app.config.ts` (`expo-secure-store` plugin), `jest.setup.ts`, `src/types/env.d.ts` and
`.env.example`, then `npm uninstall expo-secure-store`, remove the
`auth:stub` script and apply the native changes (the `expo-secure-store` backup rules in
`AndroidManifest.xml`).

Forms, reachability and query defaults belong to core. Removing auth keeps React Hook Form,
Yup and the resolver so the Home note preview stays available.
