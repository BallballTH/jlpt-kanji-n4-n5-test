import { requestNow } from "@/lib/time";
import { snapshot } from "@/lib/repo";
import { userId } from "@/lib/session";
import { VocabBrowser } from "@/components/VocabBrowser";
import type { StatsMap } from "@/lib/memory";

export default async function VocabPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const uid = await userId();
  const { stats, notes } = await snapshot(uid);
  const vstats: StatsMap = {};
  for (const [k, v] of Object.entries(stats)) if (k.startsWith("v:")) vstats[k] = v;
  const vnotes = Object.fromEntries(Object.entries(notes).filter(([k]) => k.startsWith("v:")));
  return <VocabBrowser stats={vstats} notes={vnotes} initialQuery={sp.q ?? ""} now={requestNow()} />;
}
