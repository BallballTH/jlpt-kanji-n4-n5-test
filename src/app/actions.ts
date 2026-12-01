"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { COOKIE, MAX_AGE, isAppPassword, isSignupCode, makeToken } from "@/lib/auth";
import { userId } from "@/lib/session";
import * as users from "@/lib/users";
import { KANJI_MAP, VOCAB, VOCAB_BY_KEY, vocabKey } from "@/lib/data";
import { kanjiItems, makeGroups } from "@/lib/sets";
import * as repo from "@/lib/repo";

async function startSession(uid: number) {
  (await cookies()).set(COOKIE, await makeToken(uid), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE,
    path: "/",
  });
}

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  const username = String(form.get("username") ?? "").trim();
  const pw = String(form.get("password") ?? "");
  if (!username || !pw) return "กรอกชื่อผู้ใช้และรหัสผ่าน";
  let uid = await users.checkLogin(username, pw);
  // first login after the upgrade: APP_PASSWORD claims the original progress (user 1)
  if (!uid && isAppPassword(pw) && !(await users.ownerExists())) {
    if (!users.USERNAME_RE.test(username)) return "ชื่อผู้ใช้ 2–24 ตัว (ตัวอักษร ตัวเลข _ . -)";
    if (await users.findUser(username)) return "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";
    uid = await users.createUser(username, pw, true);
  }
  if (!uid) return "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";
  await startSession(uid);
  redirect("/");
}

export async function signup(_prev: string | null, form: FormData): Promise<string | null> {
  const username = String(form.get("username") ?? "").trim();
  const pw = String(form.get("password") ?? "");
  const pw2 = String(form.get("password2") ?? "");
  const code = String(form.get("code") ?? "");
  if (!users.USERNAME_RE.test(username)) return "ชื่อผู้ใช้ 2–24 ตัว (ตัวอักษร ตัวเลข _ . -)";
  if (pw.length < 6) return "รหัสผ่านอย่างน้อย 6 ตัว";
  if (pw !== pw2) return "รหัสผ่านสองช่องไม่ตรงกัน";
  if (!isSignupCode(code)) return "รหัสเชิญไม่ถูกต้อง";
  if (await users.findUser(username)) return "มีชื่อผู้ใช้นี้แล้ว";
  let uid: number;
  try {
    uid = await users.createUser(username, pw);
  } catch {
    return "มีชื่อผู้ใช้นี้แล้ว";
  }
  await startSession(uid);
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

export async function changePassword(_prev: string | null, form: FormData): Promise<string | null> {
  const uid = await userId();
  const old = String(form.get("old") ?? "");
  const pw = String(form.get("password") ?? "");
  if (pw.length < 6) return "รหัสผ่านใหม่อย่างน้อย 6 ตัว";
  if (pw !== String(form.get("password2") ?? "")) return "รหัสผ่านใหม่สองช่องไม่ตรงกัน";
  if (!(await users.changePassword(uid, old, pw))) return "รหัสผ่านเดิมไม่ถูกต้อง";
  return "ok:เปลี่ยนรหัสผ่านแล้ว";
}

export async function renameAccount(_prev: string | null, form: FormData): Promise<string | null> {
  const uid = await userId();
  const name = String(form.get("username") ?? "").trim();
  if (!users.USERNAME_RE.test(name)) return "ชื่อผู้ใช้ 2–24 ตัว (ตัวอักษร ตัวเลข _ . -)";
  const other = await users.findUser(name);
  if (other && Number(other.id) !== uid) return "มีชื่อผู้ใช้นี้แล้ว";
  await users.renameUser(uid, name);
  revalidatePath("/", "layout");
  return "ok:เปลี่ยนชื่อแล้ว";
}

const kanjiOnly = (s: string) => [...new Set([...s].filter((c) => KANJI_MAP.has(c)))];

export async function saveNote(char: string, meaningTh: string, note: string) {
  if (!KANJI_MAP.has(char)) return;
  const def = KANJI_MAP.get(char)!.th;
  const th = meaningTh.trim() && meaningTh.trim() !== def ? meaningTh.trim() : null;
  await repo.saveNote(await userId(), char, th, note.trim() || null);
  revalidatePath(`/kanji/${char}`);
}

/** Thai meaning override for a vocab word (key "v:<word>") */
export async function saveVocabNote(key: string, meaningTh: string, note: string) {
  const w = VOCAB_BY_KEY.get(key);
  if (!w) return;
  const th = meaningTh.trim() && meaningTh.trim() !== w.th ? meaningTh.trim() : null;
  await repo.saveNote(await userId(), key, th, note.trim() || null);
  revalidatePath("/vocab");
}

export async function createTag(name: string, color: string) {
  if (!name.trim()) return;
  const uid = await userId();
  try {
    await repo.createTag(uid, name.trim(), color);
  } catch {
    return "มี tag ชื่อนี้แล้ว";
  }
  revalidatePath("/tags");
}

export async function updateTag(id: number, name: string, color: string) {
  if (!name.trim()) return;
  await repo.updateTag(await userId(), id, name.trim(), color);
  revalidatePath("/tags");
}

export async function deleteTag(id: number) {
  await repo.deleteTag(await userId(), id);
  revalidatePath("/tags");
}

export async function addToTag(tagId: number, text: string) {
  await repo.addKanjiToTag(await userId(), tagId, kanjiOnly(text));
  revalidatePath("/tags");
  revalidatePath("/kanji");
}

export async function removeFromTag(tagId: number, text: string) {
  await repo.removeKanjiFromTag(await userId(), tagId, kanjiOnly(text));
  revalidatePath("/tags");
  revalidatePath("/kanji");
}

export async function toggleTag(char: string, tagId: number, on: boolean) {
  if (on) await repo.addKanjiToTag(await userId(), tagId, [char]);
  else await repo.removeKanjiFromTag(await userId(), tagId, [char]);
  revalidatePath(`/kanji/${char}`);
}

/** (Re)generate the fixed random sets for kanji or vocab. Scores are per item, so nothing is lost. */
export async function generateSets(kind: "kanji" | "vocab", size: number, n5First: boolean) {
  const n = Math.max(3, Math.min(100, Math.round(size)));
  const items: [string, number][] = kind === "kanji" ? kanjiItems() : VOCAB.map((w) => [vocabKey(w), w.lv]);
  const seed = Math.floor(Math.random() * 2 ** 31);
  await repo.saveSets(await userId(), kind, n, n5First, seed, makeGroups(items, n, n5First, seed));
  revalidatePath("/sets");
  revalidatePath("/");
}
