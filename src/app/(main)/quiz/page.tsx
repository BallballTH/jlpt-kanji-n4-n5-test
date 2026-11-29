import { requestNow } from "@/lib/time";
import { getKanjiTags, getStats, getTags } from "@/lib/repo";
import { QuizApp } from "@/components/QuizApp";

export default async function QuizPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [stats, kanjiTags, tags] = await Promise.all([getStats(), getKanjiTags(), getTags()]);
  return (
    <QuizApp
      stats={stats}
      kanjiTags={kanjiTags}
      tags={tags}
      preset={sp.preset ?? null}
      char={sp.char ?? null}
      word={sp.word ?? null}
      types={sp.types ?? null}
      tag={sp.tag ? Number(sp.tag) : null}
      now={requestNow()}
    />
  );
}
