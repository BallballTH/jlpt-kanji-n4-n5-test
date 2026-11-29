"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { saveNote, toggleTag } from "@/app/actions";
import type { Tag } from "@/lib/repo";

export function NoteEditor({
  char,
  defaultTh,
  meaningTh,
  note,
}: {
  char: string;
  defaultTh: string;
  meaningTh: string | null;
  note: string | null;
}) {
  const [th, setTh] = useState(meaningTh ?? defaultTh);
  const [nt, setNt] = useState(note ?? "");
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const dirty = th !== (meaningTh ?? defaultTh) || nt !== (note ?? "");

  return (
    <div className="space-y-2">
      <div>
        <p className="label mb-1">ความหมายภาษาไทย {meaningTh && <span className="text-kin">(แก้แล้ว)</span>}</p>
        <input className="input" value={th} onChange={(e) => (setTh(e.target.value), setSaved(false))} />
      </div>
      <div>
        <p className="label mb-1">โน้ต / วิธีจำ</p>
        <textarea
          className="input min-h-16"
          placeholder="เช่น 休 = คน (亻) พิงต้นไม้ (木) = พักผ่อน"
          value={nt}
          onChange={(e) => (setNt(e.target.value), setSaved(false))}
        />
      </div>
      <div className="flex items-center gap-3">
        <button
          className="btn btn-primary !py-1.5"
          disabled={!dirty || pending}
          onClick={() =>
            start(async () => {
              await saveNote(char, th, nt);
              setSaved(true);
            })
          }
        >
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
        {meaningTh && (
          <button className="text-sm text-muted underline" onClick={() => (setTh(defaultTh), setSaved(false))}>
            ใช้ความหมายเริ่มต้น
          </button>
        )}
        {saved && !dirty && <span className="text-sm text-matcha">บันทึกแล้ว ✓</span>}
      </div>
    </div>
  );
}

export function TagToggles({ char, tags, active }: { char: string; tags: Tag[]; active: number[] }) {
  const [on, setOn] = useState(new Set(active));
  const [, start] = useTransition();
  if (!tags.length) {
    return (
      <Link href="/tags" className="text-sm text-ai underline">
        สร้างหมวดหมู่
      </Link>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {tags.map((t) => {
        const isOn = on.has(t.id);
        return (
          <button
            key={t.id}
            className="chip"
            data-on={isOn}
            style={isOn ? { background: t.color, borderColor: t.color } : undefined}
            onClick={() => {
              const s = new Set(on);
              if (isOn) s.delete(t.id);
              else s.add(t.id);
              setOn(s);
              start(() => toggleTag(char, t.id, !isOn));
            }}
          >
            {!isOn && <i className="w-2 h-2 rounded-full" style={{ background: t.color }} />}
            {t.name}
          </button>
        );
      })}
    </div>
  );
}
