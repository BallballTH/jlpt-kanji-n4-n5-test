/** Fixed random study sets: generation (seeded) and per-set progress. Shared by server and client. */
import { KANJI } from "./kanji-data";
import { status, strength, type StatsMap, type Status, type Track } from "./memory";
import type { SetKind } from "./repo";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** items: [key, level] — split into groups of `size`; N5 items first when n5First */
export function makeGroups(items: [string, number][], size: number, n5First: boolean, seed: number): string[][] {
  const rnd = mulberry32(seed);
  const ordered = n5First
    ? [...seededShuffle(items.filter((x) => x[1] === 5), rnd), ...seededShuffle(items.filter((x) => x[1] !== 5), rnd)]
    : seededShuffle(items, rnd);
  const groups: string[][] = [];
  for (let i = 0; i < ordered.length; i += size) groups.push(ordered.slice(i, i + size).map((x) => x[0]));
  // fold a tiny last group into the previous one
  if (groups.length > 1 && groups[groups.length - 1].length < Math.ceil(size / 3)) {
    const last = groups.pop()!;
    groups[groups.length - 1].push(...last);
  }
  return groups;
}

export const kanjiItems = (): [string, number][] => KANJI.map((k) => [k.char, k.level]);

const TRACKS_OF: Record<SetKind, Track[]> = { kanji: ["meaning", "reading"], vocab: ["vocab"] };

export type SetProgress = { counts: Record<Status, number>; avg: number; total: number; done: boolean };

/** item status = worst status across its tracks; avg = mean strength (unseen = 0) */
export function setProgress(keys: string[], kind: SetKind, stats: StatsMap, now: number): SetProgress {
  const counts: Record<Status, number> = { new: 0, due: 0, learning: 0, mastered: 0 };
  let sum = 0;
  for (const key of keys) {
    const tracks = TRACKS_OF[kind];
    const sts = tracks.map((t) => status(stats[key]?.[t], now));
    const item: Status = sts.every((x) => x === "new")
      ? "new"
      : sts.includes("due")
        ? "due"
        : sts.every((x) => x === "mastered")
          ? "mastered"
          : "learning";
    counts[item]++;
    sum += tracks.reduce((a, t) => a + (strength(stats[key]?.[t], now) ?? 0), 0) / tracks.length;
  }
  return { counts, avg: keys.length ? sum / keys.length : 0, total: keys.length, done: counts.mastered === keys.length };
}

export const SET_KIND_LABEL: Record<SetKind, string> = { kanji: "คันจิ", vocab: "คำศัพท์" };

/** "kanji-3" <-> { kind, index (0-based) } */
export function parseSetRef(ref: string | null | undefined): { kind: SetKind; index: number } | null {
  const m = /^(kanji|vocab)-(\d+)$/.exec(ref ?? "");
  return m ? { kind: m[1] as SetKind, index: Number(m[2]) - 1 } : null;
}
