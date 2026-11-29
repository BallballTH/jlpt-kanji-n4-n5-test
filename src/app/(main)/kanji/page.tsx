import { requestNow } from "@/lib/time";
import { getKanjiTags, getNotes, getStats, getTags } from "@/lib/repo";
import { KanjiBrowser } from "@/components/KanjiBrowser";

export default async function KanjiPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [stats, kanjiTags, tags, notes] = await Promise.all([getStats(), getKanjiTags(), getTags(), getNotes()]);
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
