/** Kanji-only data (no vocabulary) — import this from client components that don't need words. */
import kanjiJson from "@/data/kanji.json";
import extraJson from "@/data/kanji_extra.json";

export type Kanji = {
  char: string;
  /** 5/4 = the N5/N4 list · 3/2/1 = higher JLPT level · 0 = on no JLPT list */
  level: 0 | 1 | 2 | 3 | 4 | 5;
  order: number;
  strokes: number;
  grade: number | null;
  on: string[];
  kun: string[];
  meaningsEn: string[];
  en: string;
  th: string;
};

/** The 247 N5 + N4 kanji (exam scope) */
export const KANJI = kanjiJson as Kanji[];
/** kanji that appear in N5/N4 vocabulary but are beyond the N4 kanji list */
export const KANJI_EXTRA = extraJson as Kanji[];
export const KANJI_ALL = [...KANJI, ...KANJI_EXTRA];
export const KANJI_MAP = new Map(KANJI_ALL.map((k) => [k.char, k]));

/** filter group: 5, 4, or 0 for everything beyond the N4 list */
export type LevelGroup = 0 | 4 | 5;
export const levelGroup = (lv: number): LevelGroup => (lv >= 5 ? 5 : lv === 4 ? 4 : 0);
export const isCore = (k: Kanji) => k.level >= 4;
export const LEVEL_GROUP_LABEL: Record<LevelGroup, string> = { 5: "N5", 4: "N4", 0: "นอก N5–N4" };
export const levelLabel = (lv: number) => (lv > 0 ? `N${lv}` : "นอก JLPT");
