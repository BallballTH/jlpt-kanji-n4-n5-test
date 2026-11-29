import kanjiJson from "@/data/kanji.json";
import wordsJson from "@/data/words.json";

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

export type Word = {
  id: number;
  w: string; // written
  r: string; // reading (hiragana; katakana for katakana words)
  ra?: string[]; // alternative readings
  lv: 0 | 4 | 5; // 0 = common word (not on JLPT list)
  k: string[]; // kanji contained
  g: string; // English gloss
  th: string; // Thai meaning ("" for common words)
  q: boolean; // usable for kanji reading/表記 questions (all kanji in the 247 list)
};

export const KANJI = kanjiJson as Kanji[];
export const WORDS = wordsJson as Word[];

export const KANJI_MAP = new Map(KANJI.map((k) => [k.char, k]));
export const WORD_MAP = new Map(WORDS.map((w) => [w.id, w]));

/** JLPT N5+N4 vocabulary (vocab mode) */
export const VOCAB = WORDS.filter((w) => w.lv > 0);
export const vocabKey = (w: Word) => `v:${w.w}`;
export const VOCAB_BY_KEY = new Map(VOCAB.map((w) => [vocabKey(w), w]));

/** words containing each kanji (any word), for the kanji detail page */
export const ALL_WORDS_BY_KANJI = new Map<string, Word[]>();
for (const w of WORDS) {
  for (const c of w.k) {
    if (!ALL_WORDS_BY_KANJI.has(c)) ALL_WORDS_BY_KANJI.set(c, []);
    ALL_WORDS_BY_KANJI.get(c)!.push(w);
  }
}

/** words usable for kanji reading/表記 questions */
export const WORDS_BY_KANJI = new Map<string, Word[]>();
for (const w of WORDS) {
  if (!w.q) continue;
  for (const c of w.k) {
    if (!WORDS_BY_KANJI.has(c)) WORDS_BY_KANJI.set(c, []);
    WORDS_BY_KANJI.get(c)!.push(w);
  }
}
for (const list of [...WORDS_BY_KANJI.values(), ...ALL_WORDS_BY_KANJI.values()]) {
  list.sort((a, b) => (b.lv ? 1 : 0) - (a.lv ? 1 : 0) || a.w.length - b.w.length);
}

/** written+reading pairs, used to reject 表記 distractors that are real words */
export const WORD_KEYS = new Set(WORDS.flatMap((w) => [w.r, ...(w.ra ?? [])].map((r) => `${w.w}|${r}`)));
