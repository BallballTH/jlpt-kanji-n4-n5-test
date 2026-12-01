import { requestNow } from "@/lib/time";
import { snapshot } from "@/lib/repo";
import { userId } from "@/lib/session";
import { KanjiBrowser } from "@/components/KanjiBrowser";

export default async function KanjiPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const uid = await userId();
  const { stats, kanjiTags, tags, notes } = await snapshot(uid);
  const th = Object.fromEntries(Object.entries(notes).flatMap(([c, n]) => (n.meaning_th ? [[c, n.meaning_th]] : [])));
  return (
    <KanjiBrowser
      stats={stats}
      kanjiTags={kanjiTags}
      tags={tags}
      thOverrides={th}
      initialTag={sp.tag ? Number(sp.tag) : null}
      now={requestNow()}
    />
  );
}
