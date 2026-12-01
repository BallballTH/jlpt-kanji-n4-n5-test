import "server-only";
import { query, run, batch, readMany } from "./db";
import { updateStat, type StatsMap, type Track, type TrackStat } from "./memory";

export type Tag = { id: number; name: string; color: string; count: number };
export type Note = { meaning_th: string | null; note: string | null };
export type SessionRow = {
  id: number;
  started_at: number;
  finished_at: number | null;
  total: number;
  answered: number;
  correct: number;
  config: string;
};
export type AttemptRow = {
  id: number;
  char: string;
  track: Track;
  qtype: string;
  word_id: number | null;
  correct: number;
  answered_at: number;
};

type StatRow = {
  char: string;
  track: Track;
  attempts: number;
  correct: number;
  recent: string;
  half_life: number;
  last_at: number;
};

function rowToStat(r: StatRow): TrackStat {
  return {
    attempts: Number(r.attempts),
    correct: Number(r.correct),
    recent: JSON.parse(r.recent),
    halfLife: Number(r.half_life),
    lastAt: Number(r.last_at),
  };
}

// every query is scoped to one user (the ? is the user id)
const SQL_STATS = "SELECT * FROM track_stats WHERE user_id = ?";
const SQL_TAGS = `SELECT t.id, t.name, t.color, COUNT(kt.char) AS count
     FROM tags t LEFT JOIN kanji_tags kt ON kt.tag_id = t.id
     WHERE t.user_id = ? GROUP BY t.id ORDER BY t.name`;
const SQL_KANJI_TAGS = "SELECT char, tag_id FROM kanji_tags WHERE user_id = ?";
const SQL_NOTES = "SELECT char, meaning_th, note FROM kanji_notes WHERE user_id = ?";
const SQL_SETS = "SELECT * FROM study_sets WHERE user_id = ?";
const OWN_TAG = "(SELECT id FROM tags WHERE id = ? AND user_id = ?)";

function parseStats(rows: StatRow[]): StatsMap {
  const map: StatsMap = {};
  for (const r of rows) (map[r.char] ??= {})[r.track] = rowToStat(r);
  return map;
}
function parseTags(rows: Tag[]): Tag[] {
  return rows.map((r) => ({ id: Number(r.id), name: r.name, color: r.color, count: Number(r.count) }));
}
function parseKanjiTags(rows: { char: string; tag_id: number }[]): Record<string, number[]> {
  const map: Record<string, number[]> = {};
  for (const r of rows) (map[r.char] ??= []).push(Number(r.tag_id));
  return map;
}
function parseNotes(rows: ({ char: string } & Note)[]): Record<string, Note> {
  return Object.fromEntries(rows.map((r) => [r.char, { meaning_th: r.meaning_th, note: r.note }]));
}

export type SetKind = "kanji" | "vocab";
export type StudySets = { kind: SetKind; size: number; n5First: boolean; groups: string[][]; createdAt: number };
type SetsRow = { kind: SetKind; size: number; n5_first: number; seed: number; groups: string; created_at: number };

function parseSets(rows: SetsRow[]): Partial<Record<SetKind, StudySets>> {
  const out: Partial<Record<SetKind, StudySets>> = {};
  for (const r of rows) {
    out[r.kind] = {
      kind: r.kind,
      size: Number(r.size),
      n5First: !!Number(r.n5_first),
      groups: JSON.parse(r.groups),
      createdAt: Number(r.created_at),
    };
  }
  return out;
}

export async function saveSets(uid: number, kind: SetKind, size: number, n5First: boolean, seed: number, groups: string[][]) {
  await run(
    `INSERT INTO study_sets (user_id, kind, size, n5_first, seed, groups, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, kind) DO UPDATE SET size = excluded.size, n5_first = excluded.n5_first, seed = excluded.seed,
       groups = excluded.groups, created_at = excluded.created_at`,
    [uid, kind, size, n5First ? 1 : 0, seed, JSON.stringify(groups), Date.now()],
  );
}

export type Snapshot = {
  stats: StatsMap;
  tags: Tag[];
  kanjiTags: Record<string, number[]>;
  notes: Record<string, Note>;
  sessions: SessionRow[];
  today: { n: number; c: number };
  attempts: AttemptRow[];
  sets: Partial<Record<SetKind, StudySets>>;
};

/** Everything a page needs, fetched in a single database round trip. */
export async function snapshot(uid: number, opts: { sessions?: boolean; todaySince?: number; attemptsFor?: string } = {}): Promise<Snapshot> {
  const stmts: { sql: string; args: (string | number)[] }[] = [
    { sql: SQL_STATS, args: [uid] },
    { sql: SQL_TAGS, args: [uid] },
    { sql: SQL_KANJI_TAGS, args: [uid] },
    { sql: SQL_NOTES, args: [uid] },
    { sql: SQL_SETS, args: [uid] },
  ];
  if (opts.sessions)
    stmts.push({
      sql: "SELECT * FROM sessions WHERE user_id = ? AND answered > 0 ORDER BY started_at DESC LIMIT 8",
      args: [uid],
    });
  if (opts.todaySince !== undefined)
    stmts.push({
      sql: "SELECT COUNT(*) AS n, COALESCE(SUM(correct),0) AS c FROM attempts WHERE user_id = ? AND answered_at >= ?",
      args: [uid, opts.todaySince],
    });
  if (opts.attemptsFor)
    stmts.push({
      sql: "SELECT * FROM attempts WHERE user_id = ? AND char = ? ORDER BY answered_at DESC LIMIT 30",
      args: [uid, opts.attemptsFor],
    });

  const rs = await readMany(stmts);
  const rows = <T,>(i: number) => rs[i].rows as unknown as T[];
  let i = 5;
  const sessions = opts.sessions ? rows<SessionRow>(i++) : [];
  let today = { n: 0, c: 0 };
  if (opts.todaySince !== undefined) {
    const r = rows<{ n: number; c: number }>(i++)[0];
    today = { n: Number(r?.n ?? 0), c: Number(r?.c ?? 0) };
  }
  const attempts = opts.attemptsFor ? rows<AttemptRow>(i++) : [];
  return {
    stats: parseStats(rows<StatRow>(0)),
    tags: parseTags(rows<Tag>(1)),
    kanjiTags: parseKanjiTags(rows(2)),
    notes: parseNotes(rows(3)),
    sessions,
    today,
    attempts,
    sets: parseSets(rows<SetsRow>(4)),
  };
}

export async function saveNote(uid: number, char: string, meaningTh: string | null, note: string | null) {
  await run(
    `INSERT INTO kanji_notes (user_id, char, meaning_th, note, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, char) DO UPDATE SET meaning_th = excluded.meaning_th, note = excluded.note, updated_at = excluded.updated_at`,
    [uid, char, meaningTh, note, Date.now()],
  );
}

export async function createTag(uid: number, name: string, color: string) {
  await run("INSERT INTO tags (user_id, name, color, created_at) VALUES (?, ?, ?, ?)", [uid, name, color, Date.now()]);
}

export async function updateTag(uid: number, id: number, name: string, color: string) {
  await run("UPDATE tags SET name = ?, color = ? WHERE id = ? AND user_id = ?", [name, color, id, uid]);
}

export async function deleteTag(uid: number, id: number) {
  await batch([
    { sql: "DELETE FROM kanji_tags WHERE tag_id = ? AND user_id = ?", args: [id, uid] },
    { sql: "DELETE FROM tags WHERE id = ? AND user_id = ?", args: [id, uid] },
  ]);
}

/** only works on the user's own tags (OWN_TAG yields nothing otherwise) */
export async function addKanjiToTag(uid: number, tagId: number, chars: string[]) {
  if (!chars.length) return;
  await batch(
    chars.map((c) => ({
      sql: `INSERT OR IGNORE INTO kanji_tags (user_id, char, tag_id) SELECT ?, ?, id FROM ${OWN_TAG}`,
      args: [uid, c, tagId, uid],
    })),
  );
}

export async function removeKanjiFromTag(uid: number, tagId: number, chars: string[]) {
  if (!chars.length) return;
  await batch(
    chars.map((c) => ({
      sql: "DELETE FROM kanji_tags WHERE char = ? AND tag_id = ? AND user_id = ?",
      args: [c, tagId, uid],
    })),
  );
}

export async function createSession(uid: number, config: unknown, total: number): Promise<number> {
  const rs = await run("INSERT INTO sessions (user_id, started_at, config, total) VALUES (?, ?, ?, ?)", [
    uid,
    Date.now(),
    JSON.stringify(config),
    total,
  ]);
  return Number(rs.lastInsertRowid);
}

export async function finishSession(uid: number, id: number) {
  await run("UPDATE sessions SET finished_at = ? WHERE id = ? AND user_id = ?", [Date.now(), id, uid]);
}

/** Record one answer: log it, update the cached track stat, bump the session counters. */
export async function recordAnswer(uid: number, a: {
  sessionId: number | null;
  char: string;
  track: Track;
  qtype: string;
  wordId: number | null;
  correct: boolean;
}): Promise<TrackStat> {
  const now = Date.now();
  const rows = await query<StatRow>("SELECT * FROM track_stats WHERE user_id = ? AND char = ? AND track = ?", [
    uid,
    a.char,
    a.track,
  ]);
  const next = updateStat(rows[0] ? rowToStat(rows[0]) : null, a.correct, now);
  const stmts = [
    {
      sql: `INSERT INTO attempts (user_id, session_id, char, track, qtype, word_id, correct, answered_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [uid, a.sessionId, a.char, a.track, a.qtype, a.wordId, a.correct ? 1 : 0, now],
    },
    {
      sql: `INSERT INTO track_stats (user_id, char, track, attempts, correct, recent, half_life, last_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id, char, track) DO UPDATE SET attempts = excluded.attempts, correct = excluded.correct,
              recent = excluded.recent, half_life = excluded.half_life, last_at = excluded.last_at`,
      args: [uid, a.char, a.track, next.attempts, next.correct, JSON.stringify(next.recent), next.halfLife, next.lastAt],
    },
  ];
  if (a.sessionId) {
    stmts.push({
      sql: "UPDATE sessions SET answered = answered + 1, correct = correct + ? WHERE id = ? AND user_id = ?",
      args: [a.correct ? 1 : 0, a.sessionId, uid],
    });
  }
  await batch(stmts);
  return next;
}
