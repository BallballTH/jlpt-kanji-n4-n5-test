"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KANJI_MAP, VOCAB_BY_KEY } from "@/lib/data";
import { strength, type StatsMap, type Status } from "@/lib/memory";
import type { SetKind, StudySets } from "@/lib/repo";
import { setProgress, SET_KIND_LABEL, type SetProgress } from "@/lib/sets";
import { posShort } from "@/lib/pos";
import { STATUS_COLOR, pct, strengthColor } from "@/lib/ui";
import { generateSets } from "@/app/actions";

type Props = {
  stats: StatsMap;
  sets: Partial<Record<SetKind, StudySets>>;
  thOverrides: Record<string, string>;
  initialKind: SetKind;
  initialOpen: number | null;
  now: number;
};

const TOTAL: Record<SetKind, number> = { kanji: 247, vocab: 1307 };
const ORDER: Status[] = ["mastered", "learning", "due", "new"];

export function SetsView({ stats, sets, thOverrides, initialKind, initialOpen, now }: Props) {
  const [kind, setKind] = useState<SetKind>(initialKind);
  const [open, setOpen] = useState<number | null>(initialOpen);
  const [editing, setEditing] = useState(false);
  const data = sets[kind];

  const progress = useMemo(
    () => (data ? data.groups.map((g) => setProgress(g, kind, stats, now)) : []),
    [data, kind, stats, now],
  );
  const current = progress.findIndex((p) => !p.done);

  if (data && open !== null && data.groups[open]) {
    return (
      <SetDetail
        kind={kind}
        index={open}
        keys={data.groups[open]}
        count={data.groups.length}
        progress={progress[open]}
        stats={stats}
        thOverrides={thOverrides}
        now={now}
        onBack={() => setOpen(null)}
        onGo={(i) => setOpen(i)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">ชุดท่องจำ</h1>
          <p className="text-muted text-sm">สุ่มแบ่งเป็นชุดครั้งเดียว ชุดจะคงเดิมตลอด — ท่องทีละชุดจนจำได้ แล้วค่อยไปชุดถัดไป</p>
        </div>
        <Link href="/tags" className="btn btn-ghost !py-1.5 text-sm">
          หมวดหมู่ที่สร้างเอง →
        </Link>
      </div>

      <div className="flex gap-2">
        {(["kanji", "vocab"] as SetKind[]).map((k) => (
          <button key={k} className="chip" data-on={kind === k} onClick={() => (setKind(k), setEditing(false))}>
            {SET_KIND_LABEL[k]} <span className="opacity-60">{TOTAL[k]}</span>
          </button>
        ))}
      </div>

      {!data || editing ? (
        <Generator kind={kind} current={data} onDone={() => setEditing(false)} onCancel={data ? () => setEditing(false) : undefined} />
      ) : (
        <>
          <div className="card p-4 flex flex-wrap items-center gap-3">
            <div className="text-sm">
              <b>{data.groups.length} ชุด</b> · ชุดละ {data.size}
              {data.n5First && <span className="text-muted"> · N5 ก่อน N4</span>}
              <span className="text-muted"> · จำได้ดีครบแล้ว {progress.filter((p) => p.done).length} ชุด</span>
            </div>
            {current >= 0 && (
              <button className="btn btn-shu !py-1.5 ml-auto" onClick={() => setOpen(current)}>
                ไปชุดที่กำลังเรียน (ชุด {current + 1})
              </button>
            )}
            <button className={`btn btn-ghost !py-1.5 text-sm ${current < 0 ? "ml-auto" : ""}`} onClick={() => setEditing(true)}>
              สุ่มใหม่ / เปลี่ยนขนาด
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.groups.map((keys, i) => (
              <SetCard
                key={i}
                kind={kind}
                index={i}
                keys={keys}
                progress={progress[i]}
                isCurrent={i === current}
                onOpen={() => setOpen(i)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ProgressBar({ p }: { p: SetProgress }) {
  return (
    <div className="flex h-2 rounded-full overflow-hidden bg-line">
      {ORDER.map((s) => (
        <div key={s} style={{ width: `${(p.counts[s] / p.total) * 100}%`, background: STATUS_COLOR[s] }} />
      ))}
    </div>
  );
}

function SetCard({
  kind,
  index,
  keys,
  progress,
  isCurrent,
  onOpen,
}: {
  kind: SetKind;
  index: number;
  keys: string[];
  progress: SetProgress;
  isCurrent: boolean;
  onOpen: () => void;
}) {
  const ref = `${kind}-${index + 1}`;
  const preview =
    kind === "kanji" ? keys.join("") : keys.slice(0, 6).map((k) => VOCAB_BY_KEY.get(k)?.w ?? "").join("・") + (keys.length > 6 ? "…" : "");
  return (
    <div className={`card p-4 flex flex-col gap-3 ${isCurrent ? "ring-2 ring-shu" : ""}`}>
      <div className="flex items-center gap-2">
        <h3 className="font-semibold">ชุดที่ {index + 1}</h3>
        {isCurrent && <span className="text-[11px] px-1.5 py-0.5 rounded bg-shu text-white">กำลังเรียน</span>}
        {progress.done && <span className="text-[11px] px-1.5 py-0.5 rounded bg-matcha text-white">จำได้ครบ</span>}
        <span className="ml-auto text-xs text-muted">{keys.length} รายการ</span>
      </div>
      <button onClick={onOpen} className={`text-left ${kind === "kanji" ? "mincho text-2xl tracking-wider" : "jp text-sm"} leading-snug line-clamp-2 hover:text-shu`}>
        {preview}
      </button>
      <div>
        <ProgressBar p={progress} />
        <div className="flex justify-between text-xs text-muted mt-1">
          <span>
            จำได้ดี {progress.counts.mastered}/{progress.total}
            {progress.counts.due > 0 && <span className="text-shu"> · ต้องทวน {progress.counts.due}</span>}
          </span>
          <span>เฉลี่ย {pct(progress.avg)}</span>
        </div>
      </div>
      <div className="flex gap-2 mt-auto">
        <button onClick={onOpen} className="btn btn-ghost !py-1.5 flex-1 text-sm">
          ดูรายการ / ท่อง
        </button>
        <Link href={`/quiz?set=${ref}&go=1`} className="btn btn-shu !py-1.5 flex-1 text-sm">
          ทดสอบชุดนี้
        </Link>
      </div>
    </div>
  );
}

function SetDetail({
  kind,
  index,
  keys,
  count,
  progress,
  stats,
  thOverrides,
  now,
  onBack,
  onGo,
}: {
  kind: SetKind;
  index: number;
  keys: string[];
  count: number;
  progress: SetProgress;
  stats: StatsMap;
  thOverrides: Record<string, string>;
  now: number;
  onBack: () => void;
  onGo: (i: number) => void;
}) {
  const [hide, setHide] = useState<"none" | "meaning" | "reading">("none");
  const ref = `${kind}-${index + 1}`;

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <div className="flex items-center justify-between text-sm">
        <button onClick={onBack} className="text-muted hover:text-ink">
          ← ชุดทั้งหมด
        </button>
        <div className="flex gap-3">
          {index > 0 && (
            <button onClick={() => onGo(index - 1)} className="text-muted hover:text-ink">
              ‹ ชุด {index}
            </button>
          )}
          {index + 1 < count && (
            <button onClick={() => onGo(index + 1)} className="text-muted hover:text-ink">
              ชุด {index + 2} ›
            </button>
          )}
        </div>
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex items-baseline gap-2 flex-wrap">
          <h1 className="text-xl font-semibold">
            {SET_KIND_LABEL[kind]} ชุดที่ {index + 1}
          </h1>
          <span className="text-sm text-muted">
            {keys.length} รายการ · จำได้ดี {progress.counts.mastered} · ต้องทวน {progress.counts.due} · ใหม่ {progress.counts.new}
          </span>
        </div>
        <ProgressBar p={progress} />
        <div className="flex flex-wrap gap-2 items-center">
          <span className="label">ซ่อนเพื่อท่อง:</span>
          {(
            [
              ["none", "ไม่ซ่อน"],
              ["meaning", "ซ่อนความหมาย"],
              ["reading", "ซ่อนคำอ่าน"],
            ] as const
          ).map(([h, label]) => (
            <button key={h} className="chip" data-on={hide === h} onClick={() => setHide(h)}>
              {label}
            </button>
          ))}
          <span className="text-xs text-muted">แตะที่รายการเพื่อเปิดดู</span>
        </div>
      </div>

      <div className="card divide-y divide-line">
        {keys.map((key) => (
          <StudyRow key={key} kind={kind} itemKey={key} hide={hide} stats={stats} thOverrides={thOverrides} now={now} />
        ))}
      </div>

      <div className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom))] md:static inset-x-0 z-10 bg-paper/95 backdrop-blur border-t border-line md:border-0 md:bg-transparent">
        <div className="mx-auto max-w-5xl px-4 py-3 md:p-0 flex gap-2">
          <Link href={`/quiz?set=${ref}`} className="btn btn-ghost flex-1">
            ตั้งค่าก่อนทดสอบ
          </Link>
          <Link href={`/quiz?set=${ref}&go=1`} className="btn btn-shu flex-1">
            ทดสอบชุดนี้ ({keys.length})
          </Link>
        </div>
      </div>
    </div>
  );
}

function StudyRow({
  kind,
  itemKey,
  hide,
  stats,
  thOverrides,
  now,
}: {
  kind: SetKind;
  itemKey: string;
  hide: "none" | "meaning" | "reading";
  stats: StatsMap;
  thOverrides: Record<string, string>;
  now: number;
}) {
  const [revealed, setRevealed] = useState(false);
  const show = (part: "meaning" | "reading") => revealed || hide !== part;
  const blur = (part: "meaning" | "reading") => (show(part) ? "" : "blur-sm select-none");

  if (kind === "kanji") {
    const k = KANJI_MAP.get(itemKey);
    if (!k) return null;
    const m = strength(stats[itemKey]?.meaning, now);
    const r = strength(stats[itemKey]?.reading, now);
    return (
      <button className="w-full text-left px-4 py-3 flex items-center gap-4 hover:bg-ink/[0.03]" onClick={() => setRevealed(!revealed)}>
        <span className="mincho text-4xl w-12 text-center shrink-0">{k.char}</span>
        <span className="flex-1 min-w-0">
          <span className={`block font-medium transition ${blur("meaning")}`}>{thOverrides[k.char] || k.th}</span>
          <span className={`block jp text-xs text-muted truncate transition ${blur("reading")}`}>
            {[...k.on, ...k.kun].join("、")}
          </span>
        </span>
        <span className="w-16 shrink-0 space-y-1">
          <Mini v={m} label="意" />
          <Mini v={r} label="読" />
        </span>
      </button>
    );
  }
  const w = VOCAB_BY_KEY.get(itemKey);
  if (!w) return null;
  const s = strength(stats[itemKey]?.vocab, now);
  return (
    <button className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-ink/[0.03]" onClick={() => setRevealed(!revealed)}>
      <span className="w-32 sm:w-44 shrink-0 min-w-0">
        <span className="mincho text-xl block truncate">{w.w}</span>
        {w.r !== w.w && <span className={`jp text-xs text-muted block truncate transition ${blur("reading")}`}>{[w.r, ...(w.ra ?? [])].join("・")}</span>}
      </span>
      <span className={`flex-1 min-w-0 text-sm transition ${blur("meaning")}`}>
        {thOverrides[itemKey] || w.th}
        <span className="jp text-[11px] text-ai ml-2">{posShort(w.p)}</span>
      </span>
      <span className="w-12 shrink-0">
        <Mini v={s} />
      </span>
    </button>
  );
}

function Mini({ v, label }: { v: number | null; label?: string }) {
  return (
    <span className="flex items-center gap-1" title={pct(v)}>
      {label && <span className="jp text-[10px] text-muted">{label}</span>}
      <span className="flex-1 h-1.5 rounded-full bg-line overflow-hidden">
        <span className="block h-full" style={{ width: `${(v ?? 0) * 100}%`, background: strengthColor(v) }} />
      </span>
    </span>
  );
}

function Generator({
  kind,
  current,
  onDone,
  onCancel,
}: {
  kind: SetKind;
  current?: StudySets;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [size, setSize] = useState(current?.size ?? (kind === "kanji" ? 10 : 20));
  const [n5First, setN5First] = useState(current?.n5First ?? true);
  const [pending, start] = useTransition();
  const sizes = kind === "kanji" ? [5, 10, 15, 20] : [10, 20, 30, 50];
  const nSets = Math.ceil(TOTAL[kind] / size);

  const go = () => {
    if (current && !confirm("สุ่มแบ่งชุดใหม่? ชุดเดิมจะถูกแทนที่ (คะแนนของแต่ละตัวยังอยู่ครบ)")) return;
    start(async () => {
      await generateSets(kind, size, n5First);
      router.refresh();
      onDone();
    });
  };

  return (
    <div className="card p-5 space-y-4">
      <div>
        <h2 className="font-semibold">สุ่มแบ่ง{SET_KIND_LABEL[kind]}เป็นชุด</h2>
        <p className="text-sm text-muted">สุ่มครั้งเดียวแล้วชุดจะคงเดิมตลอด ไม่สุ่มใหม่เอง</p>
      </div>
      <div>
        <p className="label mb-2">ชุดละกี่{kind === "kanji" ? "ตัว" : "คำ"}</p>
        <div className="flex flex-wrap gap-2 items-center">
          {sizes.map((n) => (
            <button key={n} className="chip" data-on={size === n} onClick={() => setSize(n)}>
              {n}
            </button>
          ))}
          <input
            type="number"
            min={3}
            max={100}
            className="input !w-24 !py-1"
            value={size}
            onChange={(e) => setSize(Math.max(3, Math.min(100, Number(e.target.value) || 3)))}
          />
          <span className="text-sm text-muted">→ ประมาณ {nSets} ชุด</span>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={n5First} onChange={(e) => setN5First(e.target.checked)} />
        เรียง N5 ก่อน แล้วค่อย N4 (สุ่มภายในแต่ละระดับ)
      </label>
      <div className="flex gap-2">
        <button className="btn btn-shu" disabled={pending} onClick={go}>
          {pending ? "กำลังสุ่ม…" : current ? "สุ่มแบ่งชุดใหม่" : "สุ่มแบ่งชุด"}
        </button>
        {onCancel && (
          <button className="btn btn-ghost" onClick={onCancel}>
            ยกเลิก
          </button>
        )}
      </div>
    </div>
  );
}

