import 'dotenv/config';
import { loadEnv } from './env.js';
import { buildServer } from './server.js';

async function main() {
  const env = loadEnv();
  const app = await buildServer(env);

  await app.listen({ port: env.API_PORT, host: env.API_HOST });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
