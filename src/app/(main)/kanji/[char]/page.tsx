import { requestNow } from "@/lib/time";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ALL_WORDS_BY_KANJI, KANJI_ALL, KANJI_MAP, WORD_MAP, glossTh } from "@/lib/data";
import { isCore, levelLabel } from "@/lib/kanji-data";
import { accuracy, dueAt, status, strength, STATUS_LABEL, TRACKS, type Track } from "@/lib/memory";
import { snapshot } from "@/lib/repo";
import { userId } from "@/lib/session";
import { QTYPE_LABEL, type QType } from "@/lib/pool";
import { STATUS_COLOR, fmtDate, fmtDays, pct, strengthColor } from "@/lib/ui";
import { NoteEditor, TagToggles } from "@/components/KanjiDetailClient";
import { posShort } from "@/lib/pos";
import { KanjiOrigin } from "@/components/KanjiParts";

const TRACK_LABEL: Record<Track, string> = { meaning: "ความหมาย", reading: "คำอ่าน", vocab: "คำศัพท์" };

export default async function KanjiDetail({ params }: { params: Promise<{ char: string }> }) {
  const { char: raw } = await params;
  const char = decodeURIComponent(raw);
  const k = KANJI_MAP.get(char);
  if (!k) notFound();

  const now = requestNow();
  const uid = await userId();
  const { stats, notes, tags, kanjiTags, attempts } = await snapshot(uid, { attemptsFor: char });
  const note = notes[char] ?? null;
  const st = stats[char] ?? {};
  const words = ALL_WORDS_BY_KANJI.get(char) ?? [];
  const idx = KANJI_ALL.indexOf(k);
  const prev = KANJI_ALL[idx - 1];
  const next = KANJI_ALL[idx + 1];

  return (
    <div className="space-y-4">
      <div className="flex justify-between text-sm">
        <Link href="/kanji" className="text-muted hover:text-ink">
          ← คันจิทั้งหมด
        </Link>
        <div className="flex gap-3">
          {prev && (
            <Link href={`/kanji/${encodeURIComponent(prev.char)}`} className="text-muted hover:text-ink">
              ‹ {prev.char}
            </Link>
          )}
          {next && (
            <Link href={`/kanji/${encodeURIComponent(next.char)}`} className="text-muted hover:text-ink">
              {next.char} ›
            </Link>
          )}
        </div>
      </div>

      <section className="card p-6 grid md:grid-cols-[auto_1fr] gap-6">
        <div className="text-center">
          <div className="mincho text-[8rem] leading-none">{k.char}</div>
          <div className="text-sm text-muted mt-2">
            {levelLabel(k.level)} · {k.strokes} ขีด{k.grade && k.grade <= 6 ? ` · ป.${k.grade}` : ""}
          </div>
          {!isCore(k) && (
            <p className="text-xs text-kin bg-kin/10 rounded-lg px-2 py-1 mt-2 max-w-[12rem] mx-auto">
              นอกลิสต์คันจิ N5–N4 · มีในคำศัพท์ N5–N4
            </p>
          )}
          <Link href={`/quiz?char=${encodeURIComponent(k.char)}`} className="btn btn-shu mt-4 w-full">
            ทดสอบตัวนี้
          </Link>
        </div>
        <div className="space-y-4 min-w-0">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="label">音読み on</p>
              <p className="jp text-lg">{k.on.join("、") || "—"}</p>
            </div>
            <div>
              <p className="label">訓読み kun</p>
              <p className="jp text-lg">{k.kun.join("、") || "—"}</p>
            </div>
          </div>
          <div>
            <p className="label">English</p>
            <p>
              <b>{k.en}</b> <span className="text-muted text-sm">· {k.meaningsEn.join(", ")}</span>
            </p>
          </div>
          <NoteEditor char={k.char} defaultTh={k.th} meaningTh={note?.meaning_th ?? null} note={note?.note ?? null} />
          <div>
            <p className="label mb-1.5">หมวดหมู่</p>
            <TagToggles char={k.char} tags={tags} active={kanjiTags[k.char] ?? []} />
          </div>
        </div>
      </section>

      <KanjiOrigin char={k.char} />

      <section className="grid md:grid-cols-2 gap-4">
        {TRACKS.map((t) => {
          const s = st[t];
          const str = strength(s, now);
          const due = dueAt(s);
          const stt = status(s, now);
          return (
            <div key={t} className="card p-5">
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-semibold">{TRACK_LABEL[t]}</h3>
                <span className="text-xs px-2 py-0.5 rounded-full text-white" style={{ background: STATUS_COLOR[stt] }}>
                  {STATUS_LABEL[stt]}
                </span>
              </div>
              <div className="flex items-end gap-4">
                <div>
                  <p className="label">ความจำตอนนี้</p>
                  <p className="text-4xl font-semibold" style={{ color: strengthColor(str) }}>
                    {pct(str)}
                  </p>
                </div>
                <div className="text-sm space-y-0.5 pb-1">
                  <p>
                    <span className="text-muted">Accuracy:</span> {pct(accuracy(s))}{" "}
                    <span className="text-muted text-xs">({s?.recent.length ?? 0} ครั้งล่าสุด)</span>
                  </p>
                  <p>
                    <span className="text-muted">Half-life:</span> {s ? fmtDays(s.halfLife) : "—"}
                  </p>
                  <p>
                    <span className="text-muted">ต้องทวน:</span>{" "}
                    {!s ? "—" : due && due > now ? `อีก ${fmtDays((due - now) / 86_400_000)}` : "ตอนนี้"}
                  </p>
                </div>
              </div>
              {s && (
                <div className="flex gap-1 mt-3">
                  {s.recent.map((v, i) => (
                    <i key={i} className="flex-1 h-2 rounded-sm" style={{ background: v ? "var(--matcha)" : "var(--shu)" }} />
                  ))}
                </div>
              )}
              <p className="text-xs text-muted mt-2">ทำทั้งหมด {s?.attempts ?? 0} ครั้ง · ถูก {s?.correct ?? 0}</p>
            </div>
          );
        })}
      </section>

      <section className="card p-5">
        <h3 className="font-semibold mb-1">คำศัพท์ที่มีตัวนี้ ({words.length})</h3>
        <p className="text-xs text-muted mb-2">
          {isCore(k)
            ? "คำที่มีเครื่องหมาย * มีคันจิเกิน N4 จึงไม่ใช้ถามคำอ่าน/表記"
            : "ตัวนี้อยู่นอกลิสต์ จึงถามคำอ่าน/表記 ผ่านคำศัพท์ N5–N4 เหล่านี้"}
        </p>
        <ul className="divide-y divide-line">
          {words.map((w) => (
            <li key={w.id} className="py-2 flex items-baseline gap-3 flex-wrap">
              <span className="mincho text-xl">
                {[...w.w].map((c, i) => (
                  <span key={i} className={c === k.char ? "text-shu" : ""}>
                    {c}
                  </span>
                ))}
              </span>
              {isCore(k) && !w.q && <span className="text-muted">*</span>}
              <span className="jp text-muted">{[w.r, ...(w.ra ?? [])].join("・")}</span>
              <span className="text-xs px-1.5 rounded bg-ink/5 text-muted">{w.lv ? `N${w.lv}` : "common"}</span>
              {w.p && <span className="jp text-[11px] text-ai">{posShort(w.p)}</span>}
              <span className="text-sm truncate basis-full sm:basis-auto sm:flex-1">
                {glossTh(w).length > 1 ? (
                  <b className="font-medium mr-2">{glossTh(w).join(" / ")}</b>
                ) : (
                  w.th && <b className="font-medium mr-2">{w.th}</b>
                )}
                <span className="text-muted text-xs">{w.g}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-5">
        <h3 className="font-semibold mb-3">ประวัติการตอบ</h3>
        {attempts.length === 0 ? (
          <p className="text-sm text-muted">ยังไม่เคยทำ</p>
        ) : (
          <ul className="text-sm divide-y divide-line">
            {attempts.map((a) => {
              const w = a.word_id !== null ? WORD_MAP.get(Number(a.word_id)) : null;
              return (
                <li key={a.id} className="py-1.5 flex gap-3">
                  <span className={Number(a.correct) ? "text-matcha" : "text-shu"}>{Number(a.correct) ? "○" : "✕"}</span>
                  <span className="text-muted w-28 shrink-0">{fmtDate(Number(a.answered_at))}</span>
                  <span>{QTYPE_LABEL[a.qtype as QType] ?? a.qtype}</span>
                  {w && <span className="jp text-muted">{w.w}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
