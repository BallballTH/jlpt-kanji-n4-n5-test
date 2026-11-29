"use client";

import { useActionState } from "react";
import { login } from "../actions";

export default function LoginPage() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <form action={action} className="card w-full max-w-sm p-8 pop">
        <div className="mincho text-6xl text-center text-shu mb-2">漢字</div>
        <h1 className="text-center font-semibold text-lg mb-6">Kanji Memory</h1>
        <label className="label" htmlFor="password">
          รหัสผ่าน
        </label>
        <input id="password" name="password" type="password" autoFocus className="input mt-1 mb-4" />
        {error && <p className="text-shu text-sm mb-3">{error}</p>}
        <button className="btn btn-primary w-full" disabled={pending}>
          {pending ? "กำลังเข้า…" : "เข้าสู่ระบบ"}
        </button>
      </form>
    </main>
  );
}
