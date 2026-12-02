import { requestNow } from "@/lib/time";
import Link from "next/link";
import { KANJI, VOCAB, vocabKey } from "@/lib/data";
import { status, strength, TRACKS, STATUS_LABEL, type Status, type Track } from "@/lib/memory";
import { snapshot } from "@/lib/repo";
import { userId } from "@/lib/session";
import { setProgress, SET_KIND_LABEL } from "@/lib/sets";
import { STATUS_COLOR, strengthColor, fmtDate } from "@/lib/ui";

const TRACK_LABEL: Record<Track, string> = { meaning: "คันจิ · ความหมาย", reading: "คันจิ · คำอ่าน", vocab: "คำศัพท์" };
const ORDER: Status[] = ["mastered", "learning", "due", "new"];

function startOfTodayBkk(now: number) {
  const offset = 7 * 3600_000;
  return Math.floor((now + offset) / 86_400_000) * 86_400_000 - offset;
}

export default async function Dashboard() {
  const now = requestNow();
  const uid = await userId();
  const { stats, sessions, today, sets } = await snapshot(uid, { sessions: true, todaySince: startOfTodayBkk(now) });

  const ALL: Track[] = [...TRACKS, "vocab"];
  const counts = Object.fromEntries(
    ALL.map((t) => [t, { new: 0, due: 0, learning: 0, mastered: 0 } as Record<Status, number>]),
  ) as Record<Track, Record<Status, number>>;
  for (const k of KANJI) for (const t of TRACKS) counts[t][status(stats[k.char]?.[t], now)]++;
  for (const w of VOCAB) counts.vocab[status(stats[vocabKey(w)]?.vocab, now)]++;
  const totalOf = (t: Track) => (t === "vocab" ? VOCAB.length : KANJI.length);

  const dueTotal = counts.meaning.due + counts.reading.due;
  const newTotal = counts.meaning.new + counts.reading.new;

  const examDate = new Date(`${process.env.EXAM_DATE || "2026-12-06"}T09:00:00+07:00`).getTime();
  const daysLeft = Math.ceil((examDate - now) / 86_400_000);

  const weak = KANJI.filter((k) =>
    TRACKS.some((t) => {
      const s = strength(stats[k.char]?.[t], now);
      return s !== null && s < 0.3;
    }),
  ).length;

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-3">
        <div className="card p-5 md:col-span-2 relative overflow-hidden">
          <div className="absolute -right-4 -top-6 mincho text-[9rem] leading-none text-shu/10 select-none">試験</div>
          <p className="label">JLPT N4</p>
          <p className="text-3xl font-semibold mt-1">
            {daysLeft > 0 ? (
              <>
                อีก <span className="text-shu">{daysLeft}</span> วัน
              </>
            ) : daysLeft === 0 ? (
              "วันนี้สอบ! がんばって"
            ) : (
              "สอบผ่านไปแล้ว"
            )}
          </p>
          <p className="text-muted text-sm mt-1">
            วันนี้ทำไป {today.n} ข้อ
            {today.n > 0 && <> · ถูก {Math.round((today.c / today.n) * 100)}%</>}
          </p>
          <div className="mt-5 relative space-y-2">
            <div className="flex flex-wrap gap-2 items-center">
              <span className="label w-16">คันจิ</span>
              <Link href="/quiz?preset=due&types=meaning,reading" className="btn btn-shu !py-1.5">
                ทวน <span className="opacity-80">({dueTotal})</span>
              </Link>
              <Link href="/quiz?preset=new&types=meaning,reading" className="btn btn-primary !py-1.5">
                ตัวใหม่ <span className="opacity-70">({newTotal})</span>
              </Link>
              <Link href="/quiz?preset=weak&types=meaning,reading" className="btn btn-ghost !py-1.5">
                จุดอ่อน <span className="text-muted">({weak})</span>
              </Link>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <span className="label w-16">คำศัพท์</span>
              <Link href="/quiz?preset=due&types=vocab" className="btn btn-shu !py-1.5">
                ทวน <span className="opacity-80">({counts.vocab.due})</span>
              </Link>
              <Link href="/quiz?preset=new&types=vocab" className="btn btn-primary !py-1.5">
                คำใหม่ <span className="opacity-70">({counts.vocab.new})</span>
              </Link>
              <Link href="/quiz?preset=mix&types=both" className="btn btn-ghost !py-1.5">
                ความหมาย+อ่าน
              </Link>
              <Link href="/vocab" className="btn btn-ghost !py-1.5">
                รายการคำศัพท์
              </Link>
            </div>
          </div>
        </div>

        <div className="card p-5 space-y-4">
          {ALL.map((t) => (
            <div key={t}>
              <div className="flex justify-between text-sm mb-1.5">
                <span className="font-medium">{TRACK_LABEL[t]}</span>
                <span className="text-muted">
                  จำได้ดี {counts[t].mastered}/{totalOf(t)}
                </span>
              </div>
              <div className="flex h-3 rounded-full overflow-hidden bg-line">
                {ORDER.map((s) => (
                  <div
                    key={s}
                    style={{ width: `${(counts[t][s] / totalOf(t)) * 100}%`, background: STATUS_COLOR[s] }}
                    title={`${STATUS_LABEL[s]} ${counts[t][s]}`}
                  />
                ))}
              </div>
              <div className="flex gap-3 mt-1.5 text-xs text-muted flex-wrap">
                {ORDER.map((s) => (
                  <span key={s} className="flex items-center gap-1">
                    <i className="w-2 h-2 rounded-full inline-block" style={{ background: STATUS_COLOR[s] }} />
                    {STATUS_LABEL[s]} {counts[t][s]}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid sm:grid-cols-2 gap-4">
        {(["kanji", "vocab"] as const).map((kind) => {
          const data = sets[kind];
          if (!data) {
            return (
              <Link key={kind} href={`/sets?kind=${kind}`} className="card p-5 hover:-translate-y-0.5 transition">
                <p className="label">ชุดท่องจำ · {SET_KIND_LABEL[kind]}</p>
                <p className="font-semibold mt-1">ยังไม่ได้แบ่งชุด</p>
                <p className="text-sm text-muted">สุ่มแบ่งเป็นชุดเล็กๆ ที่คงเดิมตลอด แล้วท่องทีละชุด →</p>
              </Link>
            );
          }
          const prog = data.groups.map((g) => setProgress(g, kind, stats, now));
          const cur = prog.findIndex((p) => !p.done);
          const doneCount = prog.filter((p) => p.done).length;
          const p = cur >= 0 ? prog[cur] : null;
          return (
            <div key={kind} className="card p-5">
              <p className="label">
                ชุดท่องจำ · {SET_KIND_LABEL[kind]} · ครบแล้ว {doneCount}/{data.groups.length} ชุด
              </p>
              {p ? (
                <>
                  <p className="font-semibold mt-1">
                    กำลังเรียนชุดที่ {cur + 1}{" "}
                    <span className="text-sm text-muted font-normal">
                      จำได้ดี {p.counts.mastered}/{p.total}
                      {p.counts.due > 0 && ` · ต้องทวน ${p.counts.due}`}
                    </span>
                  </p>
                  <div className="flex h-2 rounded-full overflow-hidden bg-line mt-2">
                    {ORDER.map((s) => (
                      <div key={s} style={{ width: `${(p.counts[s] / p.total) * 100}%`, background: STATUS_COLOR[s] }} />
                    ))}
                  </div>
                  <div className="flex gap-2 mt-3">
                    <Link href={`/sets?kind=${kind}&open=${cur + 1}`} className="btn btn-ghost !py-1.5 flex-1 text-sm">
                      ดูรายการ
                    </Link>
                    <Link href={`/quiz?set=${kind}-${cur + 1}&go=1`} className="btn btn-shu !py-1.5 flex-1 text-sm">
                      ทดสอบชุดนี้
                    </Link>
                  </div>
                </>
              ) : (
                <p className="font-semibold mt-1 text-matcha">จำได้ครบทุกชุดแล้ว 🎉</p>
              )}
            </div>
          );
        })}
      </section>

      <section className="card p-5">
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="font-semibold">แผนที่ความจำ</h2>
          <span className="text-xs text-muted">คันจิ: ครึ่งบน = ความหมาย · ครึ่งล่าง = คำอ่าน</span>
        </div>
        {[5, 4].map((lv) => (
          <div key={lv} className="mb-4 last:mb-0">
            <p className="label mb-2">N{lv}</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(2.4rem,1fr))] gap-1">
              {KANJI.filter((k) => k.level === lv).map((k) => {
                const m = strength(stats[k.char]?.meaning, now);
                const r = strength(stats[k.char]?.reading, now);
                return (
                  <Link
                    key={k.char}
                    href={`/kanji/${encodeURIComponent(k.char)}`}
                    className="relative aspect-square rounded-md overflow-hidden grid place-items-center hover:scale-110 transition"
                    title={`${k.char} ${k.th}`}
                  >
                    <span className="absolute inset-x-0 top-0 h-1/2" style={{ background: strengthColor(m) }} />
                    <span className="absolute inset-x-0 bottom-0 h-1/2" style={{ background: strengthColor(r) }} />
                    <span
                      className="relative jp text-lg font-medium"
                      style={{ color: m === null && r === null ? "#6b6157" : "#fff", textShadow: "0 1px 2px rgba(0,0,0,.25)" }}
                    >
                      {k.char}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <section className="card p-5">
        <h2 className="font-semibold mb-3">ประวัติล่าสุด</h2>
        {sessions.length === 0 ? (
          <p className="text-muted text-sm">ยังไม่มี — เริ่มทดสอบครั้งแรกได้เลย</p>
        ) : (
          <ul className="divide-y divide-line">
            {sessions.map((s) => {
              const p = s.answered ? s.correct / s.answered : 0;
              return (
                <li key={s.id} className="py-2.5 flex items-center gap-3 text-sm">
                  <span className="text-muted w-32 shrink-0">{fmtDate(Number(s.started_at))}</span>
                  <div className="flex-1 h-2 rounded-full bg-line overflow-hidden">
                    <div className="h-full" style={{ width: `${p * 100}%`, background: strengthColor(p) }} />
                  </div>
                  <span className="w-20 text-right tabular-nums">
                    {s.correct}/{s.answered}
                    {s.answered < s.total && <span className="text-muted"> ·{s.total}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
