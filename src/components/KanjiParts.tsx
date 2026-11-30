import Link from "next/link";
import { ETY, ROLE_LABEL, TYPE_LABEL, norm, type Etymology } from "@/lib/etymology";

/** red = gives the meaning, blue = gives the sound, others = shape parts */
export const ROLE_COLOR = { S: "#c63f28", P: "#26456d" } as const;
const OTHER = ["#5b8746", "#c2902a", "#7a4a8c", "#2f7f86"];

function groupColors(e: Etymology) {
  const roleOf = new Map(e.parts.map((p) => [norm(p.c), p.role]));
  const order: string[] = [];
  for (const g of e.groups) if (!order.includes(norm(g))) order.push(norm(g));
  const others = order.filter((g) => !["S", "P"].includes(roleOf.get(g) ?? ""));
  const colorOf = (c: string) => {
    const r = roleOf.get(norm(c));
    if (r === "S" || r === "P") return ROLE_COLOR[r];
    const i = others.indexOf(norm(c));
    return i < 0 ? undefined : OTHER[i % OTHER.length];
  };
  return {
    ofGroup: (gi: number) => (gi < 0 ? "#231e1a" : (colorOf(e.groups[gi]) ?? "#231e1a")),
    ofPart: colorOf,
  };
}

/** KanjiVG strokes, coloured by component */
export function KanjiSvg({ char, size = 160 }: { char: string; size?: number }) {
  const e = ETY[char];
  if (!e?.strokes.length) return <span className="mincho" style={{ fontSize: size * 0.8 }}>{char}</span>;
  const { ofGroup } = groupColors(e);
  return (
    <svg viewBox="0 0 109 109" width={size} height={size} role="img" aria-label={char}>
      <rect x="0.5" y="0.5" width="108" height="108" rx="8" fill="none" stroke="var(--line)" />
      <path d="M54.5 4v101M4 54.5h101" stroke="var(--line)" strokeDasharray="3 3" />
      {e.strokes.map(([d, gi], i) => (
        <path key={i} d={d} fill="none" stroke={ofGroup(gi)} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

export function PartChip({ c, th, role, color }: { c: string; th: string; role?: string; color?: string }) {
  return (
    <Link
      href={`/parts?c=${encodeURIComponent(norm(c))}`}
      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-2 py-1 hover:border-ai"
      title="ดูคันจิอื่นที่มีส่วนนี้"
    >
      <span className="mincho text-xl leading-none" style={color ? { color } : undefined}>
        {c}
      </span>
      <span className="text-sm">{th}</span>
      {role && (
        <span
          className={`text-[10px] px-1 rounded ${
            role === "S" ? "bg-shu/10 text-shu" : role === "P" ? "bg-ai/10 text-ai" : "bg-ink/5 text-muted"
          }`}
        >
          {ROLE_LABEL[role as "S" | "P" | "F"]}
        </span>
      )}
    </Link>
  );
}

/** Full block for the kanji detail page */
export function KanjiOrigin({ char }: { char: string }) {
  const e = ETY[char];
  if (!e) return null;
  const { ofPart } = groupColors(e);
  const type = TYPE_LABEL[e.type];
  const rad = norm(e.radical.c);
  return (
    <section className="card p-5">
      <div className="flex items-baseline justify-between gap-2 mb-3 flex-wrap">
        <h3 className="font-semibold">ส่วนประกอบและที่มา</h3>
        <Link href="/parts" className="text-xs text-ai underline">
          ค้นคันจิตามส่วนประกอบ
        </Link>
      </div>
      <div className="grid sm:grid-cols-[auto_1fr] gap-5 items-start">
        <div className="justify-self-center">
          <KanjiSvg char={char} />
          <p className="text-[11px] text-muted text-center mt-1">
            {e.strokes.length} ขีด · <span style={{ color: ROLE_COLOR.S }}>แดง = ความหมาย</span> ·{" "}
            <span style={{ color: ROLE_COLOR.P }}>น้ำเงิน = เสียง</span>
          </p>
        </div>
        <div className="space-y-3 min-w-0">
          {e.parts.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mincho text-2xl">{char}</span>
              <span className="text-muted">=</span>
              {e.parts.map((p, i) => (
                <span key={i} className="flex items-center gap-2">
                  {i > 0 && <span className="text-muted">+</span>}
                  <PartChip c={p.c} th={p.th} role={p.role} color={ofPart(p.c)} />
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">ตัวนี้เป็นตัวพื้นฐาน ไม่ได้ประกอบจากส่วนอื่น</p>
          )}
          <div className="flex flex-wrap gap-2 text-xs">
            {type && (
              <span className="px-2 py-0.5 rounded-md bg-ai/10 text-ai border border-ai/15">
                <span className="jp font-medium">{e.type}</span> {type.th} — {type.desc}
              </span>
            )}
            {e.layout && <span className="px-2 py-0.5 rounded-md bg-ink/5 text-muted">โครงสร้าง {e.layout}</span>}
            {rad && (
              <Link href={`/parts?c=${encodeURIComponent(rad)}`} className="px-2 py-0.5 rounded-md bg-ink/5 hover:bg-ink/10">
                บุชุ <span className="mincho text-sm">{rad}</span> <span className="jp">{e.radical.name}</span>
                {e.radical.pos && <span className="jp text-muted"> ({e.radical.pos})</span>}
                <span className="text-muted"> · {e.radical.en}</span>
              </Link>
            )}
            {e.trad && <span className="px-2 py-0.5 rounded-md bg-ink/5 text-muted">ตัวเต็ม <span className="mincho text-sm text-ink">{e.trad}</span></span>}
          </div>
          <div className="space-y-1.5 text-sm">
            <p>
              <span className="text-xs font-semibold text-ai mr-2">ที่มา</span>
              {e.origin}
            </p>
            <p className="bg-kin/10 rounded-lg px-3 py-2">
              <span className="text-xs font-semibold text-kin mr-2">ช่วยจำ</span>
              {e.mnemo}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
