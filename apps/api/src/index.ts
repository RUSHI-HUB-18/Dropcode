import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { loadEnv } from './env.js';
import { initDatabase } from './lib/db.js';
import { buildServer } from './server.js';

// Load local .env from workspace root or current package directory without overriding existing env vars.
const rootEnvPath = resolve(process.cwd(), '../../.env');
if (existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}
dotenv.config();

async function main() {
  const env = loadEnv();
  const dbHandle = initDatabase(env);
  const app = await buildServer(env, dbHandle?.db ?? null);

  app.addHook('onClose', async () => {
    if (dbHandle) {
      await dbHandle.pool.end();
    }
  });

  await app.listen({ port: env.API_PORT, host: env.API_HOST });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
