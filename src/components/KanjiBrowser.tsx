"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KANJI_ALL, KANJI_EXTRA, LEVEL_GROUP_LABEL, isCore, levelGroup, levelLabel, type LevelGroup } from "@/lib/kanji-data";
import { normReading } from "@/lib/kana";
import { status, strength, STATUS_LABEL, type Status, type StatsMap, type Track } from "@/lib/memory";
import type { Tag } from "@/lib/repo";
import { STATUS_COLOR, strengthColor, pct } from "@/lib/ui";
import { addToTag } from "@/app/actions";

type Props = {
  stats: StatsMap;
  kanjiTags: Record<string, number[]>;
  tags: Tag[];
  thOverrides: Record<string, string>;
  initialTag: number | null;
  now: number;
};

type Sort = "order" | "weak" | "strokes";

export function KanjiBrowser({ stats, kanjiTags, tags, thOverrides, initialTag, now }: Props) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [levels, setLevels] = useState<LevelGroup[]>([5, 4, 0]);
  const [tagId, setTagId] = useState<number | null>(initialTag);
  const [track, setTrack] = useState<Track | "both">("both");
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [sort, setSort] = useState<Sort>("order");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [targetTag, setTargetTag] = useState<number | "">(tags[0]?.id ?? "");
  const [pending, startTransition] = useTransition();

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = KANJI_ALL.map((k) => {
      const m = strength(stats[k.char]?.meaning, now);
      const r = strength(stats[k.char]?.reading, now);
      const sm = status(stats[k.char]?.meaning, now);
      const sr = status(stats[k.char]?.reading, now);
      return { k, th: thOverrides[k.char] || k.th, m, r, sm, sr };
    }).filter(({ k, th, sm, sr }) => {
      if (!levels.includes(levelGroup(k.level))) return false;
      if (tagId && !(kanjiTags[k.char] ?? []).includes(tagId)) return false;
      if (statuses.length) {
        const ss = track === "meaning" ? [sm] : track === "reading" ? [sr] : [sm, sr];
        if (!ss.some((s) => statuses.includes(s))) return false;
      }
      if (term) {
        const hay = [k.char, th, k.en, ...k.meaningsEn, ...k.on, ...k.on.map(normReading), ...k.kun].join(" ").toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
    const key = (x: (typeof list)[number]) => {
      const vals = track === "meaning" ? [x.m] : track === "reading" ? [x.r] : [x.m, x.r];
      return Math.min(...vals.map((v) => (v === null ? -1 : v)));
    };
    if (sort === "weak") list.sort((a, b) => key(a) - key(b));
    if (sort === "strokes") list.sort((a, b) => a.k.strokes - b.k.strokes);
    return list;
  }, [q, levels, tagId, statuses, track, sort, stats, kanjiTags, thOverrides, now]);

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const applyTag = () => {
    if (!targetTag || !selected.size) return;
    startTransition(async () => {
      await addToTag(Number(targetTag), [...selected].join(""));
      setSelected(new Set());
      setSelecting(false);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">คันจิ</h1>
          <p className="text-muted text-sm">
            {rows.length} / {KANJI_ALL.length} ตัว
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
        <Link href="/parts" className="btn btn-ghost">
          ค้นตามส่วนประกอบ
        </Link>
        <button
          className={`btn ${selecting ? "btn-primary" : "btn-ghost"}`}
          onClick={() => {
            setSelecting(!selecting);
            setSelected(new Set());
          }}
        >
          {selecting ? "ยกเลิกการเลือก" : "เลือกหลายตัว → ใส่หมวดหมู่"}
        </button>
        </div>
      </div>

      <div className="card p-4 space-y-3">
        <input
          className="input"
          placeholder="ค้นหา: 会 / ประชุม / meet / かい"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex flex-wrap gap-2 items-center text-sm">
          {([5, 4, 0] as const).map((lv) => (
            <button key={lv} className="chip" data-on={levels.includes(lv)} onClick={() => setLevels(toggle(levels, lv))}>
              {LEVEL_GROUP_LABEL[lv]}
              {lv === 0 && <span className="opacity-60 text-xs">({KANJI_EXTRA.length})</span>}
            </button>
          ))}
          <span className="w-px h-5 bg-line mx-1" />
          <select className="input !w-auto !py-1" value={tagId ?? ""} onChange={(e) => setTagId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">ทุกหมวดหมู่</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.count})
              </option>
            ))}
          </select>
          <select className="input !w-auto !py-1" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="order">เรียงตามลิสต์</option>
            <option value="weak">อ่อนสุดก่อน</option>
            <option value="strokes">จำนวนขีด</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2 items-center text-sm">
          <span className="label">สถานะของ</span>
          <select className="input !w-auto !py-1" value={track} onChange={(e) => setTrack(e.target.value as Track | "both")}>
            <option value="both">ความหมาย หรือ คำอ่าน</option>
            <option value="meaning">ความหมาย</option>
            <option value="reading">คำอ่าน</option>
          </select>
          {(["new", "due", "learning", "mastered"] as Status[]).map((s) => (
            <button key={s} className="chip" data-on={statuses.includes(s)} onClick={() => setStatuses(toggle(statuses, s))}>
              <i className="w-2 h-2 rounded-full" style={{ background: STATUS_COLOR[s] }} />
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      {selecting && (
        <div className="card p-3 flex flex-wrap items-center gap-2 sticky top-16 z-10">
          <span className="text-sm">
            เลือก <b>{selected.size}</b> ตัว
          </span>
          <button className="text-sm text-ai underline" onClick={() => setSelected(new Set(rows.map((r) => r.k.char)))}>
            เลือกทั้งหมดที่แสดง
          </button>
          {tags.length ? (
            <>
              <select className="input !w-auto !py-1 ml-auto" value={targetTag} onChange={(e) => setTargetTag(Number(e.target.value))}>
                {tags.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button className="btn btn-primary !py-1.5" disabled={!selected.size || pending} onClick={applyTag}>
                ใส่หมวดหมู่
              </button>
            </>
          ) : (
            <Link href="/tags" className="ml-auto text-sm text-ai underline">
              สร้างหมวดหมู่ก่อน
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
        {rows.map(({ k, th, m, r }) => {
          const isSel = selected.has(k.char);
          const inner = (
            <>
              <div className="flex justify-between text-[10px] text-muted">
                <span className={isCore(k) ? "" : "text-kin"}>{levelLabel(k.level)}</span>
                {(kanjiTags[k.char] ?? []).length > 0 && (
                  <span className="flex gap-0.5">
                    {(kanjiTags[k.char] ?? []).slice(0, 4).map((id) => (
                      <i key={id} className="w-1.5 h-1.5 rounded-full" style={{ background: tags.find((t) => t.id === id)?.color }} />
                    ))}
                  </span>
                )}
              </div>
              <div className="mincho text-4xl text-center leading-tight my-1">{k.char}</div>
              <div className="text-xs text-center truncate">{th}</div>
              <div className="mt-2 space-y-1">
                <Bar label="意" v={m} />
                <Bar label="読" v={r} />
              </div>
            </>
          );
          return selecting ? (
            <button
              key={k.char}
              onClick={() => {
                const s = new Set(selected);
                if (isSel) s.delete(k.char);
                else s.add(k.char);
                setSelected(s);
              }}
              className={`card p-2.5 text-left transition ${isSel ? "ring-2 ring-shu" : ""} ${isCore(k) ? "" : "border-dashed"}`}
            >
              {inner}
            </button>
          ) : (
            <Link key={k.char} href={`/kanji/${encodeURIComponent(k.char)}`} className={`card p-2.5 hover:-translate-y-0.5 transition ${isCore(k) ? "" : "border-dashed"}`}>
              {inner}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function Bar({ label, v }: { label: string; v: number | null }) {
  return (
    <div className="flex items-center gap-1.5" title={pct(v)}>
      <span className="jp text-[10px] text-muted w-3">{label}</span>
      <div className="flex-1 h-1.5 rounded-full bg-line overflow-hidden">
        <div className="h-full" style={{ width: `${(v ?? 0) * 100}%`, background: strengthColor(v) }} />
      </div>
    </div>
  );
}
