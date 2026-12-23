/**
 * One-command production start for single-instance hosts (Replit, Railway,
 * Render): fills in what can be worked out, applies migrations, starts Next.
 * Only DATABASE_URL is strictly required. Anything set explicitly wins.
 */
import { spawn, spawnSync } from 'node:child_process';
import { hkdfSync } from 'node:crypto';
import { createRequire } from 'node:module';

const env = process.env;
if (!env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Attach a PostgreSQL database first.');
  process.exit(1);
}
env.DIRECT_URL ||= env.DATABASE_URL;

if (!env.AUTH_TOKEN_SECRET) {
  // Derived from the database credentials, which are already secret and stable
  // across restarts. Changing the database password signs everyone out.
  env.AUTH_TOKEN_SECRET = Buffer.from(hkdfSync('sha256', env.DATABASE_URL, 'dealeros-ai', 'auth-token-secret', 48)).toString('base64url');
  console.log('AUTH_TOKEN_SECRET is not set; using one derived from DATABASE_URL.');
}

if (!env.NEXT_PUBLIC_APP_URL) {
  const domain = env.REPLIT_DOMAINS?.split(',')[0] || env.RAILWAY_PUBLIC_DOMAIN;
  env.NEXT_PUBLIC_APP_URL = env.RENDER_EXTERNAL_URL || (domain ? `https://${domain}` : 'http://localhost:3000');
}

const require = createRequire(import.meta.url);
const migrate = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], { stdio: 'inherit', env });
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

const server = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-H', '0.0.0.0', '-p', env.PORT || '3000'], { stdio: 'inherit', env });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
server.on('exit', (code) => process.exit(code ?? 0));
