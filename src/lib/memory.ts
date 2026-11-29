/** Memory model shared by server and client. See SPEC.md §2. */

export type Track = "meaning" | "reading" | "vocab";
/** kanji tracks (vocab words use the "vocab" track, keyed "v:<word>") */
export const TRACKS: Track[] = ["meaning", "reading"];

export type TrackStat = {
  attempts: number;
  correct: number;
  recent: number[]; // last 10 results, 1 = correct
  halfLife: number; // days
  lastAt: number; // ms epoch
};

export type Status = "new" | "due" | "learning" | "mastered";

const DAY = 86_400_000;
const RECENT_N = 10;
const MAX_HALF_LIFE = 365;

export function accuracy(s: TrackStat | null | undefined): number | null {
  if (!s || s.recent.length === 0) return null;
  return s.recent.reduce((a, b) => a + b, 0) / s.recent.length;
}

export function retention(s: TrackStat, now: number): number {
  const days = Math.max(0, now - s.lastAt) / DAY;
  return Math.pow(0.5, days / s.halfLife);
}

/** 0..1, or null for never-answered */
export function strength(s: TrackStat | null | undefined, now: number): number | null {
  const acc = accuracy(s);
  if (acc === null || !s) return null;
  // just answered wrong -> halve, so a miss always lands in "ต้องทวน"
  const lastWrong = s.recent[s.recent.length - 1] === 0 ? 0.5 : 1;
  return acc * retention(s, now) * lastWrong;
}

export function status(s: TrackStat | null | undefined, now: number): Status {
  const st = strength(s, now);
  if (st === null || !s) return "new";
  if (st < 0.5) return "due";
  if (st >= 0.8 && s.halfLife >= 7) return "mastered";
  return "learning";
}

/** ms epoch when strength drops below 50% (null if already due / never) */
export function dueAt(s: TrackStat | null | undefined): number | null {
  const acc = accuracy(s);
  if (!s || acc === null) return null;
  const peak = acc * (s.recent[s.recent.length - 1] === 0 ? 0.5 : 1);
  if (peak <= 0.5) return null;
  return s.lastAt + s.halfLife * Math.log2(peak / 0.5) * DAY;
}

export function updateStat(s: TrackStat | null | undefined, correct: boolean, now: number): TrackStat {
  const c = correct ? 1 : 0;
  if (!s) {
    return { attempts: 1, correct: c, recent: [c], halfLife: 1, lastAt: now };
  }
  const elapsed = Math.max(0, now - s.lastAt) / DAY;
  let halfLife: number;
  if (correct) {
    halfLife = Math.min(MAX_HALF_LIFE, s.halfLife * (1 + Math.min(1, elapsed / s.halfLife)));
  } else {
    halfLife = 1;
  }
  return {
    attempts: s.attempts + 1,
    correct: s.correct + c,
    recent: [...s.recent, c].slice(-RECENT_N),
    halfLife,
    lastAt: now,
  };
}

export const STATUS_LABEL: Record<Status, string> = {
  new: "ใหม่",
  due: "ต้องทวน",
  learning: "กำลังจำ",
  mastered: "จำได้ดี",
};

export type StatsMap = Record<string, Partial<Record<Track, TrackStat>>>;
