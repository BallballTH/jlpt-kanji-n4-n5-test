/** Kanji components, origin (ที่มาจริง) and mnemonic (ช่วยจำ). Data: scripts/build_etymology.py */
import etyJson from "@/data/etymology.json";
import { KANJI_ALL } from "./kanji-data";

export type Part = { c: string; th: string; role: "S" | "P" | "F" };
export type Etymology = {
  parts: Part[];
  type: string; // 象形 / 指事 / 会意 / 形声
  origin: string;
  mnemo: string;
  layout: string;
  trad: string | null;
  radical: { c: string | null; name: string | null; en: string | null; pos: string | null };
  groups: string[]; // top-level KanjiVG groups (colour legend)
  strokes: [string, number][]; // [svg path, group index]
  comps: string[]; // every component inside (for search)
};

export const ETY = etyJson as unknown as Record<string, Etymology>;

/**
 * Kanji alive writes side-forms of radicals (ごんべん, ひへん …) with private-use code points that
 * only render in its own font, and ひとやね with a rare Ext-B char. Show the plain radical instead.
 */
const RADICAL_FIX: Record<string, string> = {
  "\ue700": "穴", "\ue704": "言", "\ue707": "八", "\ue708": "日", "\ue712": "方", "\ue713": "石",
  "\ue715": "糸", "\ue717": "金", "\ue720": "木", "\ue723": "口", "\ue724": "車", "\ue732": "女",
  "\ue733": "王", "\ue734": "士", "\ue735": "里", "\ue736": "走", "\ue738": "田", "\ue744": "土",
  "\ue746": "馬", "\ue748": "牛", "\ue749": "矢", "\ue752": "弓", "\u{201a2}": "人",
};
for (const e of Object.values(ETY)) {
  const c = e.radical?.c;
  if (!c) continue;
  if (RADICAL_FIX[c]) e.radical.c = RADICAL_FIX[c];
  else if (/[\ue000-\uf8ff]/u.test(c)) e.radical.c = null; // unknown private-use glyph: hide it
}

export const TYPE_LABEL: Record<string, { th: string; desc: string }> = {
  象形: { th: "ภาพ", desc: "วาดจากรูปของจริง" },
  指事: { th: "สัญลักษณ์", desc: "ใช้เส้น/จุดชี้แนวคิด" },
  会意: { th: "รวมความหมาย", desc: "เอาความหมายของหลายส่วนมารวมกัน" },
  形声: { th: "ความหมาย + เสียง", desc: "ส่วนหนึ่งบอกความหมาย อีกส่วนบอกเสียงอ่าน" },
};

export const ROLE_LABEL: Record<Part["role"], string> = { S: "ความหมาย", P: "เสียง", F: "รูป" };

/** Kangxi radical code points (⼼) → normal characters (心) */
export const norm = (s: string | null | undefined) => (s ?? "").normalize("NFKC");

/** component -> kanji that contain it */
export const COMP_INDEX = new Map<string, string[]>();
for (const k of KANJI_ALL) {
  for (const c of ETY[k.char]?.comps ?? []) {
    const key = norm(c);
    if (!COMP_INDEX.has(key)) COMP_INDEX.set(key, []);
    const list = COMP_INDEX.get(key)!;
    if (!list.includes(k.char)) list.push(k.char);
  }
}

/** common radicals / components that are not kanji on their own */
const BASIC: Record<string, string> = {
  亻: "คน", 氵: "น้ำ", 扌: "มือ", 辶: "เดิน", 宀: "หลังคา", 艹: "หญ้า/พืช", 糸: "ด้าย", 言: "คำพูด", 冖: "ฝาครอบ",
  亠: "ฝา/หัว", 丷: "สองจุด", 丿: "ขีดเฉียง", 丶: "จุด", 丨: "เส้นตั้ง", 亅: "ขอเกี่ยว", 勹: "ห่อ", 灬: "ไฟ",
  冂: "กรอบ", 儿: "ขาคน", 厶: "ส่วนตัว", 彳: "ก้าวเดิน", 攵: "มือถือไม้", 刂: "มีด", 阝: "เนิน/เมือง",
  礻: "แท่นบูชา", 飠: "อาหาร", 釒: "โลหะ", 疒: "ป่วย", 广: "อาคาร", 尸: "หลังคา/ร่าง", 罒: "ตาข่าย", 𠂉: "ส่วนบน",
  囗: "กรอบล้อม", 夂: "เท้าลาก", 匕: "ช้อน/คน", 乂: "กากบาท", 彐: "มือ", 廾: "สองมือ", 丆: "ส่วนบน", 𠂇: "มือ",
  龶: "ต้นอ่อน", 凵: "ภาชนะ", 卜: "เสี่ยงทาย", 斤: "ขวาน", 戈: "ทวน", 弓: "ธนู", 耂: "คนแก่", 癶: "เท้าสองข้าง",
  隹: "นก", 頁: "หัว", 欠: "อ้าปาก", 穴: "โพรง", 歹: "กระดูก", 廴: "ก้าวยาว", 乙: "ขอ", 匚: "กล่อง", 匸: "กล่อง",
  又: "มือ", 寸: "นิ้ว/มือ", 几: "โต๊ะ", 冫: "น้ำแข็ง", 丁: "ตะปู", 工: "เครื่องมือช่าง", 巾: "ผ้า", 爫: "มือ",
};

/** Thai meaning for a component: basic list, then the kanji's own meaning, then our parts data */
export const COMP_TH = new Map<string, string>(Object.entries(BASIC));
for (const k of KANJI_ALL) if (!COMP_TH.has(k.char)) COMP_TH.set(k.char, k.th.split(",")[0]);
for (const k of KANJI_ALL) {
  for (const p of ETY[k.char]?.parts ?? []) {
    const key = norm(p.c);
    if (!COMP_TH.has(key) && !/^\(/.test(p.th)) COMP_TH.set(key, p.th);
  }
}

/** short summary for quiz explanations */
export function etySummary(char: string) {
  const e = ETY[char];
  if (!e) return undefined;
  return { parts: e.parts, type: e.type, origin: e.origin, mnemo: e.mnemo };
}
