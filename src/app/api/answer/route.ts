import { NextResponse } from "next/server";
import { KANJI_MAP, VOCAB_BY_KEY } from "@/lib/data";
import { recordAnswer } from "@/lib/repo";
import type { Track } from "@/lib/memory";

export async function POST(req: Request) {
  const b = (await req.json()) as {
    sessionId: number | null;
    char: string;
    track: Track;
    qtype: string;
    wordId: number | null;
    correct: boolean;
  };
  const ok =
    (KANJI_MAP.has(b.char) && ["meaning", "reading"].includes(b.track)) ||
    (VOCAB_BY_KEY.has(b.char) && b.track === "vocab");
  if (!ok) {
    return NextResponse.json({ error: "bad input" }, { status: 400 });
  }
  const stat = await recordAnswer({
    sessionId: b.sessionId ?? null,
    char: b.char,
    track: b.track,
    qtype: String(b.qtype),
    wordId: b.wordId ?? null,
    correct: !!b.correct,
  });
  return NextResponse.json({ stat });
}
