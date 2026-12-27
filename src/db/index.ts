import { drizzle } from 'drizzle-orm/node-postgres';
import pg, { type Pool as PgPool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

const { Pool } = pg;

declare global {
  var _postgresPool: PgPool | undefined;
}

function cleanEnvValue(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().replace(/^["']|["']$/g, '').trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function buildPoolConfig(): PoolConfig {
  const databaseUrl = cleanEnvValue(process.env['DATABASE_URL']);
  const isServerless = Boolean(process.env['VERCEL']);

  if (databaseUrl) {
    const isLocal = /localhost|127\.0\.0\.1/.test(databaseUrl);
    return {
      connectionString: databaseUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: isServerless ? 3 : 10,
      idleTimeoutMillis: isServerless ? 10000 : 30000,
      connectionTimeoutMillis: 15000,
    };
  }

  return {
    host: cleanEnvValue(process.env['SQL_HOST']),
    user: cleanEnvValue(process.env['SQL_USER']),
    password: cleanEnvValue(process.env['SQL_PASSWORD']),
    database: cleanEnvValue(process.env['SQL_DB_NAME']),
    max: isServerless ? 3 : 10,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err: Error) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
