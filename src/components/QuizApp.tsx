"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  buildPool,
  DEFAULT_CONFIG,
  QTYPE_LABEL,
  isWordType,
  type AnswerMode,
  type Furigana,
  type QType,
  type QuizConfig,
} from "@/lib/pool";
import type { Question } from "@/lib/quiz";
import type { StatsMap, TrackStat } from "@/lib/memory";
import type { Tag } from "@/lib/repo";
import { PosChips } from "./Pos";
import { POS_CLASS_LABEL, POS_ORDER, type PosClass } from "@/lib/pos";
import { KANJI_EXTRA, LEVEL_GROUP_LABEL } from "@/lib/kanji-data";
import { fmtDays, strengthColor } from "@/lib/ui";

type Props = {
  stats: StatsMap;
  kanjiTags: Record<string, number[]>;
  tags: Tag[];
  preset: string | null;
  char: string | null;
  word: string | null;
  types: string | null;
  pos: string | null;
  setInfo: { ref: string; kind: "kanji" | "vocab"; label: string; keys: string[] } | null;
  autoGo: boolean;
  tag: number | null;
  now: number;
};

type Preset = { id: string; label: string; desc: string; cfg: Partial<QuizConfig> };

const PRESETS: Preset[] = [
  {
    id: "due",
    label: "ต้องทวนวันนี้",
    desc: "ความจำ < 50%",
    cfg: { metric: "strength", min: 0, max: 49, includeNew: false, includeSeen: true, weighted: true, count: 20 },
  },
  {
    id: "weak",
    label: "จุดอ่อน",
    desc: "ความจำ < 30%",
    cfg: { metric: "strength", min: 0, max: 29, includeNew: false, includeSeen: true, weighted: true, count: 20 },
  },
  {
    id: "new",
    label: "ตัวใหม่",
    desc: "ยังไม่เคยทำ",
    cfg: { metric: "strength", min: 0, max: 100, includeNew: true, includeSeen: false, weighted: false, count: 10 },
  },
  {
    id: "strong",
    label: "ทบทวนตัวที่จำได้",
    desc: "ความจำ > 80%",
    cfg: { metric: "strength", min: 80, max: 100, includeNew: false, includeSeen: true, weighted: false, count: 20 },
  },
  {
    id: "mix",
    label: "สุ่มทั้งหมด",
    desc: "ถ่วงตัวที่อ่อน",
    cfg: { metric: "strength", min: 0, max: 100, includeNew: true, includeSeen: true, weighted: true, count: 20 },
  },
];

const ALL_TYPES: QType[] = ["meaning", "reading", "writing", "vocab", "both"];
const KANJI_TYPES: QType[] = ["meaning", "reading", "writing"];

type Result = { q: Question; chosen: number; chosen2?: number; correct: boolean; stat?: TrackStat };

export function QuizApp(props: Props) {
  const router = useRouter();
  const initial = useMemo<QuizConfig>(() => {
    const p = PRESETS.find((x) => x.id === props.preset);
    const base = { ...DEFAULT_CONFIG, ...(p?.cfg ?? {}) };
    if (props.tag) base.tagIds = [props.tag];
    const t = (props.types ?? "").split(",").filter((x): x is QType => ALL_TYPES.includes(x as QType));
    if (t.length) base.types = t;
    const pos = (props.pos ?? "").split(",").filter((x): x is PosClass => POS_ORDER.includes(x as PosClass));
    if (pos.length) base.pos = pos;
    if (props.setInfo) {
      // a study set: every item of the set, all of them, in random order
      Object.assign(base, {
        keys: props.setInfo.keys,
        types: t.length ? t : props.setInfo.kind === "kanji" ? ["meaning", "reading"] : ["vocab"],
        count: 0,
        min: 0,
        max: 100,
        includeNew: true,
        includeSeen: true,
        weighted: false,
        tagIds: [],
      });
    }
    return base;
  }, [props.preset, props.tag, props.types, props.pos, props.setInfo]);

  const [cfg, setCfg] = useState<QuizConfig>(initial);

  // furigana preference is remembered on this device
  /* eslint-disable react-hooks/set-state-in-effect -- read a browser-only preference after hydration */
  useEffect(() => {
    try {
      const f = localStorage.getItem("km_furigana") as Furigana | null;
      if (f === "none" || f === "hard" || f === "all") setCfg((c) => ({ ...c, furigana: f }));
      const m = localStorage.getItem("km_answer_mode") as AnswerMode | null;
      if (m === "choice" || m === "self") setCfg((c) => ({ ...c, answerMode: c.answerMode ?? m }));
    } catch {}
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  const setFurigana = (f: Furigana) => {
    setCfg((c) => ({ ...c, furigana: f }));
    try {
      localStorage.setItem("km_furigana", f);
    } catch {}
  };
  const setAnswerMode = (m: AnswerMode) => {
    setCfg((c) => ({ ...c, answerMode: m }));
    try {
      localStorage.setItem("km_answer_mode", m);
    } catch {}
  };
  const [activePreset, setActivePreset] = useState<string | null>(props.preset);
  const [phase, setPhase] = useState<"setup" | "loading" | "play" | "result">(
    props.char || props.word || (props.setInfo && props.autoGo) ? "loading" : "setup",
  );
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<{ id: number; questions: Question[] } | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const lastCfg = useRef<QuizConfig>(cfg);

  const pool = useMemo(
    () => buildPool(cfg, props.stats, props.kanjiTags, props.now),
    [cfg, props.stats, props.kanjiTags, props.now],
  );
  const willAsk = cfg.count > 0 ? Math.min(cfg.count, pool.length) : pool.length;

  const start = useCallback(async (c: QuizConfig) => {
    setPhase("loading");
    setError(null);
    lastCfg.current = c;
    const res = await fetch("/api/quiz", { method: "POST", body: JSON.stringify(c) });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "เกิดข้อผิดพลาด");
      setPhase("setup");
      return;
    }
    setSession({ id: data.sessionId, questions: data.questions });
    setResults([]);
    setPhase("play");
    window.scrollTo({ top: 0 });
  }, []);

  // /quiz?char=会 -> start immediately with all types for that kanji
  const autoStarted = useRef(false);
  /* eslint-disable react-hooks/set-state-in-effect -- one-shot auto start from URL (?char= / ?word=) */
  useEffect(() => {
    if (autoStarted.current) return;
    if (props.char) {
      autoStarted.current = true;
      start({ ...DEFAULT_CONFIG, items: KANJI_TYPES.map((type) => ({ char: props.char!, type })) });
    } else if (props.word) {
      autoStarted.current = true;
      start({ ...DEFAULT_CONFIG, items: [{ char: `v:${props.word}`, type: "vocab" }] });
    } else if (props.setInfo && props.autoGo) {
      autoStarted.current = true;
      start(initial);
    }
  }, [props.char, props.word, props.setInfo, props.autoGo, initial, start]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const set = (patch: Partial<QuizConfig>) => {
    setActivePreset(null);
    setCfg((c) => ({ ...c, ...patch }));
  };

  if (phase === "play" && session) {
    return (
      <Player
        session={session}
        furigana={cfg.furigana ?? "hard"}
        self={cfg.answerMode === "self"}
        onDone={(r) => {
          setResults(r);
          setPhase("result");
          fetch("/api/finish", { method: "POST", body: JSON.stringify({ sessionId: session.id }) });
          router.refresh(); // scores changed -> drop cached pages
          window.scrollTo({ top: 0 });
        }}
        onQuit={(r) => {
          router.refresh();
          setResults(r);
          setPhase(r.length ? "result" : "setup");
        }}
      />
    );
  }

  if (phase === "result") {
    const wrong = results.filter((r) => !r.correct);
    return (
      <ResultView
        results={results}
        onRetryWrong={
          wrong.length
            ? () => start({ ...lastCfg.current, items: wrong.map((r) => ({ char: r.q.char, type: r.q.type })) })
            : undefined
        }
        onAgain={() => start({ ...lastCfg.current, items: lastCfg.current.items })}
        onSetup={() => setPhase("setup")}
      />
    );
  }

  return (
    <div className="space-y-5 pb-28">
      <div>
        <h1 className="text-2xl font-semibold">ตั้งค่าการทดสอบ</h1>
        <p className="text-muted text-sm">เลือก preset หรือปรับเองด้านล่าง</p>
      </div>

      {cfg.keys?.length ? (
        <div className="card p-3 flex items-center gap-3 border-shu/40 bg-shu/5">
          <span className="mincho text-2xl text-shu">組</span>
          <div className="text-sm">
            <b>{props.setInfo?.label ?? "ชุดที่เลือก"}</b>
            <span className="text-muted"> · {cfg.keys.length} รายการ · ใช้ตัวกรองด้านล่างร่วมกันได้</span>
          </div>
          <button className="ml-auto text-sm text-muted underline" onClick={() => set({ keys: undefined })}>
            ไม่จำกัดชุด
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              setActivePreset(p.id);
              setCfg((c) => ({ ...c, ...p.cfg }));
            }}
            className={`card p-3 text-left transition ${activePreset === p.id ? "ring-2 ring-shu" : "hover:-translate-y-0.5"}`}
          >
            <div className="font-semibold text-sm">{p.label}</div>
            <div className="text-xs text-muted">{p.desc}</div>
          </button>
        ))}
      </div>

      <div className="card p-5 space-y-5">
        <Field label="จำนวนข้อ">
          <div className="flex flex-wrap gap-2 items-center">
            {[10, 20, 30, 50].map((n) => (
              <Chip key={n} on={cfg.count === n} onClick={() => set({ count: n })}>
                {n}
              </Chip>
            ))}
            <Chip on={cfg.count === 0} onClick={() => set({ count: 0 })}>
              ทั้งหมด
            </Chip>
            <input
              type="number"
              min={1}
              placeholder="กำหนดเอง"
              className="input !w-28 !py-1"
              value={[0, 10, 20, 30, 50].includes(cfg.count) ? "" : cfg.count}
              onChange={(e) => set({ count: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
        </Field>

        <Field label="แบบคำถาม">
          <div className="flex flex-wrap gap-2">
            {ALL_TYPES.map((t) => (
              <Chip
                key={t}
                on={cfg.types.includes(t)}
                onClick={() =>
                  set({ types: cfg.types.includes(t) ? cfg.types.filter((x) => x !== t) : [...cfg.types, t] })
                }
              >
                {QTYPE_LABEL[t]}
                <span className="opacity-60 text-xs">
                  {t === "meaning" ? "漢→意味" : t === "reading" ? "漢字読み" : t === "writing" ? "かな→漢字" : t === "vocab" ? "語→意味" : "意味+読み ต้องถูกทั้งคู่"}
                </span>
              </Chip>
            ))}
          </div>
        </Field>

        {cfg.types.some(isWordType) && (
          <Field label="ชนิดคำ (โจทย์คำศัพท์ · ไม่เลือก = ทั้งหมด)">
            <div className="flex flex-wrap gap-2">
              {POS_ORDER.map((c) => (
                <Chip
                  key={c}
                  on={!!cfg.pos?.includes(c)}
                  onClick={() => {
                    const cur = cfg.pos ?? [];
                    set({ pos: cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c] });
                  }}
                >
                  {POS_CLASS_LABEL[c]}
                </Chip>
              ))}
            </div>
          </Field>
        )}

        <div className="grid sm:grid-cols-2 gap-5">
          <Field label="ระดับ">
            <div className="flex flex-wrap gap-2">
              {([5, 4, 0] as const).map((lv) => (
                <Chip
                  key={lv}
                  on={cfg.levels.includes(lv)}
                  onClick={() =>
                    set({ levels: cfg.levels.includes(lv) ? cfg.levels.filter((x) => x !== lv) : [...cfg.levels, lv] })
                  }
                >
                  {lv === 0 ? "คันจินอก N5–N4" : LEVEL_GROUP_LABEL[lv]}
                  {lv === 0 && <span className="opacity-60 text-xs">{KANJI_EXTRA.length}</span>}
                </Chip>
              ))}
            </div>
            {cfg.levels.includes(0) && (
              <p className="text-xs text-muted mt-1.5">คันจินอกลิสต์ถามผ่านคำศัพท์ N5–N4 ที่มีตัวนั้น (ใช้กับโจทย์คันจิเท่านั้น)</p>
            )}
          </Field>
          <Field label="หมวดหมู่ (ไม่เลือก = ทั้งหมด)">
            {props.tags.length === 0 ? (
              <Link href="/tags" className="text-sm text-ai underline">
                สร้างหมวดหมู่
              </Link>
            ) : (
              <div className="flex flex-wrap gap-2">
                {props.tags.map((t) => (
                  <Chip
                    key={t.id}
                    on={cfg.tagIds.includes(t.id)}
                    onClick={() =>
                      set({
                        tagIds: cfg.tagIds.includes(t.id) ? cfg.tagIds.filter((x) => x !== t.id) : [...cfg.tagIds, t.id],
                      })
                    }
                  >
                    <i className="w-2 h-2 rounded-full" style={{ background: t.color }} />
                    {t.name}
                  </Chip>
                ))}
              </div>
            )}
          </Field>
        </div>

        <Field label="กรองตามความแม่นยำ">
          <div className="flex gap-2 mb-3">
            <Chip on={cfg.metric === "strength"} onClick={() => set({ metric: "strength" })}>
              ความจำตอนนี้ <span className="opacity-60 text-xs max-sm:hidden">(ลดตามเวลา)</span>
            </Chip>
            <Chip on={cfg.metric === "accuracy"} onClick={() => set({ metric: "accuracy" })}>
              Accuracy <span className="opacity-60 text-xs max-sm:hidden">(10 ครั้งล่าสุด)</span>
            </Chip>
          </div>
          <RangePicker min={cfg.min} max={cfg.max} onChange={(min, max) => set({ min, max })} />
          <div className="flex flex-wrap gap-4 mt-3 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={cfg.includeSeen} onChange={(e) => set({ includeSeen: e.target.checked })} />
              ตัวที่เคยทำ (อยู่ในช่วง)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={cfg.includeNew} onChange={(e) => set({ includeNew: e.target.checked })} />
              ตัวที่ยังไม่เคยทำ
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={cfg.weighted} onChange={(e) => set({ weighted: e.target.checked })} />
              ถ่วงน้ำหนัก (ตัวที่อ่อนออกบ่อยกว่า)
            </label>
          </div>
        </Field>

        <Field label="วิธีตอบ">
          <div className="flex flex-wrap gap-2">
            <Chip on={(cfg.answerMode ?? "choice") === "choice"} onClick={() => setAnswerMode("choice")}>
              เลือกตอบ 4 ข้อ
            </Chip>
            <Chip on={cfg.answerMode === "self"} onClick={() => setAnswerMode("self")}>
              แฟลชการ์ด <span className="opacity-60 text-xs">เปิดเฉลย → จำได้ / จำไม่ได้</span>
            </Chip>
          </div>
          {cfg.answerMode === "self" && (
            <p className="text-xs text-muted mt-1.5">นึกคำตอบในใจก่อน แล้วกดเปิดเฉลย ตอบตัวเองตามจริง — «จำไม่ได้» นับเป็นผิด</p>
          )}
        </Field>

        <Field label="คำอ่าน (ฮิรางานะ) กำกับในโจทย์">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["none", "ไม่แสดง"],
                ["hard", "เฉพาะคำที่มีคันจิเกิน N4"],
                ["all", "แสดงทุกข้อ"],
              ] as const
            ).map(([f, label]) => (
              <Chip key={f} on={(cfg.furigana ?? "hard") === f} onClick={() => setFurigana(f)}>
                {label}
              </Chip>
            ))}
          </div>
          <p className="text-xs text-muted mt-1.5">
            ใช้กับโจทย์คำศัพท์ และโจทย์ความหมายคันจิ (แสดงเสียง on/kun) · โจทย์คำอ่านไม่แสดงเพราะเป็นคำตอบ
          </p>
        </Field>
      </div>

      {error && <p className="text-shu">{error}</p>}

      <div className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom))] md:bottom-0 inset-x-0 z-10 bg-paper/95 backdrop-blur border-t border-line">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center gap-3">
          <div className="text-sm">
            <span className="text-muted">ตรงเงื่อนไข</span> <b>{pool.length}</b>
            <span className="text-muted"> · จะถาม </span>
            <b>{willAsk}</b> <span className="text-muted">ข้อ</span>
          </div>
          <button
            className="btn btn-shu ml-auto px-8"
            disabled={willAsk === 0 || phase === "loading"}
            onClick={() => start({ ...cfg, items: undefined })}
          >
            {phase === "loading" ? "กำลังเตรียม…" : "เริ่มทดสอบ"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="label mb-2">{label}</p>
      {children}
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="chip" data-on={on} onClick={onClick}>
      {children}
    </button>
  );
}

function RangePicker({ min, max, onChange }: { min: number; max: number; onChange: (min: number, max: number) => void }) {
  return (
    <div className="space-y-2">
      <div className="relative h-3 rounded-full overflow-hidden" style={{ background: "linear-gradient(90deg,#c63f28,#d6a034 50%,#5b8746 80%,#427846)" }}>
        <div className="absolute inset-y-0 left-0 bg-paper/80" style={{ width: `${min}%` }} />
        <div className="absolute inset-y-0 right-0 bg-paper/80" style={{ width: `${100 - max}%` }} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <label className="text-sm">
          <span className="text-muted">ตั้งแต่</span> <b>{min}%</b>
          <input
            type="range"
            min={0}
            max={100}
            value={min}
            className="w-full"
            onChange={(e) => onChange(Math.min(Number(e.target.value), max), max)}
          />
        </label>
        <label className="text-sm">
          <span className="text-muted">ถึง</span> <b>{max}%</b>
          <input
            type="range"
            min={0}
            max={100}
            value={max}
            className="w-full"
            onChange={(e) => onChange(min, Math.max(Number(e.target.value), min))}
          />
        </label>
      </div>
    </div>
  );
}

/** 4 choices; before reveal the picked one is outlined, after reveal right = green, wrong pick = red */
function OptionGrid({
  options,
  answer,
  chosen,
  revealed,
  wide,
  onPick,
}: {
  options: { label: string; sub?: string }[];
  answer: number;
  chosen: number | null;
  revealed: boolean;
  wide: boolean;
  onPick: (idx: number) => void;
}) {
  return (
    <div className={`grid gap-2 ${wide ? "grid-cols-1" : "grid-cols-2"}`}>
      {options.map((o, idx) => {
        const state = revealed
          ? idx === answer
            ? "right"
            : idx === chosen
              ? "wrong"
              : "dim"
          : idx === chosen
            ? "picked"
            : chosen !== null
              ? "locked"
              : "idle";
        return (
          <button
            key={idx}
            onClick={() => onPick(idx)}
            disabled={chosen !== null}
            className={`relative rounded-xl border px-4 py-2.5 sm:py-3 text-left transition ${
              state === "idle"
                ? "border-line bg-card hover:border-ai hover:bg-ai/5"
                : state === "picked"
                  ? "border-ai bg-ai/10"
                  : state === "right"
                    ? "border-matcha bg-matcha/15"
                    : state === "wrong"
                      ? "border-shu bg-shu/10"
                      : "border-line opacity-50"
            }`}
          >
            <span className="absolute top-1.5 right-2.5 text-[10px] text-muted">{idx + 1}</span>
            <span className={wide ? "font-medium" : "mincho text-xl"}>{o.label}</span>
            {o.sub && <span className={`block text-xs text-muted ${revealed ? "max-sm:hidden" : ""}`}>{o.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}

const PROMPT_TITLE: Record<QType, string> = {
  meaning: "คันจินี้มีความหมายว่า?",
  reading: "คำที่ขีดเส้นใต้อ่านว่า?",
  writing: "คำนี้เขียนด้วยคันจิอย่างไร?",
  vocab: "คำนี้แปลว่า?",
  both: "แปลว่า? และอ่านว่า?",
};

function Player({
  session,
  furigana,
  self,
  onDone,
  onQuit,
}: {
  session: { id: number; questions: Question[] };
  furigana: Furigana;
  /** flashcard mode: no choices, reveal then grade yourself */
  self: boolean;
  onDone: (r: Result[]) => void;
  onQuit: (r: Result[]) => void;
}) {
  const { questions } = session;
  const [i, setI] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [chosen2, setChosen2] = useState<number | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const pending = useRef<Promise<unknown>[]>([]);
  const q = questions[i];
  const [shown, setShown] = useState(false); // flashcard mode: answer revealed
  const answered = self ? shown : chosen !== null && (!q.part2 || chosen2 !== null);

  const record = useCallback(
    (c1: number, c2: number | null, selfGrade?: boolean) => {
      const correct = selfGrade ?? (c1 === q.answer && (!q.part2 || c2 === q.part2.answer));
      const entry: Result = { q, chosen: c1, chosen2: c2 ?? undefined, correct };
      setResults((r) => [...r, entry]);
      const p = fetch("/api/answer", {
        method: "POST",
        body: JSON.stringify({
          sessionId: session.id,
          char: q.char,
          track: q.track,
          qtype: q.type,
          wordId: q.wordId,
          correct,
        }),
      })
        .then((r) => r.json())
        .then((d) => {
          entry.stat = d.stat;
          setResults((r) => [...r]);
        })
        .catch(() => {});
      pending.current.push(p);
      return entry;
    },
    [q, session.id],
  );

  /** part 1 = meaning (or the only part), part 2 = reading; the answer is checked once every part is picked */
  const choose = useCallback(
    (idx: number, part: 1 | 2 = 1) => {
      if (answered) return;
      if (part === 1) {
        if (chosen !== null && !q.part2) return;
        setChosen(idx);
        if (!q.part2) record(idx, null);
        else if (chosen2 !== null) record(idx, chosen2);
      } else {
        setChosen2(idx);
        if (chosen !== null) record(chosen, idx);
      }
    },
    [answered, chosen, chosen2, q.part2, record],
  );

  const next = useCallback(
    async (latest?: Result[]) => {
      if (!answered) return;
      if (i + 1 >= questions.length) {
        await Promise.all(pending.current);
        onDone(latest ?? results);
        return;
      }
      setI(i + 1);
      setChosen(null);
      setChosen2(null);
      setShown(false);
    },
    [answered, i, questions.length, onDone, results],
  );

  /** flashcard mode: "จำได้" / "จำไม่ได้" records the answer and moves on */
  const grade = useCallback(
    (ok: boolean) => {
      if (!self || !shown || results[i]) return;
      const entry = record(-1, null, ok);
      next([...results, entry]);
    },
    [self, shown, results, i, record, next],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (self) {
        if (!shown && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          setShown(true);
        } else if (shown && (e.key === "1" || e.key === "ArrowLeft")) grade(false);
        else if (shown && (e.key === "2" || e.key === "ArrowRight")) grade(true);
        return;
      }
      if (e.key >= "1" && e.key <= "4") {
        // two-part questions: the first key picks the meaning, the next one the reading
        const part = q.part2 && chosen !== null ? 2 : 1;
        choose(Number(e.key) - 1, part);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        void next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [self, shown, grade, choose, next, q.part2, chosen]);

  useEffect(() => {
    document.body.classList.add("quiz-playing");
    return () => document.body.classList.remove("quiz-playing");
  }, []);

  const isRight = answered && results[i]?.correct === true;
  const stat = results[i]?.stat;
  const score = results.filter((r) => r.correct).length;

  return (
    <div className={`max-w-xl mx-auto ${answered || self ? "max-sm:pb-20" : ""}`}>
      <div className="flex items-center gap-3 mb-3 sm:mb-4">
        <button onClick={() => onQuit(results)} className="text-muted hover:text-ink text-sm">
          ✕ จบ
        </button>
        <div className="flex-1 h-2 rounded-full bg-line overflow-hidden">
          <div className="h-full bg-ai transition-all" style={{ width: `${((i + (answered ? 1 : 0)) / questions.length) * 100}%` }} />
        </div>
        <span className="text-sm tabular-nums text-muted">
          {i + 1}/{questions.length} · <span className="text-matcha">{score}</span>
        </span>
      </div>

      <div key={i} className={`card p-4 sm:p-6 pop ${answered && !isRight && !self ? "shake" : ""}`}>
        <div className="flex justify-between items-center mb-2">
          <span className="text-xs px-2 py-0.5 rounded-full bg-ai/10 text-ai font-medium">{QTYPE_LABEL[q.type]}</span>
          <span className="text-sm text-muted">{PROMPT_TITLE[q.type]}</span>
        </div>
        <div
          className={`grid place-items-center transition-all sm:py-6 sm:min-h-40 ${
            answered ? "max-sm:py-1 max-sm:min-h-16" : "py-4 min-h-32"
          }`}
        >
          <Prompt q={q} compact={answered} furigana={furigana} />
        </div>

        {self && !shown && (
          <button onClick={() => setShown(true)} className="btn btn-primary w-full py-3 max-sm:hidden">
            เปิดเฉลย <span className="opacity-50 text-xs">Space</span>
          </button>
        )}
        {!self && q.part2 && <p className="label mb-1.5">ความหมาย {chosen !== null && !answered && <span className="text-ai">✓ เลือกแล้ว</span>}</p>}
        {!self && (
          <OptionGrid
            options={q.options}
            answer={q.answer}
            chosen={chosen}
            revealed={answered}
            wide={q.type === "meaning" || isWordType(q.type)}
            onPick={(idx) => choose(idx, 1)}
          />
        )}
        {!self && q.part2 && (
          <>
            <p className="label mt-3 mb-1.5">คำอ่าน {chosen2 !== null && !answered && <span className="text-ai">✓ เลือกแล้ว</span>}</p>
            <OptionGrid
              options={q.part2.options}
              answer={q.part2.answer}
              chosen={chosen2}
              revealed={answered}
              wide={false}
              onPick={(idx) => choose(idx, 2)}
            />
          </>
        )}

        {answered && (
          <div className="mt-3 pt-3 sm:mt-5 sm:pt-4 border-t border-line pop">
            {self ? (
              <p className="mb-2 flex flex-wrap items-baseline gap-x-2">
                <span className="label">เฉลย</span>
                <span className={q.type === "meaning" || isWordType(q.type) ? "text-lg font-semibold" : "mincho text-2xl"}>
                  {q.options[q.answer].label}
                </span>
                {q.part2 && <span className="mincho text-2xl">【{q.part2.options[q.part2.answer].label}】</span>}
              </p>
            ) : (
            <p className={`font-semibold mb-2 ${isRight ? "text-matcha" : "text-shu"}`}>
              {isRight
                ? "正解！ ถูกต้อง"
                : q.part2
                  ? `ไม่ถูก — ${chosen === q.answer ? "ความหมาย ✓" : "ความหมาย ✕"} · ${chosen2 === q.part2.answer ? "คำอ่าน ✓" : "คำอ่าน ✕"}`
                  : "ไม่ถูก — คำตอบคือ " + q.options[q.answer].label}
            </p>
            )}
            {isWordType(q.type) ? (
              <div className="text-sm space-y-0.5">
                <p>
                  <Link href={`/vocab?q=${encodeURIComponent(q.explain.word!)}`} target="_blank" className="mincho text-3xl hover:text-shu mr-2">
                    {q.explain.word}
                  </Link>
                  {q.explain.reading && <span className="jp text-muted">【{q.explain.reading}】</span>}
                  <span className="text-xs text-muted ml-2">N{q.explain.level}</span>
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <b>{q.explain.th}</b>
                  <PosChips p={q.explain.pos} size="xs" />
                </div>
                {q.explain.glossTh && <SensesTh senses={q.explain.glossTh} />}
                {q.explain.gloss && <p className="text-[11px] text-muted/80 truncate max-sm:hidden">{q.explain.gloss}</p>}
                {q.explain.others && <OtherKanji others={q.explain.others} />}
                {q.explain.note && <p className="text-xs bg-kin/10 text-ink rounded px-2 py-1 mt-1">📝 {q.explain.note}</p>}
                {stat && <p className="text-xs text-muted max-sm:hidden">ความจำจะลดครึ่งใน {fmtDays(stat.halfLife)}</p>}
              </div>
            ) : (
            <div className="flex gap-4 items-start">
              <Link href={`/kanji/${encodeURIComponent(q.char)}`} target="_blank" className="mincho text-5xl leading-none hover:text-shu">
                {q.char}
              </Link>
              <div className="text-sm space-y-0.5 min-w-0">
                <p>
                  <b>{q.explain.th}</b> <span className="text-muted">· {q.explain.en}</span>
                  {q.explain.lvLabel && <LvTag lv={q.explain.lvLabel} />}
                </p>
                {q.explain.ety && <EtyLine ety={q.explain.ety} />}
                {q.explain.examples && q.explain.examples.length > 0 && (
                  <ul className="pt-0.5 space-y-0.5">
                    {q.explain.examples.map((ex, n) => (
                      <li key={ex.w} className={`flex gap-1.5 items-baseline min-w-0 ${n >= (q.explain.ety ? 1 : 2) ? "max-sm:hidden" : ""}`}>
                        <span className="mincho text-base shrink-0">
                          {[...ex.w].map((c, ci) => (
                            <span key={ci} className={c === q.char ? "text-shu" : ""}>
                              {c}
                            </span>
                          ))}
                        </span>
                        <span className="jp text-xs text-muted shrink-0">{ex.r}</span>
                        <span className="text-xs truncate">{ex.th}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {q.explain.word && (
                  <p>
                    <span className="jp">
                      {q.explain.word}【{q.explain.reading}】
                    </span>
                    {q.explain.wordTh && <span className="ml-1">= {q.explain.wordTh}</span>}
                  </p>
                )}
                {q.explain.pos && <PosChips p={q.explain.pos} size="xs" />}
                {q.explain.glossTh && <SensesTh senses={q.explain.glossTh} />}
                {q.explain.gloss && !q.explain.wordTh && !q.explain.glossTh && <p className="text-muted text-xs truncate">{q.explain.gloss}</p>}
                {q.explain.others && <OtherKanji others={q.explain.others} />}
                {q.explain.note && <p className="text-xs bg-kin/10 text-ink rounded px-2 py-1 mt-1">📝 {q.explain.note}</p>}
                {stat && (
                  <p className="text-xs text-muted max-sm:hidden">
                    {q.track === "meaning" ? "ความหมาย" : "คำอ่าน"}: ความจำจะลดครึ่งใน {fmtDays(stat.halfLife)}
                  </p>
                )}
              </div>
            </div>
            )}
            {self ? (
              <div className="grid grid-cols-2 gap-2 mt-4 max-sm:hidden">
                <button onClick={() => grade(false)} className="btn btn-shu w-full">
                  จำไม่ได้ <span className="opacity-60 text-xs">1</span>
                </button>
                <button onClick={() => grade(true)} className="btn w-full bg-matcha text-white hover:opacity-90">
                  จำได้ <span className="opacity-60 text-xs">2</span>
                </button>
              </div>
            ) : (
              <button onClick={() => void next()} className="btn btn-primary w-full mt-4 max-sm:hidden">
                {i + 1 >= questions.length ? "ดูผล" : "ถัดไป"} <span className="opacity-50 text-xs">Enter</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* phones: fixed bar. Must live OUTSIDE the animated card — a transformed ancestor
          would make `position: fixed` relative to the card for the length of the animation. */}
      {(answered || self) && (
        <div
          key={self ? `${i}-${shown}` : i}
          className="sm:hidden fixed inset-x-0 bottom-0 z-30 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] bg-paper/90 backdrop-blur border-t border-line slide-up"
        >
          {!self ? (
            <button onClick={() => void next()} className="btn btn-primary w-full py-3.5">
              {i + 1 >= questions.length ? "ดูผล" : "ถัดไป"}
            </button>
          ) : !shown ? (
            <button onClick={() => setShown(true)} className="btn btn-primary w-full py-3.5">
              เปิดเฉลย
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => grade(false)} className="btn btn-shu w-full py-3.5">
                จำไม่ได้
              </button>
              <button onClick={() => grade(true)} className="btn w-full py-3.5 bg-matcha text-white">
                จำได้
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Prompt({ q, compact, furigana }: { q: Question; compact: boolean; furigana: Furigana }) {
  // on phones the prompt shrinks after answering so the explanation fits without scrolling
  if (q.type === "meaning") {
    const showReading = furigana === "all" && q.promptReading;
    return (
      <span className="flex flex-col items-center gap-1">
        <span className={`mincho leading-none sm:text-8xl ${compact ? "max-sm:text-5xl" : "text-7xl"}`}>{q.prompt}</span>
        {showReading && <span className="jp text-sm text-muted">{q.promptReading}</span>}
      </span>
    );
  }
  if (isWordType(q.type)) {
    const len = [...q.prompt].length;
    const showReading = q.promptReading && (furigana === "all" || (furigana === "hard" && q.hard));
    return (
      <span className="flex flex-col items-center">
        {showReading && (
          <span className={`jp text-muted leading-tight ${compact ? "max-sm:text-xs" : "text-sm"} sm:text-base`}>
            {q.promptReading}
          </span>
        )}
        <span
          className={`mincho leading-tight text-center break-all ${
            compact ? "max-sm:text-4xl" : len <= 4 ? "max-sm:text-6xl" : len <= 7 ? "max-sm:text-5xl" : "max-sm:text-4xl"
          } ${len <= 4 ? "sm:text-6xl" : len <= 7 ? "sm:text-5xl" : "sm:text-4xl"}`}
        >
          {q.prompt}
        </span>
      </span>
    );
  }
  if (q.type === "writing") {
    return (
      <span
        className={`jp tracking-wide underline decoration-2 underline-offset-8 decoration-ink/60 sm:text-4xl ${
          compact ? "max-sm:text-2xl" : "text-4xl"
        }`}
      >
        {q.prompt}
      </span>
    );
  }
  const chars = [...q.prompt];
  return (
    <span className={`mincho leading-none sm:text-6xl ${compact ? "max-sm:text-4xl" : "text-6xl"}`}>
      {chars.map((c, idx) => (
        <span
          key={idx}
          className={q.highlight.includes(idx) ? "underline decoration-shu decoration-[3px] underline-offset-[10px]" : ""}
        >
          {c}
        </span>
      ))}
    </span>
  );
}

function ResultView({
  results,
  onRetryWrong,
  onAgain,
  onSetup,
}: {
  results: Result[];
  onRetryWrong?: () => void;
  onAgain: () => void;
  onSetup: () => void;
}) {
  const right = results.filter((r) => r.correct).length;
  const p = results.length ? right / results.length : 0;
  const byType = ALL_TYPES.map((t) => {
    const rs = results.filter((r) => r.q.type === t);
    return { t, n: rs.length, c: rs.filter((r) => r.correct).length };
  }).filter((x) => x.n);

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="card p-6 text-center pop">
        <p className="label">ผลการทดสอบ</p>
        <p className="text-6xl font-semibold mt-2" style={{ color: strengthColor(p) }}>
          {right}
          <span className="text-2xl text-muted">/{results.length}</span>
        </p>
        <p className="text-muted">{Math.round(p * 100)}%</p>
        <div className="flex justify-center gap-4 mt-3 text-sm">
          {byType.map((x) => (
            <span key={x.t}>
              {QTYPE_LABEL[x.t]} <b>{x.c}</b>/{x.n}
            </span>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row gap-2 mt-6">
          {onRetryWrong && (
            <button onClick={onRetryWrong} className="btn btn-shu flex-1">
              ทำใหม่เฉพาะข้อผิด ({results.length - right})
            </button>
          )}
          <button onClick={onAgain} className="btn btn-primary flex-1">
            ชุดใหม่ ตั้งค่าเดิม
          </button>
          <button onClick={onSetup} className="btn btn-ghost flex-1">
            ตั้งค่าใหม่
          </button>
        </div>
      </div>

      <div className="card divide-y divide-line">
        {results.map((r, idx) => (
          <Link
            key={idx}
            href={
              isWordType(r.q.type)
                ? `/vocab?q=${encodeURIComponent(r.q.explain.word!)}`
                : `/kanji/${encodeURIComponent(r.q.char)}`
            }
            className="flex items-center gap-3 px-4 py-2.5 hover:bg-ink/[0.03]"
          >
            <span className={`w-5 text-center ${r.correct ? "text-matcha" : "text-shu"}`}>{r.correct ? "○" : "✕"}</span>
            <span className="mincho text-2xl w-10 truncate">{isWordType(r.q.type) ? r.q.explain.word : r.q.char}</span>
            <span className="text-xs px-1.5 py-0.5 rounded bg-ink/5 text-muted shrink-0">{QTYPE_LABEL[r.q.type]}</span>
            <span className="text-sm truncate flex-1">
              {r.q.type === "both"
                ? `${r.q.explain.th}【${r.q.explain.reading}】`
                : r.q.type === "meaning" || r.q.type === "vocab"
                ? r.q.explain.th
                : `${r.q.explain.word}【${r.q.explain.reading}】`}
            </span>
            {!r.correct && r.chosen < 0 && <span className="text-xs text-shu shrink-0">จำไม่ได้</span>}
            {!r.correct && r.chosen >= 0 && (
              <span className="text-xs text-shu truncate max-w-28">
                ตอบ {r.q.options[r.chosen].label}
                {r.q.part2 && r.chosen2 !== undefined && ` · ${r.q.part2.options[r.chosen2].label}`}
              </span>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}

/** marks a kanji beyond the N5/N4 list */
function LvTag({ lv }: { lv: string }) {
  return <span className="ml-1.5 text-[10px] px-1.5 py-px rounded bg-kin/15 text-kin align-middle whitespace-nowrap">{lv} · นอกลิสต์</span>;
}

/** one line of components: = 女 ผู้หญิง + 市 ตลาด·เสียง (meaning part red, sound part blue) */
function PartsLine({ parts }: { parts: { c: string; th: string; role: string }[] }) {
  if (!parts.length) return null;
  return (
    <span>
      <span className="text-muted">= </span>
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && <span className="text-muted"> + </span>}
          <span className={`mincho text-sm ${p.role === "S" ? "text-shu" : p.role === "P" ? "text-ai" : ""}`}>{p.c}</span>
          <span className="text-muted"> {p.th}</span>
          {p.role === "P" && <span className="text-ai text-[10px]">·เสียง</span>}
        </span>
      ))}
    </span>
  );
}

/** the word's kanji: meaning, components, mnemonic and (bigger screens) the real origin */
function OtherKanji({ others }: { others: NonNullable<Question["explain"]["others"]> }) {
  // long words on a phone: two columns of kanji + meaning only
  const many = others.length >= 3;
  return (
    <ul
      className={`pt-1 mt-1 border-t border-dashed border-line ${
        many ? "max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-3 max-sm:gap-y-1 sm:space-y-1.5" : "space-y-1.5"
      }`}
    >
      {others.map((o) => (
        <li key={o.c} className="flex gap-2 items-start min-w-0">
          {o.th ? (
            <Link href={`/kanji/${encodeURIComponent(o.c)}`} target="_blank" className="mincho text-xl leading-none hover:text-shu shrink-0 pt-0.5">
              {o.c}
            </Link>
          ) : (
            <span className="mincho text-xl leading-none shrink-0 pt-0.5">{o.c}</span>
          )}
          {o.th ? (
            <div className="text-xs min-w-0 space-y-px">
              <p>
                <b>{o.th}</b> <span className="text-muted max-sm:hidden">· {o.en}</span>
                {o.lv && <LvTag lv={o.lv} />}
                {o.ety && <span className="jp text-[10px] text-muted ml-1.5 max-sm:hidden">{o.ety.type}</span>}
              </p>
              {o.ety && (
                <div className={many ? "max-sm:hidden" : ""}>
                  {o.ety.parts.length > 0 && (
                    <p>
                      <PartsLine parts={o.ety.parts} />
                    </p>
                  )}
                  <p className="text-muted">
                    <span className="text-kin font-semibold">ช่วยจำ</span> {o.ety.mnemo}
                  </p>
                  <p className="text-muted max-sm:hidden">
                    <span className="text-ai font-semibold">ที่มา</span> {o.ety.origin}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <span className="text-xs text-muted">ไม่มีข้อมูล</span>
          )}
        </li>
      ))}
      {!many && others.some((o) => o.ety) && (
        <li className="sm:hidden">
          <details className="text-xs text-muted">
            <summary className="cursor-pointer">ที่มาจริงของแต่ละตัว</summary>
            {others.map(
              (o) =>
                o.ety && (
                  <p key={o.c}>
                    <span className="mincho text-ink">{o.c}</span> <span className="jp">{o.ety.type}</span> · {o.ety.origin}
                  </p>
                ),
            )}
          </details>
        </li>
      )}
    </ul>
  );
}

/** every Thai sense of the word: ① … ② … */
function SensesTh({ senses }: { senses: string[] }) {
  const n = "①②③④⑤⑥";
  return (
    <p className="text-xs">
      {senses.map((t, i) => (
        <span key={i} className="mr-2 inline-block">
          <span className="text-muted">{n[i] ?? `${i + 1}.`}</span> {t}
        </span>
      ))}
    </p>
  );
}

function EtyLine({ ety }: { ety: NonNullable<Question["explain"]["ety"]> }) {
  return (
    <div className="space-y-0.5 pt-0.5">
      {ety.parts.length > 0 && (
        <p className="text-xs">
          <PartsLine parts={ety.parts} />
        </p>
      )}
      <p className="text-xs bg-kin/10 rounded px-2 py-1">
        <span className="font-semibold text-kin mr-1">ช่วยจำ</span>
        {ety.mnemo}
      </p>
      <p className="text-xs text-muted max-sm:hidden">
        <span className="font-semibold text-ai mr-1">ที่มา</span>
        <span className="jp">{ety.type}</span> · {ety.origin}
      </p>
      <details className="sm:hidden text-xs text-muted">
        <summary className="cursor-pointer">ที่มาจริง</summary>
        <span className="jp">{ety.type}</span> · {ety.origin}
      </details>
    </div>
  );
}
