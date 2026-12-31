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
      idleTimeoutMillis: isServerless ? 5000 : 10000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    };
  }

  return {
    host: cleanEnvValue(process.env['SQL_HOST']),
    user: cleanEnvValue(process.env['SQL_USER']),
    password: cleanEnvValue(process.env['SQL_PASSWORD']),
    database: cleanEnvValue(process.env['SQL_DB_NAME']),
    max: isServerless ? 3 : 10,
    idleTimeoutMillis: isServerless ? 5000 : 10000,
    connectionTimeoutMillis: 15000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    allowExitOnIdle: true,
  };
}

function isTransientIdleDisconnect(err: Error & { code?: string }): boolean {
  const msg = (err.message || '').toLowerCase();
  const code = (err.code || '').toUpperCase();
  return (
    msg.includes('connection terminated') ||
    msg.includes('connection reset') ||
    msg.includes('socket closed') ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'EPIPE' ||
    code === '57P01'
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err: Error & { code?: string }) => {
      if (isTransientIdleDisconnect(err)) {
        // Hosted Postgres / poolers periodically close idle sockets; pg.Pool automatically
        // evicts the dropped client and opens a fresh one on the next query.
        console.warn('[db] Idle PostgreSQL connection closed by upstream; pool will reconnect cleanly.');
        return;
      }
      console.error('[db] PostgreSQL pool error:', err.message);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });

let schemaReadyPromise: Promise<void> | null = null;

export function ensureExtendedSchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      try {
        await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS upi_id TEXT`);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS expense_splits (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Food & Dining',
            total_amount_paise INTEGER NOT NULL,
            my_share_paise INTEGER NOT NULL,
            paid_by_me BOOLEAN NOT NULL DEFAULT TRUE,
            split_date TEXT NOT NULL,
            notes TEXT,
            expense_id INTEGER REFERENCES expenses(id) ON DELETE SET NULL,
            status TEXT NOT NULL DEFAULT 'open',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS expense_splits_user_id_idx ON expense_splits(user_id)`);
        await pool.query(`CREATE INDEX IF NOT EXISTS expense_splits_status_idx ON expense_splits(user_id, status)`);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS split_participants (
            id SERIAL PRIMARY KEY,
            split_id INTEGER NOT NULL REFERENCES expense_splits(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            friend_name TEXT NOT NULL,
            friend_upi_id TEXT,
            share_paise INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            settled_at TIMESTAMPTZ,
            last_reminded_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS split_participants_split_id_idx ON split_participants(split_id)`);
        await pool.query(`CREATE INDEX IF NOT EXISTS split_participants_user_id_idx ON split_participants(user_id)`);
      } catch (err) {
        schemaReadyPromise = null;
        throw err;
      }
    })();
  }
  return schemaReadyPromise;
}
