/** Quiz candidate pool — shared by the setup page (preview count) and the server (building). */
import { KANJI, WORDS_BY_KANJI } from "./data";
import { accuracy, strength, type StatsMap, type Track } from "./memory";

export type QType = "meaning" | "reading" | "writing";
export const QTYPE_TRACK: Record<QType, Track> = { meaning: "meaning", reading: "reading", writing: "reading" };
export const QTYPE_LABEL: Record<QType, string> = { meaning: "ความหมาย", reading: "คำอ่าน", writing: "表記" };

export type QuizConfig = {
  count: number; // 0 = all
  levels: (4 | 5)[];
  tagIds: number[]; // empty = all
  types: QType[];
  metric: "strength" | "accuracy";
  min: number; // 0..100
  max: number; // 0..100
  includeNew: boolean;
  includeSeen: boolean;
  weighted: boolean;
  /** explicit items (retry wrong / single kanji); overrides filters when present */
  items?: { char: string; type: QType }[];
};

export const DEFAULT_CONFIG: QuizConfig = {
  count: 10,
  levels: [5, 4],
  tagIds: [],
  types: ["meaning", "reading"],
  metric: "strength",
  min: 0,
  max: 100,
  includeNew: true,
  includeSeen: true,
  weighted: true,
};

export type PoolItem = { char: string; type: QType; weight: number };

export function buildPool(
  cfg: QuizConfig,
  stats: StatsMap,
  kanjiTags: Record<string, number[]>,
  now: number,
): PoolItem[] {
  if (cfg.items?.length) {
    return cfg.items.map((it) => ({ ...it, weight: 1 }));
  }
  const out: PoolItem[] = [];
  const tagSet = new Set(cfg.tagIds);
  for (const k of KANJI) {
    if (!cfg.levels.includes(k.level)) continue;
    if (tagSet.size && !(kanjiTags[k.char] ?? []).some((t) => tagSet.has(t))) continue;
    for (const type of cfg.types) {
      if (type !== "meaning" && !(WORDS_BY_KANJI.get(k.char)?.length)) continue;
      const st = stats[k.char]?.[QTYPE_TRACK[type]];
      const str = strength(st, now);
      if (str === null) {
        if (cfg.includeNew) out.push({ char: k.char, type, weight: 1 });
        continue;
      }
      if (!cfg.includeSeen) continue;
      const v = (cfg.metric === "strength" ? str : accuracy(st)!) * 100;
      if (v + 1e-9 < cfg.min || v - 1e-9 > cfg.max) continue;
      out.push({ char: k.char, type, weight: 1.05 - str });
    }
  }
  return out;
}

/** sample n items (without replacement), weighted or uniform, avoiding same kanji back-to-back */
export function sample(pool: PoolItem[], n: number, weighted: boolean, rnd = Math.random): PoolItem[] {
  const items = [...pool];
  const take = n <= 0 ? items.length : Math.min(n, items.length);
  const picked: PoolItem[] = [];
  while (picked.length < take) {
    const total = items.reduce((s, it) => s + (weighted ? it.weight : 1), 0);
    let r = rnd() * total;
    let idx = 0;
    for (; idx < items.length - 1; idx++) {
      r -= weighted ? items[idx].weight : 1;
      if (r <= 0) break;
    }
    picked.push(items.splice(idx, 1)[0]);
  }
  // spread same-kanji items apart
  for (let i = 1; i < picked.length; i++) {
    if (picked[i].char === picked[i - 1].char) {
      const j = picked.findIndex((p, k) => k > i && p.char !== picked[i].char);
      if (j > 0) [picked[i], picked[j]] = [picked[j], picked[i]];
    }
  }
  return picked;
}
