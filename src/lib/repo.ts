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

const SQL_STATS = "SELECT * FROM track_stats";
const SQL_TAGS = `SELECT t.id, t.name, t.color, COUNT(kt.char) AS count
     FROM tags t LEFT JOIN kanji_tags kt ON kt.tag_id = t.id
     GROUP BY t.id ORDER BY t.name`;
const SQL_KANJI_TAGS = "SELECT char, tag_id FROM kanji_tags";
const SQL_NOTES = "SELECT char, meaning_th, note FROM kanji_notes";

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

export async function saveSets(kind: SetKind, size: number, n5First: boolean, seed: number, groups: string[][]) {
  await run(
    `INSERT INTO study_sets (kind, size, n5_first, seed, groups, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(kind) DO UPDATE SET size = excluded.size, n5_first = excluded.n5_first, seed = excluded.seed,
       groups = excluded.groups, created_at = excluded.created_at`,
    [kind, size, n5First ? 1 : 0, seed, JSON.stringify(groups), Date.now()],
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
export async function snapshot(opts: { sessions?: boolean; todaySince?: number; attemptsFor?: string } = {}): Promise<Snapshot> {
  const stmts: { sql: string; args: (string | number)[] }[] = [
    { sql: SQL_STATS, args: [] },
    { sql: SQL_TAGS, args: [] },
    { sql: SQL_KANJI_TAGS, args: [] },
    { sql: SQL_NOTES, args: [] },
    { sql: "SELECT * FROM study_sets", args: [] },
  ];
  if (opts.sessions) stmts.push({ sql: "SELECT * FROM sessions WHERE answered > 0 ORDER BY started_at DESC LIMIT 8", args: [] });
  if (opts.todaySince !== undefined)
    stmts.push({
      sql: "SELECT COUNT(*) AS n, COALESCE(SUM(correct),0) AS c FROM attempts WHERE answered_at >= ?",
      args: [opts.todaySince],
    });
  if (opts.attemptsFor)
    stmts.push({ sql: "SELECT * FROM attempts WHERE char = ? ORDER BY answered_at DESC LIMIT 30", args: [opts.attemptsFor] });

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

export async function getStats(): Promise<StatsMap> {
  const rows = await query<StatRow>("SELECT * FROM track_stats");
  const map: StatsMap = {};
  for (const r of rows) {
    (map[r.char] ??= {})[r.track] = rowToStat(r);
  }
  return map;
}

export async function getTags(): Promise<Tag[]> {
  const rows = await query<Tag>(
    `SELECT t.id, t.name, t.color, COUNT(kt.char) AS count
     FROM tags t LEFT JOIN kanji_tags kt ON kt.tag_id = t.id
     GROUP BY t.id ORDER BY t.name`,
  );
  return rows.map((r) => ({ ...r, id: Number(r.id), count: Number(r.count) }));
}

/** char -> tag ids */
export async function getKanjiTags(): Promise<Record<string, number[]>> {
  const rows = await query<{ char: string; tag_id: number }>("SELECT char, tag_id FROM kanji_tags");
  const map: Record<string, number[]> = {};
  for (const r of rows) (map[r.char] ??= []).push(Number(r.tag_id));
  return map;
}

export async function getNotes(): Promise<Record<string, Note>> {
  const rows = await query<{ char: string } & Note>("SELECT char, meaning_th, note FROM kanji_notes");
  return Object.fromEntries(rows.map((r) => [r.char, { meaning_th: r.meaning_th, note: r.note }]));
}

export async function getNote(char: string): Promise<Note | null> {
  const rows = await query<Note>("SELECT meaning_th, note FROM kanji_notes WHERE char = ?", [char]);
  return rows[0] ?? null;
}

export async function saveNote(char: string, meaningTh: string | null, note: string | null) {
  await run(
    `INSERT INTO kanji_notes (char, meaning_th, note, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(char) DO UPDATE SET meaning_th = excluded.meaning_th, note = excluded.note, updated_at = excluded.updated_at`,
    [char, meaningTh, note, Date.now()],
  );
}

export async function createTag(name: string, color: string) {
  await run("INSERT INTO tags (name, color, created_at) VALUES (?, ?, ?)", [name, color, Date.now()]);
}

export async function updateTag(id: number, name: string, color: string) {
  await run("UPDATE tags SET name = ?, color = ? WHERE id = ?", [name, color, id]);
}

export async function deleteTag(id: number) {
  await batch([
    { sql: "DELETE FROM kanji_tags WHERE tag_id = ?", args: [id] },
    { sql: "DELETE FROM tags WHERE id = ?", args: [id] },
  ]);
}

export async function addKanjiToTag(tagId: number, chars: string[]) {
  if (!chars.length) return;
  await batch(chars.map((c) => ({ sql: "INSERT OR IGNORE INTO kanji_tags (char, tag_id) VALUES (?, ?)", args: [c, tagId] })));
}

export async function removeKanjiFromTag(tagId: number, chars: string[]) {
  if (!chars.length) return;
  await batch(chars.map((c) => ({ sql: "DELETE FROM kanji_tags WHERE char = ? AND tag_id = ?", args: [c, tagId] })));
}

export async function createSession(config: unknown, total: number): Promise<number> {
  const rs = await run("INSERT INTO sessions (started_at, config, total) VALUES (?, ?, ?)", [
    Date.now(),
    JSON.stringify(config),
    total,
  ]);
  return Number(rs.lastInsertRowid);
}

export async function finishSession(id: number) {
  await run("UPDATE sessions SET finished_at = ? WHERE id = ?", [Date.now(), id]);
}

export async function recentSessions(limit = 8): Promise<SessionRow[]> {
  return query<SessionRow>("SELECT * FROM sessions WHERE answered > 0 ORDER BY started_at DESC LIMIT ?", [limit]);
}

export async function attemptsFor(char: string, limit = 30): Promise<AttemptRow[]> {
  return query<AttemptRow>("SELECT * FROM attempts WHERE char = ? ORDER BY answered_at DESC LIMIT ?", [char, limit]);
}

export async function attemptsToday(since: number): Promise<{ n: number; c: number }> {
  const rows = await query<{ n: number; c: number }>(
    "SELECT COUNT(*) AS n, COALESCE(SUM(correct),0) AS c FROM attempts WHERE answered_at >= ?",
    [since],
  );
  return { n: Number(rows[0]?.n ?? 0), c: Number(rows[0]?.c ?? 0) };
}

/** Record one answer: log it, update the cached track stat, bump the session counters. */
export async function recordAnswer(a: {
  sessionId: number | null;
  char: string;
  track: Track;
  qtype: string;
  wordId: number | null;
  correct: boolean;
}): Promise<TrackStat> {
  const now = Date.now();
  const rows = await query<StatRow>("SELECT * FROM track_stats WHERE char = ? AND track = ?", [a.char, a.track]);
  const next = updateStat(rows[0] ? rowToStat(rows[0]) : null, a.correct, now);
  const stmts = [
    {
      sql: `INSERT INTO attempts (session_id, char, track, qtype, word_id, correct, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [a.sessionId, a.char, a.track, a.qtype, a.wordId, a.correct ? 1 : 0, now],
    },
    {
      sql: `INSERT INTO track_stats (char, track, attempts, correct, recent, half_life, last_at) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(char, track) DO UPDATE SET attempts = excluded.attempts, correct = excluded.correct,
              recent = excluded.recent, half_life = excluded.half_life, last_at = excluded.last_at`,
      args: [a.char, a.track, next.attempts, next.correct, JSON.stringify(next.recent), next.halfLife, next.lastAt],
    },
  ];
  if (a.sessionId) {
    stmts.push({
      sql: "UPDATE sessions SET answered = answered + 1, correct = correct + ? WHERE id = ?",
      args: [a.correct ? 1 : 0, a.sessionId],
    });
  }
  await batch(stmts);
  return next;
}
