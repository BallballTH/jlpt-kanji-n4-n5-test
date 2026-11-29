import { requestNow } from "@/lib/time";
import { snapshot } from "@/lib/repo";
import { SetsView } from "@/components/SetsView";

export default async function SetsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { stats, sets, notes } = await snapshot();
  const th = Object.fromEntries(Object.entries(notes).flatMap(([k, n]) => (n.meaning_th ? [[k, n.meaning_th]] : [])));
  return (
    <SetsView
      stats={stats}
      sets={sets}
      thOverrides={th}
      initialKind={sp.kind === "vocab" ? "vocab" : "kanji"}
      initialOpen={sp.open ? Number(sp.open) - 1 : null}
      now={requestNow()}
    />
  );
}
