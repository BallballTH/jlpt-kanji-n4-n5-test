/** Quiz candidate pool — shared by the setup page (preview count) and the server (building). */
import { KANJI_ALL, VOCAB, WORDS_BY_KANJI, vocabKey } from "./data";
import { levelGroup, type LevelGroup } from "./kanji-data";
import { posClass, type PosClass } from "./pos";
import { accuracy, strength, type StatsMap, type Track } from "./memory";

export type QType = "meaning" | "reading" | "writing" | "vocab" | "both";
/** "both" = a vocabulary word, meaning AND reading must both be right; it counts toward the word's memory */
export const QTYPE_TRACK: Record<QType, Track> = {
  meaning: "meaning",
  reading: "reading",
  writing: "reading",
  vocab: "vocab",
  both: "vocab",
};
export const QTYPE_LABEL: Record<QType, string> = {
  meaning: "ความหมาย",
  reading: "คำอ่าน",
  writing: "表記",
  vocab: "คำศัพท์",
  both: "ความหมาย+อ่าน",
};
export const isWordType = (t: QType) => t === "vocab" || t === "both";

export type AnswerMode = "choice" | "self";
export type Furigana = "none" | "hard" | "all";

export type QuizConfig = {
  count: number; // 0 = all
  /** 5, 4 and 0 = kanji beyond the N4 list (vocab is always N5/N4) */
  levels: LevelGroup[];
  /** vocab only: parts of speech to include (empty / missing = all) */
  pos?: PosClass[];
  tagIds: number[]; // empty = all
  types: QType[];
  metric: "strength" | "accuracy";
  min: number; // 0..100
  max: number; // 0..100
  includeNew: boolean;
  includeSeen: boolean;
  weighted: boolean;
  /** reading above the prompt: none / only words with kanji beyond N4 / always */
  furigana?: Furigana;
  /** choice = pick from 4 options · self = flashcard: reveal the answer, then grade yourself */
  answerMode?: AnswerMode;
  /** restrict to these item keys (a study set): kanji chars and/or "v:<word>" */
  keys?: string[];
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
  furigana: "hard",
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
  const tagged = (c: string) => (kanjiTags[c] ?? []).some((t) => tagSet.has(t));
  const keySet = cfg.keys?.length ? new Set(cfg.keys) : null;

  const consider = (key: string, type: QType) => {
    const st = stats[key]?.[QTYPE_TRACK[type]];
    const str = strength(st, now);
    if (str === null) {
      if (cfg.includeNew) out.push({ char: key, type, weight: 1 });
      return;
    }
    if (!cfg.includeSeen) return;
    const v = (cfg.metric === "strength" ? str : accuracy(st)!) * 100;
    if (v + 1e-9 < cfg.min || v - 1e-9 > cfg.max) return;
    out.push({ char: key, type, weight: 1.05 - str });
  };

  const kanjiTypes = cfg.types.filter((t) => !isWordType(t));
  if (kanjiTypes.length) {
    for (const k of KANJI_ALL) {
      if (keySet && !keySet.has(k.char)) continue;
      if (!cfg.levels.includes(levelGroup(k.level))) continue;
      if (tagSet.size && !tagged(k.char)) continue;
      for (const type of kanjiTypes) {
        if (type !== "meaning" && !WORDS_BY_KANJI.get(k.char)?.length) continue;
        consider(k.char, type);
      }
    }
  }

  const wordTypes = cfg.types.filter(isWordType);
  if (wordTypes.length) {
    for (const w of VOCAB) {
      if (keySet && !keySet.has(vocabKey(w))) continue;
      if (!cfg.levels.includes(w.lv as 4 | 5)) continue;
      if (cfg.pos?.length && !cfg.pos.includes(posClass(w.p))) continue;
      // tag filter: word must contain a kanji from the selected tags
      if (tagSet.size && !w.k.some(tagged)) continue;
      for (const type of wordTypes) {
        // meaning + reading only makes sense for words written with kanji
        if (type === "both" && !w.k.length) continue;
        consider(vocabKey(w), type);
      }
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
