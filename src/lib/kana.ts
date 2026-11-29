/**
 * Generate JLPT-style wrong readings from a correct hiragana reading:
 * long vowels, dakuten/handakuten, small っ, small ゃゅょ, ゃ↔ょ swaps.
 */

const DAKUTEN: Record<string, string[]> = {};
const pairs = [
  "かが", "きぎ", "くぐ", "けげ", "こご",
  "さざ", "しじ", "すず", "せぜ", "そぞ",
  "ただ", "ちぢ", "つづ", "てで", "とど",
];
for (const [a, b] of pairs) {
  DAKUTEN[a] = [b];
  DAKUTEN[b] = [a];
}
for (const [h, b, p] of ["はばぱ", "ひびぴ", "ふぶぷ", "へべぺ", "ほぼぽ"]) {
  DAKUTEN[h] = [b, p];
  DAKUTEN[b] = [h, p];
  DAKUTEN[p] = [h, b];
}

const O_ROW = new Set("おこごそぞとどのほぼぽもよろょ");
const U_ROW = new Set("うくぐすずつづぬふぶぷむゆるゅ");
const E_ROW = new Set("えけげせぜてでねへべぺめれ");
const SMALL: Record<string, string> = { ゃ: "や", ゅ: "ゆ", ょ: "よ" };
const SMALL_SWAP: Record<string, string[]> = { ゃ: ["ょ", "ゅ"], ゅ: ["ょ"], ょ: ["ゅ", "ゃ"] };
const TSU_BEFORE = new Set("かきくけこさしすせそたちてとぱぴぷぺぽ");
const NO_TSU_AFTER = new Set("つっうんいゃゅょ");
const ROWS = [
  "あいうえお", "かきくけこ", "がぎぐげご", "さしすせそ", "ざじずぜぞ", "たちつてと", "だぢづでど",
  "なにぬねの", "はひふへほ", "ばびぶべぼ", "ぱぴぷぺぽ", "まみむめも", "らりるれろ",
];
/** last-resort: swap one mora's vowel within its row (いぬ → いね) */
function vowelSwaps(r: string): string[] {
  const chars = [...r];
  const out: string[] = [];
  chars.forEach((ch, i) => {
    if (chars[i + 1] && SMALL[chars[i + 1]]) return;
    const row = ROWS.find((x) => x.includes(ch));
    if (!row) return;
    for (const alt of row) if (alt !== ch) out.push([...chars.slice(0, i), alt, ...chars.slice(i + 1)].join(""));
  });
  return out;
}

function mutations(r: string): string[] {
  const out = new Set<string>();
  const chars = [...r];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    const set = (repl: string, len = 1) => out.add([...chars.slice(0, i), repl, ...chars.slice(i + len)].join(""));

    // dakuten toggle
    for (const alt of DAKUTEN[ch] ?? []) set(alt);

    // small ゃゅょ -> large / swap
    if (SMALL[ch]) {
      set(SMALL[ch]);
      for (const alt of SMALL_SWAP[ch]) if (!(alt === "ゃ" && next === "う")) set(alt);
    }

    // long vowel: remove う after o/u-row, remove い after e-row
    if (ch === "う" && i > 0 && (O_ROW.has(chars[i - 1]) || U_ROW.has(chars[i - 1]))) set("");
    if (ch === "い" && i > 0 && E_ROW.has(chars[i - 1])) set("");
    // long vowel: add う after o/u-row (not already long, not followed by small kana)
    if (
      (O_ROW.has(ch) || U_ROW.has(ch)) &&
      ch !== "う" &&
      next !== undefined && // not at the very end (avoids まつう)
      next !== "う" &&
      next !== "ん" &&
      !SMALL[next]
    )
      set(ch + "う");

    // small っ: remove, or insert before k/s/t/p-row
    if (ch === "っ") set("");
    if (i > 0 && TSU_BEFORE.has(ch) && !NO_TSU_AFTER.has(chars[i - 1])) set("っ" + ch);
  }
  out.delete(r);
  return [...out].filter((x) => x.length > 0 && !x.startsWith("っ"));
}

function shuffle<T>(a: T[], rnd = Math.random): T[] {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 3 distractor readings. `others` = readings of other words for fallback.
 * `avoid` = readings that would also be correct (never use as distractor).
 */
export function readingDistractors(correct: string, others: string[], avoid: string[] = []): string[] {
  const bad = new Set([correct, ...avoid]);
  const singles = mutations(correct).filter((x) => !bad.has(x));
  const picked: string[] = [];
  for (const x of shuffle(singles)) {
    if (picked.length >= 3) break;
    picked.push(x);
  }
  // double mutations if needed
  if (picked.length < 3) {
    const doubles = shuffle(singles.flatMap((s) => mutations(s))).filter((x) => !bad.has(x) && !picked.includes(x));
    for (const x of doubles) {
      if (picked.length >= 3) break;
      picked.push(x);
    }
  }
  // vowel swaps within a row
  if (picked.length < 3) {
    for (const x of shuffle(vowelSwaps(correct))) {
      if (picked.length >= 3) break;
      if (!bad.has(x) && !picked.includes(x)) picked.push(x);
    }
  }
  // fallback: other words' readings of similar length
  if (picked.length < 3) {
    const len = [...correct].length;
    const pool = shuffle(others.filter((o) => !bad.has(o) && !picked.includes(o) && Math.abs([...o].length - len) <= 1));
    for (const x of pool) {
      if (picked.length >= 3) break;
      picked.push(x);
    }
  }
  return picked;
}

/** normalise a kanjiapi reading ("あ.う", "-かた", "カイ") to bare hiragana stem */
export function normReading(r: string): string {
  const stem = r.replace(/[-]/g, "").split(".")[0];
  return [...stem].map((ch) => (ch >= "ァ" && ch <= "ヶ" ? String.fromCharCode(ch.charCodeAt(0) - 0x60) : ch)).join("");
}

export { shuffle };
