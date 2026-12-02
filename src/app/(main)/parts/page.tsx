import { COMP_INDEX, COMP_TH, ETY } from "@/lib/etymology";
import { KANJI_ALL } from "@/lib/kanji-data";
import { PartsSearch } from "@/components/PartsSearch";

export default async function PartsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  // components that appear in at least 2 kanji (plus anything explicitly requested)
  const comps = [...COMP_INDEX.entries()]
    .filter(([c, list]) => list.length >= 2 || c === sp.c)
    .map(([c, list]) => ({ c, th: COMP_TH.get(c) ?? "", kanji: list }))
    .sort((a, b) => b.kanji.length - a.kanji.length);
  const kanji = KANJI_ALL.map((k) => ({
    char: k.char,
    th: k.th,
    level: k.level,
    on: k.on.slice(0, 2),
    mnemo: ETY[k.char]?.mnemo ?? "",
    parts: (ETY[k.char]?.parts ?? []).map((p) => p.c),
  }));
  return <PartsSearch comps={comps} kanji={kanji} initial={sp.c ? [sp.c] : []} />;
}
