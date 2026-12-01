/** JMdict part-of-speech codes → labels for learners. */

export type PosLabel = { jp: string; th: string; short: string };

function verbGroup(p: string[]): PosLabel | null {
  if (p.includes("vk")) return { jp: "動詞・カ変", th: "กริยากลุ่ม 3 (来る)", short: "動3" };
  if (p.includes("vs-i") || p.includes("vs-s")) return { jp: "動詞・サ変", th: "กริยากลุ่ม 3 (する)", short: "動3" };
  if (p.some((t) => t.startsWith("v5"))) return { jp: "動詞・五段", th: "กริยากลุ่ม 1", short: "動1" };
  if (p.some((t) => t === "v1" || t === "v1-s")) return { jp: "動詞・一段", th: "กริยากลุ่ม 2", short: "動2" };
  return null;
}

const SIMPLE: Record<string, PosLabel> = {
  "adj-i": { jp: "い形容詞", th: "คุณศัพท์ い", short: "い形" },
  "adj-ix": { jp: "い形容詞", th: "คุณศัพท์ い (いい/よい)", short: "い形" },
  "adj-na": { jp: "な形容詞", th: "คุณศัพท์ な", short: "な形" },
  "adj-pn": { jp: "連体詞", th: "คำขยายนาม (ใช้นำหน้านามเท่านั้น)", short: "連体" },
  adv: { jp: "副詞", th: "คำวิเศษณ์", short: "副" },
  "adv-to": { jp: "副詞", th: "คำวิเศษณ์ (〜と)", short: "副" },
  n: { jp: "名詞", th: "คำนาม", short: "名" },
  pn: { jp: "代名詞", th: "สรรพนาม", short: "代" },
  num: { jp: "数詞", th: "ตัวเลข", short: "数" },
  conj: { jp: "接続詞", th: "คำเชื่อม", short: "接" },
  int: { jp: "感動詞", th: "คำอุทาน / คำตอบรับ", short: "感" },
  exp: { jp: "表現", th: "สำนวน / วลี", short: "表現" },
  prt: { jp: "助詞", th: "คำช่วย", short: "助" },
  ctr: { jp: "助数詞", th: "ลักษณนาม", short: "助数" },
  aux: { jp: "助動詞", th: "กริยานุเคราะห์", short: "助動" },
  "n-suf": { jp: "接尾語", th: "คำต่อท้าย", short: "接尾" },
  suf: { jp: "接尾語", th: "คำต่อท้าย", short: "接尾" },
  "n-pref": { jp: "接頭語", th: "คำนำหน้า", short: "接頭" },
  pref: { jp: "接頭語", th: "คำนำหน้า", short: "接頭" },
};

/** Full labels, main class first. */
export function posLabels(p: string[] | undefined): PosLabel[] {
  if (!p?.length) return [];
  const out: PosLabel[] = [];
  const vg = verbGroup(p);
  if (vg) out.push(vg);
  for (const t of p) {
    const l = SIMPLE[t];
    if (l && !out.some((o) => o.jp === l.jp)) out.push(l);
  }
  // noun that becomes a verb with する (勉強する)
  if (p.includes("vs") && !p.includes("vs-i")) out.push({ jp: "する動詞", th: "ใส่ する เป็นกริยาได้ (กลุ่ม 3)", short: "+する" });
  if (p.includes("vt")) out.push({ jp: "他動詞", th: "สกรรมกริยา — มีกรรม (〜を)", short: "他" });
  if (p.includes("vi")) out.push({ jp: "自動詞", th: "อกรรมกริยา — ไม่มีกรรมตรง", short: "自" });
  return out;
}

/** Compact tag for list rows, e.g. "動1 他", "な形", "名 +する". */
export function posShort(p: string[] | undefined): string {
  const ls = posLabels(p);
  return ls
    .slice(0, 3)
    .map((l) => l.short)
    .join(" ");
}

export type PosClass = "noun" | "verb" | "adj-i" | "adj-na" | "adv" | "conj" | "pron" | "num" | "exp" | "other";

/** Coarse class for filtering and for picking look-alike distractors. */
export function posClass(p: string[] | undefined): PosClass {
  if (!p?.length) return "other";
  if (verbGroup(p)) return "verb";
  if (p.includes("adj-i") || p.includes("adj-ix")) return "adj-i";
  if (p.includes("adj-na")) return "adj-na";
  if (p[0] === "conj") return "conj";
  if (p[0] === "adv" || p[0] === "adv-to") return "adv";
  if (p.includes("pn") || p[0] === "adj-pn") return "pron";
  if (p.includes("num") || p.includes("ctr")) return "num";
  if (p[0] === "int" || p[0] === "exp") return "exp";
  if (p.includes("n")) return "noun";
  return "other";
}

export const POS_CLASS_LABEL: Record<PosClass, string> = {
  noun: "คำนาม",
  verb: "กริยา",
  "adj-i": "คุณศัพท์ い",
  "adj-na": "คุณศัพท์ な",
  adv: "วิเศษณ์",
  conj: "คำเชื่อม",
  pron: "สรรพนาม・こそあど",
  num: "ตัวเลข・ลักษณนาม",
  exp: "สำนวน・คำตอบรับ",
  other: "อื่นๆ",
};

/** tab order on the vocabulary page */
export const POS_ORDER: PosClass[] = ["noun", "verb", "adj-i", "adj-na", "adv", "conj", "pron", "num", "exp", "other"];

/** verb sub-filters (all selected must match) */
export type VerbSub = "g1" | "g2" | "g3" | "vi" | "vt";
export const VERB_SUB: Record<VerbSub, { label: string; test: (p: string[]) => boolean }> = {
  g1: { label: "กลุ่ม 1 (五段)", test: (p) => p.some((t) => t.startsWith("v5")) },
  g2: { label: "กลุ่ม 2 (一段)", test: (p) => p.some((t) => t === "v1" || t === "v1-s") },
  g3: { label: "กลุ่ม 3 (する・来る)", test: (p) => p.some((t) => t === "vk" || t === "vs-i" || t === "vs-s") },
  vi: { label: "自動詞 อกรรม", test: (p) => p.includes("vi") },
  vt: { label: "他動詞 สกรรม", test: (p) => p.includes("vt") },
};
