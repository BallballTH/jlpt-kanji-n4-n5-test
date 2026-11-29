import { posLabels } from "@/lib/pos";

/** Part-of-speech chips: Japanese term + Thai explanation. */
export function PosChips({ p, size = "sm" }: { p?: string[]; size?: "sm" | "xs" }) {
  const labels = posLabels(p);
  if (!labels.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {labels.map((l) => (
        <span
          key={l.jp}
          className={`inline-flex items-baseline gap-1 rounded-md bg-ai/8 text-ai border border-ai/15 ${
            size === "xs" ? "text-[11px] px-1.5 py-px" : "text-xs px-2 py-0.5"
          }`}
        >
          <span className="jp font-medium">{l.jp}</span>
          <span className="text-ink/70">{l.th}</span>
        </span>
      ))}
    </span>
  );
}
