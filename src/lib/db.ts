import "server-only";
import { createClient, type Client, type InStatement, type InValue } from "@libsql/client";

let client: Client | null = null;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS tags (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL UNIQUE,
     color TEXT NOT NULL DEFAULT '#2b4c7e',
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS kanji_tags (
     char TEXT NOT NULL,
     tag_id INTEGER NOT NULL,
     PRIMARY KEY (char, tag_id)
   )`,
  `CREATE TABLE IF NOT EXISTS kanji_notes (
     char TEXT PRIMARY KEY,
     meaning_th TEXT,
     note TEXT,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS track_stats (
     char TEXT NOT NULL,
     track TEXT NOT NULL,
     attempts INTEGER NOT NULL,
     correct INTEGER NOT NULL,
     recent TEXT NOT NULL,
     half_life REAL NOT NULL,
     last_at INTEGER NOT NULL,
     PRIMARY KEY (char, track)
   )`,
  `CREATE TABLE IF NOT EXISTS sessions (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     started_at INTEGER NOT NULL,
     finished_at INTEGER,
     config TEXT NOT NULL,
     total INTEGER NOT NULL,
     answered INTEGER NOT NULL DEFAULT 0,
     correct INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE TABLE IF NOT EXISTS attempts (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     session_id INTEGER,
     char TEXT NOT NULL,
     track TEXT NOT NULL,
     qtype TEXT NOT NULL,
     word_id INTEGER,
     correct INTEGER NOT NULL,
     answered_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS attempts_char ON attempts(char, answered_at)`,
  `CREATE TABLE IF NOT EXISTS study_sets (
     kind TEXT PRIMARY KEY,
     size INTEGER NOT NULL,
     n5_first INTEGER NOT NULL,
     seed INTEGER NOT NULL,
     groups TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
];

function db(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL || "file:local.db";
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  return client;
}

/**
 * Run fn; if the tables don't exist yet (fresh database), create them once and retry.
 * This avoids an extra round trip to the database on every cold start.
 */
async function withSchema<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const c = db();
  try {
    return await fn(c);
  } catch (e) {
    if (!String(e).includes("no such table")) throw e;
    await c.batch(SCHEMA, "write");
    return fn(c);
  }
}

export async function query<T = Record<string, unknown>>(sql: string, args: InValue[] = []): Promise<T[]> {
  const rs = await withSchema((c) => c.execute({ sql, args }));
  return rs.rows as unknown as T[];
}

/** several reads in ONE round trip */
export async function readMany(stmts: InStatement[]) {
  return withSchema((c) => c.batch(stmts, "read"));
}

export async function run(sql: string, args: InValue[] = []) {
  return withSchema((c) => c.execute({ sql, args }));
}

export async function batch(stmts: { sql: string; args: InValue[] }[]) {
  return withSchema((c) => c.batch(stmts, "write"));
}
