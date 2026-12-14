import fs from 'node:fs';
import { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export interface QueryResultRow {
  [column: string]: unknown;
}

export interface DbQueryResult<T extends QueryResultRow = QueryResultRow> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<DbQueryResult<T>>;
  exec?(sql: string): Promise<void>;
}

let pgPool: Pool | null = null;
let pgliteInstance: PGlite | null = null;
let initPromise: Promise<void> | null = null;

async function ensureInitialized(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (env.dbEngine === 'postgres') {
      pgPool = new Pool({ connectionString: env.databaseUrl, max: 20 });
      await pgPool.query('SELECT 1');
      logger.info({ engine: 'postgres' }, 'Connected to PostgreSQL pool');
    } else {
      const target = env.pgliteDataDir;
      if (target !== 'memory://' && !target.startsWith('memory://')) {
        fs.mkdirSync(target, { recursive: true });
        pgliteInstance = new PGlite(target);
      } else {
        pgliteInstance = new PGlite();
      }
      await pgliteInstance.waitReady;
      logger.info({ engine: 'pglite', target }, 'Initialized embedded PostgreSQL engine');
    }
  })();

  return initPromise;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<DbQueryResult<T>> {
  await ensureInitialized();
  if (pgPool) {
    const res = await pgPool.query<T>(text, params);
    return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
  }
  const res = await pgliteInstance!.query<T>(text, params);
  return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
}

export async function execSql(sql: string): Promise<void> {
  await ensureInitialized();
  if (pgPool) {
    await pgPool.query(sql);
    return;
  }
  await pgliteInstance!.exec(sql);
}

export async function withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
  await ensureInitialized();

  if (pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const txClient: DbClient = {
        async query<R extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
          const res = await client.query<R>(text, params);
          return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
        },
      };
      const result = await fn(txClient);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  return pgliteInstance!.transaction(async (tx) => {
    const txClient: DbClient = {
      async query<R extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
        const res = await tx.query<R>(text, params);
        return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
      },
    };
    return fn(txClient);
  });
}

export async function checkDbHealth(): Promise<boolean> {
  try {
    await query('SELECT 1 AS ok');
    return true;
  } catch {
    return false;
  }
}

export async function closeDb(): Promise<void> {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (pgliteInstance) {
    await pgliteInstance.close();
    pgliteInstance = null;
  }
  initPromise = null;
}
