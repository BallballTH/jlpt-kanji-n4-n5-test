import "server-only";
import { createClient, type Client, type InStatement, type InValue } from "@libsql/client";

let client: Client | null = null;

/** bump when the schema changes; ensureSchema() migrates older databases */
const VERSION = 2;

/** Current schema (v2): every piece of progress belongs to a user. */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS users (
     id INTEGER PRIMARY KEY,
     username TEXT NOT NULL UNIQUE COLLATE NOCASE,
     pw_hash TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS tags (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id INTEGER NOT NULL,
     name TEXT NOT NULL,
     color TEXT NOT NULL DEFAULT '#2b4c7e',
     created_at INTEGER NOT NULL,
     UNIQUE (user_id, name)
   )`,
  `CREATE TABLE IF NOT EXISTS kanji_tags (
     user_id INTEGER NOT NULL,
     char TEXT NOT NULL,
     tag_id INTEGER NOT NULL,
     PRIMARY KEY (char, tag_id)
   )`,
  `CREATE TABLE IF NOT EXISTS kanji_notes (
     user_id INTEGER NOT NULL,
     char TEXT NOT NULL,
     meaning_th TEXT,
     note TEXT,
     updated_at INTEGER NOT NULL,
     PRIMARY KEY (user_id, char)
   )`,
  `CREATE TABLE IF NOT EXISTS track_stats (
     user_id INTEGER NOT NULL,
     char TEXT NOT NULL,
     track TEXT NOT NULL,
     attempts INTEGER NOT NULL,
     correct INTEGER NOT NULL,
     recent TEXT NOT NULL,
     half_life REAL NOT NULL,
     last_at INTEGER NOT NULL,
     PRIMARY KEY (user_id, char, track)
   )`,
  `CREATE TABLE IF NOT EXISTS sessions (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id INTEGER NOT NULL DEFAULT 1,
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
     answered_at INTEGER NOT NULL,
     user_id INTEGER NOT NULL DEFAULT 1
   )`,
  `CREATE TABLE IF NOT EXISTS study_sets (
     user_id INTEGER NOT NULL,
     kind TEXT NOT NULL,
     size INTEGER NOT NULL,
     n5_first INTEGER NOT NULL,
     seed INTEGER NOT NULL,
     groups TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (user_id, kind)
   )`,
];

const INDEXES = [
  `DROP INDEX IF EXISTS attempts_char`,
  `CREATE INDEX IF NOT EXISTS attempts_user_char ON attempts(user_id, char, answered_at)`,
  `CREATE INDEX IF NOT EXISTS attempts_user_time ON attempts(user_id, answered_at)`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id, started_at)`,
  `CREATE INDEX IF NOT EXISTS kanji_tags_user ON kanji_tags(user_id)`,
];

/**
 * v1 (single account) -> v2. Everything that already exists becomes the progress of
 * user id 1, the owner account (claimed on first login with APP_PASSWORD).
 * Tables whose primary key changes are rebuilt; the others just get a user_id column.
 */
const MIGRATE_V1 = [
  // v1 tables added over time may be missing in a very old database
  `CREATE TABLE IF NOT EXISTS tags (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE,
     color TEXT NOT NULL DEFAULT '#2b4c7e', created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS kanji_tags (char TEXT NOT NULL, tag_id INTEGER NOT NULL, PRIMARY KEY (char, tag_id))`,
  `CREATE TABLE IF NOT EXISTS kanji_notes (char TEXT PRIMARY KEY, meaning_th TEXT, note TEXT, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, started_at INTEGER NOT NULL,
     finished_at INTEGER, config TEXT NOT NULL, total INTEGER NOT NULL, answered INTEGER NOT NULL DEFAULT 0,
     correct INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER, char TEXT NOT NULL,
     track TEXT NOT NULL, qtype TEXT NOT NULL, word_id INTEGER, correct INTEGER NOT NULL, answered_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS study_sets (kind TEXT PRIMARY KEY, size INTEGER NOT NULL, n5_first INTEGER NOT NULL,
     seed INTEGER NOT NULL, groups TEXT NOT NULL, created_at INTEGER NOT NULL)`,

  `CREATE TABLE tags_v2 (
     id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL,
     color TEXT NOT NULL DEFAULT '#2b4c7e', created_at INTEGER NOT NULL, UNIQUE (user_id, name))`,
  `INSERT INTO tags_v2 (id, user_id, name, color, created_at) SELECT id, 1, name, color, created_at FROM tags`,
  `DROP TABLE tags`,
  `ALTER TABLE tags_v2 RENAME TO tags`,

  `CREATE TABLE kanji_tags_v2 (user_id INTEGER NOT NULL, char TEXT NOT NULL, tag_id INTEGER NOT NULL, PRIMARY KEY (char, tag_id))`,
  `INSERT INTO kanji_tags_v2 SELECT 1, char, tag_id FROM kanji_tags`,
  `DROP TABLE kanji_tags`,
  `ALTER TABLE kanji_tags_v2 RENAME TO kanji_tags`,

  `CREATE TABLE kanji_notes_v2 (user_id INTEGER NOT NULL, char TEXT NOT NULL, meaning_th TEXT, note TEXT,
     updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, char))`,
  `INSERT INTO kanji_notes_v2 SELECT 1, char, meaning_th, note, updated_at FROM kanji_notes`,
  `DROP TABLE kanji_notes`,
  `ALTER TABLE kanji_notes_v2 RENAME TO kanji_notes`,

  `CREATE TABLE track_stats_v2 (user_id INTEGER NOT NULL, char TEXT NOT NULL, track TEXT NOT NULL,
     attempts INTEGER NOT NULL, correct INTEGER NOT NULL, recent TEXT NOT NULL, half_life REAL NOT NULL,
     last_at INTEGER NOT NULL, PRIMARY KEY (user_id, char, track))`,
  `INSERT INTO track_stats_v2 SELECT 1, char, track, attempts, correct, recent, half_life, last_at FROM track_stats`,
  `DROP TABLE track_stats`,
  `ALTER TABLE track_stats_v2 RENAME TO track_stats`,

  `CREATE TABLE study_sets_v2 (user_id INTEGER NOT NULL, kind TEXT NOT NULL, size INTEGER NOT NULL,
     n5_first INTEGER NOT NULL, seed INTEGER NOT NULL, groups TEXT NOT NULL, created_at INTEGER NOT NULL,
     PRIMARY KEY (user_id, kind))`,
  `INSERT INTO study_sets_v2 SELECT 1, kind, size, n5_first, seed, groups, created_at FROM study_sets`,
  `DROP TABLE study_sets`,
  `ALTER TABLE study_sets_v2 RENAME TO study_sets`,

  `ALTER TABLE sessions ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE attempts ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1`,
];

function db(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL || "file:local.db";
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  return client;
}

async function version(c: Client): Promise<number> {
  try {
    const rs = await c.execute("SELECT v FROM meta WHERE k = 'schema'");
    return Number(rs.rows[0]?.v ?? 0);
  } catch {
    return 0; // no meta table yet
  }
}

async function migrate(c: Client) {
  if ((await version(c)) >= VERSION) return;
  // v1 databases have track_stats without a user_id column
  const rs = await c.execute(
    `SELECT (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'track_stats') AS has_table,
            (SELECT COUNT(*) FROM pragma_table_info('track_stats') WHERE name = 'user_id') AS has_user`,
  );
  const old = Number(rs.rows[0].has_table) > 0 && Number(rs.rows[0].has_user) === 0;
  const done = `INSERT INTO meta (k, v) VALUES ('schema', '${VERSION}') ON CONFLICT(k) DO UPDATE SET v = excluded.v`;
  try {
    // tables that don't exist yet are created by SCHEMA; old ones are rebuilt by MIGRATE_V1
    const stmts = old
      ? [SCHEMA[0], SCHEMA[1], ...MIGRATE_V1, ...SCHEMA.slice(2), ...INDEXES, done]
      : [...SCHEMA, ...INDEXES, done];
    await c.batch(stmts, "write"); // one transaction: all or nothing
  } catch (e) {
    // another instance may have migrated at the same moment
    if ((await version(c)) < VERSION) throw e;
  }
}

let ready: Promise<void> | null = null;

/** Make sure the schema is current (checked once per server instance). */
async function conn(): Promise<Client> {
  const c = db();
  ready ??= migrate(c).catch((e) => {
    ready = null;
    throw e;
  });
  await ready;
  return c;
}

export async function query<T = Record<string, unknown>>(sql: string, args: InValue[] = []): Promise<T[]> {
  const rs = await (await conn()).execute({ sql, args });
  return rs.rows as unknown as T[];
}

/** several reads in ONE round trip */
export async function readMany(stmts: InStatement[]) {
  return (await conn()).batch(stmts, "read");
}

export async function run(sql: string, args: InValue[] = []) {
  return (await conn()).execute({ sql, args });
}

export async function batch(stmts: { sql: string; args: InValue[] }[]) {
  return (await conn()).batch(stmts, "write");
}
