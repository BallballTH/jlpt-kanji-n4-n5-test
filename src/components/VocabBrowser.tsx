"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { KANJI_MAP, VOCAB, glossTh, vocabKey, type Word } from "@/lib/data";
import { accuracy, dueAt, status, strength, STATUS_LABEL, type Status, type StatsMap } from "@/lib/memory";
import type { Note } from "@/lib/repo";
import { STATUS_COLOR, fmtDays, pct, strengthColor } from "@/lib/ui";
import { saveVocabNote } from "@/app/actions";
import { posClass, posShort, POS_CLASS_LABEL, POS_ORDER, VERB_SUB, type PosClass, type VerbSub } from "@/lib/pos";
import { PosChips } from "./Pos";

type Props = { stats: StatsMap; notes: Record<string, Note>; initialQuery: string; now: number };
type Sort = "order" | "weak" | "kana";
const PAGE = 120;

const classCount = Object.fromEntries(POS_ORDER.map((c) => [c, 0])) as Record<PosClass, number>;
for (const w of VOCAB) classCount[posClass(w.p)]++;

function toHira(s: string) {
  return [...s].map((c) => (c >= "ァ" && c <= "ヶ" ? String.fromCharCode(c.charCodeAt(0) - 0x60) : c)).join("");
}

export function VocabBrowser({ stats, notes, initialQuery, now }: Props) {
  const [q, setQ] = useState(initialQuery);
  const [levels, setLevels] = useState<number[]>([5, 4]);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [kind, setKind] = useState<"all" | "kanji" | "kana">("all");
  const [cls, setCls] = useState<PosClass | "all">("all");
  const [vsub, setVsub] = useState<VerbSub[]>([]);
  const [sort, setSort] = useState<Sort>("order");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [localTh, setLocalTh] = useState<Record<string, string>>({});

  const thOf = (w: Word) => localTh[vocabKey(w)] ?? notes[vocabKey(w)]?.meaning_th ?? w.th;

  const rows = useMemo(() => {
    const term = toHira(q.trim().toLowerCase());
    const list = VOCAB.map((w) => {
      const key = vocabKey(w);
      const st = stats[key]?.vocab;
      return { w, key, st, str: strength(st, now), status: status(st, now) };
    }).filter(({ w, status: s }) => {
      if (!levels.includes(w.lv)) return false;
      if (statuses.length && !statuses.includes(s)) return false;
      if (kind === "kanji" && !w.k.length) return false;
      if (kind === "kana" && w.k.length) return false;
      if (cls !== "all" && posClass(w.p) !== cls) return false;
      if (cls === "verb" && vsub.length) {
        // OR inside a family (group 1/2/3, 自/他), AND between the two families
        const p = w.p ?? [];
        const groups = vsub.filter((v) => v.startsWith("g"));
        const trans = vsub.filter((v) => !v.startsWith("g"));
        if (groups.length && !groups.some((v) => VERB_SUB[v].test(p))) return false;
        if (trans.length && !trans.some((v) => VERB_SUB[v].test(p))) return false;
      }
      if (term) {
        const th = localTh[vocabKey(w)] ?? notes[vocabKey(w)]?.meaning_th ?? w.th;
        const hay = [w.w, toHira(w.r), ...(w.ra ?? []), th, w.g, ...glossTh(w)].join(" ").toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
    if (sort === "weak") list.sort((a, b) => (a.str ?? -1) - (b.str ?? -1));
    if (sort === "kana") list.sort((a, b) => toHira(a.w.r).localeCompare(toHira(b.w.r), "ja"));
    return list;
  }, [q, levels, statuses, kind, cls, vsub, sort, stats, notes, localTh, now]);

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const counts = useMemo(() => {
    const c: Record<Status, number> = { new: 0, due: 0, learning: 0, mastered: 0 };
    for (const w of VOCAB) c[status(stats[vocabKey(w)]?.vocab, now)]++;
    return c;
  }, [stats, now]);

  const posParam = cls === "all" ? "" : `&pos=${cls}`;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">คำศัพท์ N5 + N4</h1>
          <p className="text-muted text-sm">
            {rows.length} / {VOCAB.length} คำ · จำได้ดี {counts.mastered} · ต้องทวน {counts.due}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/quiz?preset=due&types=vocab${posParam}`} className="btn btn-shu">
            ทวน{cls === "all" ? "คำศัพท์" : POS_CLASS_LABEL[cls]}
          </Link>
          <Link href={`/quiz?preset=new&types=vocab${posParam}`} className="btn btn-primary">
            คำใหม่
          </Link>
          <Link href={`/quiz?preset=mix&types=both${posParam}`} className="btn btn-ghost" title="ต้องตอบถูกทั้งความหมายและคำอ่าน">
            ความหมาย+อ่าน
          </Link>
        </div>
      </div>

      {/* part-of-speech tabs */}
      <div className="-mx-4 px-4 overflow-x-auto no-scrollbar">
        <div className="flex gap-1.5 w-max">
          {(["all", ...POS_ORDER] as const).map((c) => (
            <button
              key={c}
              onClick={() => {
                setCls(c);
                setVsub([]);
                setLimit(PAGE);
              }}
              className={`px-3 py-1.5 rounded-xl text-sm whitespace-nowrap border transition ${
                cls === c ? "bg-ink text-card border-ink" : "bg-card border-line text-muted hover:text-ink"
              }`}
            >
              {c === "all" ? "ทั้งหมด" : POS_CLASS_LABEL[c]}
              <span className="ml-1 text-xs opacity-60">{c === "all" ? VOCAB.length : classCount[c]}</span>
            </button>
          ))}
        </div>
      </div>
      {cls === "verb" && (
        <div className="flex flex-wrap gap-2 items-center text-sm -mt-1">
          <span className="label">กริยา</span>
          {(Object.keys(VERB_SUB) as VerbSub[]).map((v) => (
            <button key={v} className="chip" data-on={vsub.includes(v)} onClick={() => setVsub(toggle(vsub, v))}>
              {VERB_SUB[v].label}
            </button>
          ))}
        </div>
      )}

      <div className="card p-4 space-y-3">
        <input
          className="input"
          placeholder="ค้นหา: 会社 / かいしゃ / บริษัท / company"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLimit(PAGE);
          }}
        />
        <div className="flex flex-wrap gap-2 items-center text-sm">
          {[5, 4].map((lv) => (
            <button key={lv} className="chip" data-on={levels.includes(lv)} onClick={() => setLevels(toggle(levels, lv))}>
              N{lv}
            </button>
          ))}
          <span className="w-px h-5 bg-line mx-1" />
          {(
            [
              ["all", "ทั้งหมด"],
              ["kanji", "มีคันจิ"],
              ["kana", "คานะล้วน"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} className="chip" data-on={kind === k} onClick={() => setKind(k)}>
              {label}
            </button>
          ))}
          <select className="input !w-auto !py-1" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="order">เรียงตามลิสต์</option>
            <option value="kana">เรียงตาม あいうえお</option>
            <option value="weak">อ่อนสุดก่อน</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2 items-center text-sm">
          {(["new", "due", "learning", "mastered"] as Status[]).map((s) => (
            <button key={s} className="chip" data-on={statuses.includes(s)} onClick={() => setStatuses(toggle(statuses, s))}>
              <i className="w-2 h-2 rounded-full" style={{ background: STATUS_COLOR[s] }} />
              {STATUS_LABEL[s]} <span className="opacity-60">{counts[s]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card divide-y divide-line overflow-hidden">
        {rows.slice(0, limit).map(({ w, key, st, str, status: s }) => {
          const isOpen = open === key;
          return (
            <div key={key}>
              <button
                className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-ink/[0.03]"
                onClick={() => setOpen(isOpen ? null : key)}
              >
                <span className="min-w-0 w-28 sm:w-48 shrink-0">
                  <span className="mincho text-xl block truncate">{w.w}</span>
                  {w.r !== w.w && <span className="jp text-xs text-muted block truncate">{[w.r, ...(w.ra ?? [])].join("・")}</span>}
                </span>
                <span className="flex-1 min-w-0 text-sm truncate">
                  {thOf(w)}
                  <span className="jp text-[11px] text-ai ml-2">{posShort(w.p)}</span>
                </span>
                <span className="text-[10px] px-1.5 rounded bg-ink/5 text-muted shrink-0">N{w.lv}</span>
                <span className="w-14 sm:w-20 shrink-0" title={`${STATUS_LABEL[s]} ${pct(str)}`}>
                  <span className="block h-1.5 rounded-full bg-line overflow-hidden">
                    <span className="block h-full" style={{ width: `${(str ?? 0) * 100}%`, background: strengthColor(str) }} />
                  </span>
                </span>
              </button>
              {isOpen && (
                <WordDetail
                  w={w}
                  wkey={key}
                  th={thOf(w)}
                  note={notes[key]?.note ?? ""}
                  edited={!!(localTh[key] ?? notes[key]?.meaning_th)}
                  onSaved={(th) => setLocalTh((m) => ({ ...m, [key]: th }))}
                  acc={accuracy(st)}
                  str={str}
                  halfLife={st?.halfLife ?? null}
                  due={dueAt(st)}
                  now={now}
                />
              )}
            </div>
          );
        })}
        {rows.length === 0 && <p className="p-4 text-sm text-muted">ไม่พบคำที่ตรงเงื่อนไข</p>}
      </div>
      {rows.length > limit && (
        <button className="btn btn-ghost w-full" onClick={() => setLimit(limit + PAGE)}>
          แสดงเพิ่ม ({rows.length - limit} คำ)
        </button>
      )}
    </div>
  );
}

function WordDetail(props: {
  w: Word;
  wkey: string;
  th: string;
  note: string;
  edited: boolean;
  onSaved: (th: string) => void;
  acc: number | null;
  str: number | null;
  halfLife: number | null;
  due: number | null;
  now: number;
}) {
  const { w } = props;
  const [th, setTh] = useState(props.th);
  const [note, setNote] = useState(props.note);
  const [base, setBase] = useState({ th: props.th, note: props.note });
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const dirty = th !== base.th || note !== base.note;

  return (
    <div className="px-4 pb-4 pt-1 bg-paper/50 space-y-3 pop">
      <div className="grid sm:grid-cols-3 gap-3 text-sm">
        <div>
          <p className="label">ความจำตอนนี้</p>
          <p className="text-2xl font-semibold" style={{ color: strengthColor(props.str) }}>
            {pct(props.str)}
          </p>
        </div>
        <div>
          <p className="label">Accuracy / Half-life</p>
          <p>
            {pct(props.acc)} · {props.halfLife ? fmtDays(props.halfLife) : "—"}
          </p>
        </div>
        <div>
          <p className="label">ต้องทวน</p>
          <p>
            {props.str === null
              ? "ยังไม่เคยทำ"
              : props.due && props.due > props.now
                ? `อีก ${fmtDays((props.due - props.now) / 86_400_000)}`
                : "ตอนนี้"}
          </p>
        </div>
      </div>
      <PosChips p={w.p} />
      {glossTh(w).length > 1 && (
        <div>
          <p className="label">ความหมายทั้งหมด</p>
          <ol className="text-sm list-decimal pl-5">
            {glossTh(w).map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ol>
        </div>
      )}
      {w.g && <p className="text-xs text-muted">EN: {w.g}</p>}
      {w.k.length > 0 && (
        <div className="flex gap-1 flex-wrap items-center">
          <span className="label mr-1">คันจิ</span>
          {w.k.map((c) =>
            KANJI_MAP.has(c) ? (
              <Link key={c} href={`/kanji/${encodeURIComponent(c)}`} className="mincho text-lg px-2 rounded border border-line hover:border-shu hover:text-shu">
                {c}
              </Link>
            ) : (
              <span key={c} className="mincho text-lg px-2 rounded border border-dashed border-line text-muted" title="เกิน N4 — ข้อสอบมักเขียนเป็นคานะ">
                {c}
              </span>
            ),
          )}
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-2">
        <div>
          <p className="label mb-1">ความหมายภาษาไทย {props.edited && <span className="text-kin">(แก้แล้ว)</span>}</p>
          <input className="input" value={th} onChange={(e) => (setTh(e.target.value), setSaved(false))} />
        </div>
        <div>
          <p className="label mb-1">โน้ต</p>
          <input className="input" value={note} onChange={(e) => (setNote(e.target.value), setSaved(false))} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          className="btn btn-primary !py-1.5"
          disabled={!dirty || pending}
          onClick={() =>
            start(async () => {
              await saveVocabNote(props.wkey, th, note);
              props.onSaved(th);
              setBase({ th, note });
              setSaved(true);
            })
          }
        >
          บันทึก
        </button>
        <Link href={`/quiz?word=${encodeURIComponent(w.w)}`} className="btn btn-ghost !py-1.5">
          ทดสอบคำนี้
        </Link>
        {saved && !dirty && <span className="text-sm text-matcha">บันทึกแล้ว ✓</span>}
      </div>
    </div>
  );
}
