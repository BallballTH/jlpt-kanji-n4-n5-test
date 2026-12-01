"use client";

import { useActionState } from "react";
import { changePassword, renameAccount } from "@/app/actions";

function Msg({ m }: { m: string | null }) {
  if (!m) return null;
  const ok = m.startsWith("ok:");
  return <p className={`text-sm ${ok ? "text-matcha" : "text-shu"}`}>{ok ? m.slice(3) : m}</p>;
}

export function AccountForms({ username }: { username: string }) {
  const [nameMsg, nameAction, namePending] = useActionState(renameAccount, null);
  const [pwMsg, pwAction, pwPending] = useActionState(changePassword, null);
  return (
    <>
      <form action={nameAction} className="card p-5 space-y-3">
        <h2 className="font-semibold">ชื่อผู้ใช้</h2>
        <input name="username" defaultValue={username} autoCapitalize="none" className="input" />
        <Msg m={nameMsg} />
        <button className="btn btn-ghost" disabled={namePending}>
          {namePending ? "กำลังบันทึก…" : "เปลี่ยนชื่อ"}
        </button>
      </form>
      <form action={pwAction} className="card p-5 space-y-3">
        <h2 className="font-semibold">เปลี่ยนรหัสผ่าน</h2>
        <input name="old" type="password" placeholder="รหัสผ่านเดิม" autoComplete="current-password" className="input" />
        <input name="password" type="password" placeholder="รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)" autoComplete="new-password" className="input" />
        <input name="password2" type="password" placeholder="ยืนยันรหัสผ่านใหม่" autoComplete="new-password" className="input" />
        <Msg m={pwMsg} />
        <button className="btn btn-ghost" disabled={pwPending}>
          {pwPending ? "กำลังบันทึก…" : "เปลี่ยนรหัสผ่าน"}
        </button>
      </form>
    </>
  );
}
