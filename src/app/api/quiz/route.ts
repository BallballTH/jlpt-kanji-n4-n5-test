import { NextResponse } from "next/server";
import { buildPool, sample, DEFAULT_CONFIG, type QuizConfig } from "@/lib/pool";
import { buildQuestions } from "@/lib/quiz";
import { createSession, getKanjiTags, getNotes, getStats } from "@/lib/repo";

export async function POST(req: Request) {
  const body = (await req.json()) as Partial<QuizConfig>;
  const cfg: QuizConfig = { ...DEFAULT_CONFIG, ...body };
  const [stats, kanjiTags, notes] = await Promise.all([getStats(), getKanjiTags(), getNotes()]);
  const pool = buildPool(cfg, stats, kanjiTags, Date.now());
  const picked = cfg.items?.length ? pool : sample(pool, cfg.count, cfg.weighted);
  const th = Object.fromEntries(Object.entries(notes).map(([c, n]) => [c, n.meaning_th]));
  const nt = Object.fromEntries(Object.entries(notes).map(([c, n]) => [c, n.note]));
  const questions = buildQuestions(picked, th, nt);
  if (!questions.length) return NextResponse.json({ error: "ไม่มีคันจิที่ตรงเงื่อนไข" }, { status: 400 });
  const sessionId = await createSession(cfg, questions.length);
  return NextResponse.json({ sessionId, questions });
}
