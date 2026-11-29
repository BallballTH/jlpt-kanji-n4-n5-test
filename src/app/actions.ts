"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { COOKIE, MAX_AGE, checkPassword, makeToken } from "@/lib/auth";
import { KANJI_MAP, VOCAB, VOCAB_BY_KEY, vocabKey } from "@/lib/data";
import { kanjiItems, makeGroups } from "@/lib/sets";
import * as repo from "@/lib/repo";

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  const pw = String(form.get("password") ?? "");
  if (!checkPassword(pw)) return "รหัสผ่านไม่ถูกต้อง";
  (await cookies()).set(COOKIE, await makeToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE,
    path: "/",
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

const kanjiOnly = (s: string) => [...new Set([...s].filter((c) => KANJI_MAP.has(c)))];

export async function saveNote(char: string, meaningTh: string, note: string) {
  if (!KANJI_MAP.has(char)) return;
  const def = KANJI_MAP.get(char)!.th;
  const th = meaningTh.trim() && meaningTh.trim() !== def ? meaningTh.trim() : null;
  await repo.saveNote(char, th, note.trim() || null);
  revalidatePath(`/kanji/${char}`);
}

/** Thai meaning override for a vocab word (key "v:<word>") */
export async function saveVocabNote(key: string, meaningTh: string, note: string) {
  const w = VOCAB_BY_KEY.get(key);
  if (!w) return;
  const th = meaningTh.trim() && meaningTh.trim() !== w.th ? meaningTh.trim() : null;
  await repo.saveNote(key, th, note.trim() || null);
  revalidatePath("/vocab");
}

export async function createTag(name: string, color: string) {
  if (!name.trim()) return;
  try {
    await repo.createTag(name.trim(), color);
  } catch {
    return "มี tag ชื่อนี้แล้ว";
  }
  revalidatePath("/tags");
}

export async function updateTag(id: number, name: string, color: string) {
  if (!name.trim()) return;
  await repo.updateTag(id, name.trim(), color);
  revalidatePath("/tags");
}

export async function deleteTag(id: number) {
  await repo.deleteTag(id);
  revalidatePath("/tags");
}

export async function addToTag(tagId: number, text: string) {
  await repo.addKanjiToTag(tagId, kanjiOnly(text));
  revalidatePath("/tags");
  revalidatePath("/kanji");
}

export async function removeFromTag(tagId: number, text: string) {
  await repo.removeKanjiFromTag(tagId, kanjiOnly(text));
  revalidatePath("/tags");
  revalidatePath("/kanji");
}

export async function toggleTag(char: string, tagId: number, on: boolean) {
  if (on) await repo.addKanjiToTag(tagId, [char]);
  else await repo.removeKanjiFromTag(tagId, [char]);
  revalidatePath(`/kanji/${char}`);
}

/** (Re)generate the fixed random sets for kanji or vocab. Scores are per item, so nothing is lost. */
export async function generateSets(kind: "kanji" | "vocab", size: number, n5First: boolean) {
  const n = Math.max(3, Math.min(100, Math.round(size)));
  const items: [string, number][] = kind === "kanji" ? kanjiItems() : VOCAB.map((w) => [vocabKey(w), w.lv]);
  const seed = Math.floor(Math.random() * 2 ** 31);
  await repo.saveSets(kind, n, n5First, seed, makeGroups(items, n, n5First, seed));
  revalidatePath("/sets");
  revalidatePath("/");
}
