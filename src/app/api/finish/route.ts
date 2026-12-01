import { NextResponse } from "next/server";
import { finishSession } from "@/lib/repo";
import { userIdOrNull } from "@/lib/session";

export async function POST(req: Request) {
  const uid = await userIdOrNull();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { sessionId } = (await req.json()) as { sessionId: number };
  if (sessionId) await finishSession(uid, Number(sessionId));
  return NextResponse.json({ ok: true });
}
