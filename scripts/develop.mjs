// Development only. Keep the demo API alive exactly as long as the app command.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
// @module auth:start
import { demoEnabled } from './setup-env.mjs';
import { createAuthStub, DEMO_USER } from './auth-stub-server.mjs';
// @module auth:end

const env = { ...process.env };
const args = process.argv.slice(2);

// @module auth:start
let demo;
if (demoEnabled(env) && !args.some((arg) => /release/i.test(arg))) {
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
