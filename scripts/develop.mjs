// Development only. Keep the demo API alive exactly as long as the app command.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
// @module auth:start
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createAuthStub, DEMO_USER } from './auth-stub-server.mjs';
// @module auth:end

const env = { ...process.env };
const args = process.argv.slice(2);

// @module auth:start
const local = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {};
let demo;
if (
  env.NODE_ENV !== 'production' &&
  (env.EXPO_PUBLIC_APP_ENV ?? local.EXPO_PUBLIC_APP_ENV) === 'development' &&
  !args.some((arg) => /release/i.test(arg)) &&
  local.TAMSON_LOCAL_DEMO === '1' &&
  local.EXPO_PUBLIC_API_URL === 'http://localhost:4010' &&
  env.EXPO_PUBLIC_API_URL === undefined &&
  !existsSync('.env.development.local') &&
  !existsSync('.env.local')
) {
  demo = createAuthStub();
  const address = await demo.listen(0);
  env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:' + address.port;
  console.log(`Local sign-in demo: ${DEMO_USER.email} / ${DEMO_USER.password} (resets on exit)`);
}
// @module auth:end
const child = spawn(
  process.execPath,
  [createRequire(import.meta.url).resolve('expo/bin/cli'), ...args],
  { stdio: 'inherit', env },
);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('error', (error) => console.error(error.message));
child.once('close', async (code, signal) => {
  await demo?.close(); // @module auth
  process.exitCode = code ?? (signal === 'SIGINT' ? 130 : 1);
});
