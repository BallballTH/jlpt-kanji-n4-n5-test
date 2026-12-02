"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type Comp = { c: string; th: string; kanji: string[] };
type K = { char: string; th: string; level: number; on: string[]; mnemo: string; parts: string[] };

export function PartsSearch({ comps, kanji, initial }: { comps: Comp[]; kanji: K[]; initial: string[] }) {
  const [selected, setSelected] = useState<string[]>(initial);
  const [q, setQ] = useState("");
  const compMap = useMemo(() => new Map(comps.map((c) => [c.c, c])), [comps]);

  const results = useMemo(() => {
    if (!selected.length) return [];
    const lists = selected.map((c) => new Set(compMap.get(c)?.kanji ?? []));
    return kanji.filter((k) => lists.every((s) => s.has(k.char)));
  }, [selected, compMap, kanji]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return comps;
    return comps.filter((c) => c.c.includes(term) || c.th.toLowerCase().includes(term));
  }, [comps, q]);

  const toggle = (c: string) => setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">ค้นตามส่วนประกอบ</h1>
        <p className="text-muted text-sm">
          เลือกส่วนประกอบเพื่อดูคันจิ N5/N4 ที่มีส่วนนั้น — เลือกหลายส่วนได้ (ต้องมีครบทุกส่วน)
        </p>
      </div>

      {selected.length > 0 && (
        <div className="card p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="label">เลือก:</span>
            {selected.map((c) => (
              <button key={c} onClick={() => toggle(c)} className="chip" data-on="true">
                <span className="mincho text-lg leading-none">{c}</span> {compMap.get(c)?.th} ✕
              </button>
            ))}
            <span className="text-sm text-muted ml-auto">{results.length} ตัว</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {results.map((k) => (
              <Link
                key={k.char}
                href={`/kanji/${encodeURIComponent(k.char)}`}
                className="flex gap-3 items-start rounded-xl border border-line p-3 hover:border-ai bg-card"
              >
                <span className="mincho text-4xl leading-none w-11 text-center shrink-0">
                  {k.char}
                </span>
                <span className="min-w-0 text-sm">
                  <span className="font-medium">{k.th}</span>
                  <span className={`text-xs ml-2 ${k.level >= 4 ? "text-muted" : "text-kin"}`}>{k.level > 0 ? `N${k.level}` : "นอก JLPT"}</span>
                  <span className="jp text-xs text-muted block">{k.on.join("、")}</span>
                  <span className="block text-xs text-muted truncate">{k.mnemo}</span>
                </span>
              </Link>
            ))}
          </div>
          {results.length === 0 && <p className="text-sm text-muted">ไม่มีคันจิที่มีส่วนประกอบครบทุกตัวที่เลือก</p>}
        </div>
      )}

      <div className="card p-4 space-y-3">
        <input className="input" placeholder="ค้นหาส่วนประกอบ: 心 / ใจ / น้ำ" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2">
          {shown.map((c) => {
            const on = selected.includes(c.c);
            return (
              <button
                key={c.c}
                onClick={() => toggle(c.c)}
                className={`rounded-xl border p-2 text-center transition ${
                  on ? "border-ink bg-ink text-card" : "border-line bg-card hover:border-ai"
                }`}
              >
                <span className="mincho text-3xl block leading-tight">{c.c}</span>
                <span className={`text-[11px] block truncate ${on ? "" : "text-muted"}`}>{c.th || " "}</span>
                <span className={`text-[10px] ${on ? "opacity-70" : "text-muted"}`}>{c.kanji.length} ตัว</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
