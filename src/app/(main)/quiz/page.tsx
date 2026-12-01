import { requestNow } from "@/lib/time";
import { snapshot } from "@/lib/repo";
import { userId } from "@/lib/session";
import { parseSetRef, SET_KIND_LABEL } from "@/lib/sets";
import { QuizApp } from "@/components/QuizApp";

export default async function QuizPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const uid = await userId();
  const { stats, kanjiTags, tags, sets } = await snapshot(uid);
  const ref = parseSetRef(sp.set);
  const keys = ref ? sets[ref.kind]?.groups[ref.index] : undefined;
  const setInfo =
    ref && keys
      ? { ref: sp.set!, kind: ref.kind, label: `${SET_KIND_LABEL[ref.kind]} ชุดที่ ${ref.index + 1}`, keys }
      : null;
  return (
    <QuizApp
      stats={stats}
      kanjiTags={kanjiTags}
      tags={tags}
      preset={sp.preset ?? null}
      char={sp.char ?? null}
      word={sp.word ?? null}
      types={sp.types ?? null}
      pos={sp.pos ?? null}
      setInfo={setInfo}
      autoGo={sp.go === "1"}
      tag={sp.tag ? Number(sp.tag) : null}
      now={requestNow()}
    />
  );
}
