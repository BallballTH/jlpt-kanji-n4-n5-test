/** Kanji-only data (no vocabulary) — import this from client components that don't need words. */
import kanjiJson from "@/data/kanji.json";

export type Kanji = {
  char: string;
  level: 4 | 5;
  order: number;
  strokes: number;
  grade: number | null;
  on: string[];
  kun: string[];
  meaningsEn: string[];
  en: string;
  th: string;
};

export const KANJI = kanjiJson as Kanji[];
export const KANJI_MAP = new Map(KANJI.map((k) => [k.char, k]));
