"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KANJI_ALL } from "@/lib/kanji-data";
import type { Tag } from "@/lib/repo";
import { TAG_COLORS } from "@/lib/ui";
import { addToTag, createTag, deleteTag, removeFromTag, updateTag } from "@/app/actions";

const ORDER = new Map(KANJI_ALL.map((k, i) => [k.char, i]));

export function TagManager({ tags, members }: { tags: Tag[]; members: Record<number, string[]> }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [color, setColor] = useState(TAG_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const create = () =>
    start(async () => {
      const err = await createTag(name, color);
      if (err) setError(err);
      else {
        setName("");
        setError(null);
        setColor(TAG_COLORS[(tags.length + 1) % TAG_COLORS.length]);
      }
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">หมวดหมู่</h1>
        <p className="text-muted text-sm">จัดกลุ่มคันจิเอง เช่น ตามบทเรียน หรือ &ldquo;ตัวที่ชอบสับสน&rdquo; แล้วเลือกตอนทดสอบได้</p>
      </div>

      <div className="card p-4 flex flex-wrap gap-2 items-center">
        <input
          className="input flex-1 min-w-48"
          placeholder="ชื่อหมวดหมู่ใหม่ เช่น บทที่ 12, ตัวที่สับสน"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && name.trim() && create()}
        />
        <ColorPicker value={color} onChange={setColor} />
        <button className="btn btn-primary" disabled={!name.trim() || pending} onClick={create}>
          + สร้าง
        </button>
        {error && <p className="text-shu text-sm w-full">{error}</p>}
      </div>

      {tags.length === 0 && <p className="text-muted text-sm">ยังไม่มีหมวดหมู่</p>}

      <div className="space-y-3">
        {tags.map((t) => (
          <TagCard key={t.id} tag={t} chars={(members[t.id] ?? []).sort((a, b) => ORDER.get(a)! - ORDER.get(b)!)} />
        ))}
      </div>
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex gap-1">
      {TAG_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={`w-6 h-6 rounded-full transition ${value === c ? "ring-2 ring-offset-2 ring-ink" : ""}`}
          style={{ background: c }}
          aria-label={c}
        />
      ))}
    </div>
  );
}

function TagCard({ tag, chars }: { tag: Tag; chars: string[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  const [paste, setPaste] = useState("");
  const [pending, start] = useTransition();

  const act = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      router.refresh();
    });

  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 flex-wrap">
        {editing ? (
          <>
            <input className="input !w-48 !py-1" value={name} onChange={(e) => setName(e.target.value)} />
            <ColorPicker value={color} onChange={setColor} />
            <button
              className="btn btn-primary !py-1"
              onClick={() => act(async () => (await updateTag(tag.id, name, color), setEditing(false)))}
            >
              บันทึก
            </button>
            <button
              className="btn btn-ghost !py-1 text-shu"
              onClick={() => confirm(`ลบหมวดหมู่ "${tag.name}"? (คะแนนคันจิไม่หาย)`) && act(() => deleteTag(tag.id))}
            >
              ลบ
            </button>
          </>
        ) : (
          <>
            <i className="w-3 h-3 rounded-full" style={{ background: tag.color }} />
            <h3 className="font-semibold">{tag.name}</h3>
            <span className="text-sm text-muted">{chars.length} ตัว</span>
            <div className="ml-auto flex gap-2 text-sm">
              <Link href={`/quiz?tag=${tag.id}`} className="btn btn-shu !py-1">
                ทดสอบหมวดนี้
              </Link>
              <Link href={`/kanji?tag=${tag.id}`} className="btn btn-ghost !py-1">
                ดู
              </Link>
              <button className="btn btn-ghost !py-1" onClick={() => setEditing(true)}>
                แก้ไข
              </button>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-1 mt-3">
        {chars.map((c) => (
          <button
            key={c}
            title="คลิกเพื่อเอาออก"
            onClick={() => act(() => removeFromTag(tag.id, c))}
            className="mincho text-xl w-9 h-9 rounded-lg border border-line hover:border-shu hover:text-shu hover:line-through transition"
          >
            {c}
          </button>
        ))}
        {chars.length === 0 && <span className="text-sm text-muted">ยังไม่มีคันจิ — วางตัวอักษรด้านล่าง หรือเลือกจากหน้าคันจิ</span>}
      </div>

      <div className="flex gap-2 mt-3">
        <input
          className="input jp !py-1.5"
          placeholder="วางคันจิที่ต้องการเพิ่ม เช่น 会社員 → เพิ่ม 会 社 員"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && paste && act(async () => (await addToTag(tag.id, paste), setPaste("")))}
        />
        <button
          className="btn btn-ghost !py-1.5 shrink-0"
          disabled={!paste || pending}
          onClick={() => act(async () => (await addToTag(tag.id, paste), setPaste("")))}
        >
          เพิ่ม
        </button>
      </div>
    </div>
  );
}
