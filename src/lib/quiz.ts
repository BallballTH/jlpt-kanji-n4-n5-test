/** Build concrete questions from pool items (server side). */
import {
  ALL_WORDS_BY_KANJI,
  KANJI,
  KANJI_ALL,
  KANJI_MAP,
  VOCAB,
  VOCAB_BY_KEY,
  WORDS,
  WORDS_BY_KANJI,
  WORD_KEYS,
  glossTh,
  type Kanji,
  type Word,
} from "./data";
import { readingDistractors, normReading, shuffle } from "./kana";
import { QTYPE_TRACK, type PoolItem, type QType } from "./pool";
import { posClass } from "./pos";
import { etySummary, type Part } from "./etymology";
import type { Track } from "./memory";
import { isCore, levelGroup, levelLabel } from "./kanji-data";

/** look-alike pool: exam kanji stay among exam kanji; kanji beyond N4 may mix with everything */
const poolFor = (k: Kanji) => (isCore(k) ? KANJI : KANJI_ALL);

export type Option = { label: string; sub?: string };

export type Question = {
  /** second set of choices ("both" questions: the reading); right only if both parts are right */
  part2?: { options: { label: string }[]; answer: number };
  char: string;
  type: QType;
  track: Track;
  wordId: number | null;
  /** what to show big */
  prompt: string;
  /** index of target kanji in prompt (for highlighting), -1 = none */
  highlight: number[];
  /** reading shown above the prompt when furigana is on (vocab / kanji meaning) */
  promptReading?: string;
  /** prompt contains kanji beyond N4 (shown with furigana in "hard" mode) */
  hard?: boolean;
  options: Option[];
  answer: number;
  /** shown after answering */
  explain: {
    word?: string;
    reading?: string;
    gloss?: string;
    th: string;
    en: string;
    note?: string;
    level?: number;
    pos?: string[];
    wordTh?: string;
    /** components / origin / mnemonic (kanji questions) */
    ety?: { parts: Part[]; type: string; origin: string; mnemo: string };
    /** the word's kanji: all of them (vocab) or the ones besides the asked kanji (reading / 表記) */
    others?: { c: string; th?: string; en?: string; lv?: string; ety?: ReturnType<typeof etySummary> }[];
    /** every sense of the word in Thai (only when there is more than one) */
    glossTh?: string[];
    /** level label for kanji beyond the N4 list ("N3", …) */
    lvLabel?: string;
    /** example words containing the kanji (meaning questions) */
    examples?: { w: string; r: string; th: string }[];
  };
};

type Meaning = { th: string; en: string; note?: string };

function pickWord(char: string): Word {
  const list = WORDS_BY_KANJI.get(char)!;
  // JLPT words weigh 3x common words
  const weights = list.map((w) => (w.lv ? 3 : 1));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) {
    r -= weights[i];
    if (r <= 0) return list[i];
  }
  return list[list.length - 1];
}

function highlightIdx(word: string, char: string): number[] {
  const chars = [...word];
  return chars.flatMap((c, i) => (c === char || (c === "々" && chars[i - 1] === char) ? [i] : []));
}

/** a few example words for a kanji: JLPT words first, ones made only of N5/N4 kanji first, short first */
function examplesFor(char: string, thOf: (w: Word) => string, n = 3) {
  const list = (ALL_WORDS_BY_KANJI.get(char) ?? []).filter((w) => w.w !== char);
  const ranked = [...list].sort(
    (a, b) =>
      (b.lv ? 1 : 0) - (a.lv ? 1 : 0) || (b.q ? 1 : 0) - (a.q ? 1 : 0) || [...a.w].length - [...b.w].length,
  );
  return ranked.slice(0, n).map((w) => ({ w: w.w, r: [w.r, ...(w.ra ?? [])].join("・"), th: thOf(w) || w.g.split(/[,/]/)[0] }));
}

function meaningQuestion(k: Kanji, m: (c: string) => Meaning, thOf: (w: Word) => string): Question {
  const mine = m(k.char);
  const pool = poolFor(k);
  const g = levelGroup(k.level);
  const sameLevel = shuffle(pool.filter((x) => x.char !== k.char && levelGroup(x.level) === g));
  const others = shuffle(pool.filter((x) => x.char !== k.char && levelGroup(x.level) !== g));
  const distract: Kanji[] = [];
  const seenTh = new Set([mine.th]);
  for (const x of [...sameLevel, ...others]) {
    if (distract.length >= 3) break;
    const t = m(x.char).th;
    if (seenTh.has(t)) continue;
    seenTh.add(t);
    distract.push(x);
  }
  const opts = shuffle([k, ...distract]);
  return {
    char: k.char,
    type: "meaning",
    track: "meaning",
    wordId: null,
    prompt: k.char,
    highlight: [],
    options: opts.map((x) => ({ label: m(x.char).th, sub: m(x.char).en })),
    answer: opts.indexOf(k),
    promptReading: [...k.on, ...k.kun.map((x) => x.replace(/\./g, ""))].slice(0, 4).join("・"),
    explain: { ...mine, examples: examplesFor(k.char, thOf), ety: etySummary(k.char) },
  };
}

/** all Thai senses, only worth showing when there are several */
const senses = (w: Word) => {
  const g = glossTh(w);
  return g.length > 1 ? g : undefined;
};

/** the word's other kanji, with meaning and mnemonic when they are in our N5–N4 list */
function otherKanji(word: string, self: string, m: (c: string) => Meaning) {
  const seen = new Set<string>(self ? [self] : []);
  const out: NonNullable<Question["explain"]["others"]> = [];
  for (const c of word) {
    if (seen.has(c) || !/\p{Script=Han}/u.test(c)) continue;
    seen.add(c);
    if (!KANJI_MAP.has(c)) {
      out.push({ c });
      continue;
    }
    const { th, en } = m(c);
    const k = KANJI_MAP.get(c)!;
    out.push({ c, th, en, ety: etySummary(c), lv: isCore(k) ? undefined : levelLabel(k.level) });
  }
  return out.length ? out : undefined;
}

function readingQuestion(k: Kanji, m: (c: string) => Meaning): Question {
  const w = pickWord(k.char);
  // readings that are also valid for this written form -> never a distractor
  const avoid = [...(w.ra ?? []), ...WORDS.filter((x) => x.w === w.w && x.r !== w.r).map((x) => x.r)];
  const others = WORDS.filter((x) => x.id !== w.id).map((x) => x.r);
  const wrong = readingDistractors(w.r, others, avoid);
  const opts = shuffle([w.r, ...wrong]);
  return {
    char: k.char,
    type: "reading",
    track: "reading",
    wordId: w.id,
    prompt: w.w,
    highlight: highlightIdx(w.w, k.char),
    options: opts.map((label) => ({ label })),
    answer: opts.indexOf(w.r),
    explain: {
      word: w.w,
      reading: w.r,
      gloss: w.g,
      ...m(k.char),
      pos: w.p,
      wordTh: w.th || undefined,
      ety: etySummary(k.char),
      others: otherKanji(w.w, k.char, m),
      glossTh: senses(w),
    },
  };
}

/** kanji that share an on/kun reading stem with `k` — confusable for 表記 */
function soundAlikes(k: Kanji): Kanji[] {
  const mine = new Set([...k.on, ...k.kun].map(normReading));
  return poolFor(k).filter((x) => x.char !== k.char && [...x.on, ...x.kun].some((r) => mine.has(normReading(r))));
}

function writingQuestion(k: Kanji, m: (c: string) => Meaning): Question {
  const w = pickWord(k.char);
  const g = levelGroup(k.level);
  const candidates = [...shuffle(soundAlikes(k)), ...shuffle(poolFor(k).filter((x) => levelGroup(x.level) === g))];
  const wrong: string[] = [];
  for (const x of candidates) {
    if (wrong.length >= 3) break;
    if (x.char === k.char) continue;
    const alt = w.w.split(k.char).join(x.char);
    if (alt === w.w || wrong.includes(alt) || WORD_KEYS.has(`${alt}|${w.r}`)) continue;
    wrong.push(alt);
  }
  const opts = shuffle([w.w, ...wrong]);
  return {
    char: k.char,
    type: "writing",
    track: "reading",
    wordId: w.id,
    prompt: w.r,
    highlight: [],
    options: opts.map((label) => ({ label })),
    answer: opts.indexOf(w.w),
    explain: {
      word: w.w,
      reading: w.r,
      gloss: w.g,
      ...m(k.char),
      pos: w.p,
      wordTh: w.th || undefined,
      ety: etySummary(k.char),
      others: otherKanji(w.w, k.char, m),
      glossTh: senses(w),
    },
  };
}

/** rough word class from its shape, so distractors look alike */
function wordClass(w: Word): string {
  const c = posClass(w.p);
  // katakana loanwords look alike among themselves
  if (c === "noun" && /^[\u30a0-\u30ffー]+$/.test(w.w)) return "katakana";
  return c;
}

function vocabQuestion(w: Word, key: string, thOf: (w: Word) => string, m: (c: string) => Meaning): Question {
  const cls = wordClass(w);
  const mine = thOf(w);
  const same = shuffle(VOCAB.filter((x) => x !== w && wordClass(x) === cls));
  const rest = shuffle(VOCAB.filter((x) => x !== w && wordClass(x) !== cls));
  const picked: Word[] = [];
  const seenTh = new Set([mine]);
  for (const x of [...same, ...rest]) {
    if (picked.length >= 3) break;
    const t = thOf(x);
    if (seenTh.has(t)) continue;
    seenTh.add(t);
    picked.push(x);
  }
  const opts = shuffle([w, ...picked]);
  // words whose kanji are beyond N4 are usually written in kana on the test
  const hasKanji = w.k.length > 0;
  // always show the written form; the client adds furigana according to the user's setting
  const prompt = w.w;
  const readings = [w.r, ...(w.ra ?? [])].join("・");
  return {
    char: key,
    type: "vocab",
    track: "vocab",
    wordId: w.id,
    prompt,
    promptReading: hasKanji ? w.r : undefined,
    hard: hasKanji && !w.q,
    highlight: [],
    options: opts.map((x) => ({ label: thOf(x) })),
    answer: opts.indexOf(w),
    explain: {
      word: w.w,
      reading: readings === w.w ? undefined : readings,
      gloss: w.g,
      th: mine,
      en: "",
      level: w.lv,
      pos: w.p,
      others: otherKanji(w.w, "", m),
      glossTh: senses(w),
    },
  };
}

/** meaning AND reading of a vocabulary word, no furigana */
function bothQuestion(w: Word, key: string, thOf: (w: Word) => string, m: (c: string) => Meaning): Question {
  const q = vocabQuestion(w, key, thOf, m);
  const avoid = [...(w.ra ?? []), ...WORDS.filter((x) => x.w === w.w && x.r !== w.r).map((x) => x.r)];
  const others = WORDS.filter((x) => x.id !== w.id).map((x) => x.r);
  const opts = shuffle([w.r, ...readingDistractors(w.r, others, avoid)]);
  return {
    ...q,
    type: "both",
    promptReading: undefined,
    part2: { options: opts.map((label) => ({ label })), answer: opts.indexOf(w.r) },
  };
}

export function buildQuestions(
  items: PoolItem[],
  thOverrides: Record<string, string | null>,
  notes: Record<string, string | null> = {},
): Question[] {
  const m = (c: string): Meaning => {
    const k = KANJI_MAP.get(c)!;
    return { th: thOverrides[c] || k.th, en: k.en, note: notes[c] || undefined };
  };
  const thOf = (w: Word) => thOverrides[`v:${w.w}`] || w.th;
  const out: Question[] = [];
  for (const it of items) {
    if (it.type === "vocab" || it.type === "both") {
      const w = VOCAB_BY_KEY.get(it.char);
      if (!w) continue;
      const q = it.type === "both" && w.k.length ? bothQuestion(w, it.char, thOf, m) : vocabQuestion(w, it.char, thOf, m);
      const note = notes[it.char];
      if (note) q.explain.note = note;
      out.push(q);
      continue;
    }
    const k = KANJI_MAP.get(it.char);
    if (!k) continue;
    if (it.type !== "meaning" && !WORDS_BY_KANJI.get(k.char)?.length) continue;
    const q =
      it.type === "meaning" ? meaningQuestion(k, m, thOf) : it.type === "reading" ? readingQuestion(k, m) : writingQuestion(k, m);
    q.track = QTYPE_TRACK[it.type];
    if (!isCore(k)) q.explain.lvLabel = levelLabel(k.level);
    out.push(q);
  }
  return out;
}
