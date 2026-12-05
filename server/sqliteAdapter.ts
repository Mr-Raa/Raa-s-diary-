import { createClient, type Client, type InValue } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';

export const TURSO_URL = (process.env.TURSO_DATABASE_URL || '').trim();
export const TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || '').trim();

export function isTursoMode(): boolean {
  return Boolean(TURSO_URL);
}

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.VERCEL
    ? '/tmp/mydayos-data'
    : path.resolve(process.cwd(), 'data');

export const DB_PATH = path.join(DATA_DIR, 'mydayos.sqlite');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDbInstance: any = null;
let tursoClientInstance: Client | null = null;

async function getLocalDb() {
  if (!localDbInstance) {
    if (process.env.VERCEL && !isTursoMode()) {
      throw new Error(
        'TURSO_DATABASE_URL is not configured in Vercel Environment Variables. Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel Settings -> Environment Variables and Redeploy.'
      );
    }
    const { DatabaseSync } = await import('node:sqlite');
    fs.mkdirSync(DATA_DIR, { recursive: true });
    localDbInstance = new DatabaseSync(DB_PATH);
    localDbInstance.exec('PRAGMA journal_mode = WAL;');
    localDbInstance.exec('PRAGMA foreign_keys = ON;');
  }
  return localDbInstance;
}

function getTursoClient(): Client {
  if (!tursoClientInstance) {
    tursoClientInstance = createClient({
      url: TURSO_URL,
      authToken: TURSO_TOKEN || undefined,
    });
  }
  return tursoClientInstance;
}

function normalizeLocalParams(params: unknown[]): Array<string | number | bigint | Uint8Array | null> {
  return params.map((p) => (p === undefined ? null : (p as string | number | bigint | Uint8Array | null)));
}

function normalizeTursoParams(params: unknown[]): InValue[] {
  return params.map((p) => (p === undefined ? null : (p as InValue)));
}

export async function dbExec(sql: string): Promise<void> {
  if (isTursoMode()) {
    await getTursoClient().executeMultiple(sql);
    return;
  }
  const db = await getLocalDb();
  db.exec(sql);
}

export async function dbGet<T = Record<string, unknown>>(
  sql: string,
  ...params: unknown[]
): Promise<T | undefined> {
  if (isTursoMode()) {
    const res = await getTursoClient().execute({
      sql,
      args: normalizeTursoParams(params),
    });
    const row = res.rows[0];
    return row ? ({ ...row } as unknown as T) : undefined;
  }
  const db = await getLocalDb();
  return db
    .prepare(sql)
    .get(...normalizeLocalParams(params)) as T | undefined;
}

export async function dbAll<T = Record<string, unknown>>(
  sql: string,
  ...params: unknown[]
): Promise<T[]> {
  if (isTursoMode()) {
    const res = await getTursoClient().execute({
      sql,
      args: normalizeTursoParams(params),
    });
    return res.rows.map((r) => ({ ...r } as unknown as T));
  }
  const db = await getLocalDb();
  return db
    .prepare(sql)
    .all(...normalizeLocalParams(params)) as T[];
}

export async function dbRun(
  sql: string,
  ...params: unknown[]
): Promise<{ changes: number }> {
  if (isTursoMode()) {
    const res = await getTursoClient().execute({
      sql,
      args: normalizeTursoParams(params),
    });
    return { changes: Number(res.rowsAffected ?? 0) };
  }
  const db = await getLocalDb();
  const info = db
    .prepare(sql)
    .run(...normalizeLocalParams(params));
  return { changes: Number(info.changes ?? 0) };
}

export async function dbClose(): Promise<void> {
  if (tursoClientInstance) {
    tursoClientInstance.close();
    tursoClientInstance = null;
  }
  if (localDbInstance) {
    localDbInstance.close();
    localDbInstance = null;
  }
}

export const db = {
  exec: dbExec,
  close: dbClose,
  prepare(sql: string) {
    return {
      get: <T = Record<string, unknown>>(...params: unknown[]) => dbGet<T>(sql, ...params),
      all: <T = Record<string, unknown>>(...params: unknown[]) => dbAll<T>(sql, ...params),
      run: (...params: unknown[]) => dbRun(sql, ...params),
    };
  },
};
