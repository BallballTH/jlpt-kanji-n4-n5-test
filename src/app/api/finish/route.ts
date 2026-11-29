import { NextResponse } from "next/server";
import { finishSession } from "@/lib/repo";

export async function POST(req: Request) {
  const { sessionId } = (await req.json()) as { sessionId: number };
  if (sessionId) await finishSession(Number(sessionId));
  return NextResponse.json({ ok: true });
}
