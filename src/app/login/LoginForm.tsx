"use client";

import { useActionState, useState } from "react";
import { login, signup } from "../actions";

export function LoginForm({ claim }: { claim: boolean }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  // controlled fields: React resets uncontrolled forms after an action, which would wipe them on an error
  const [f, setF] = useState({ username: "", password: "", password2: "", code: "" });
  const bind = (k: keyof typeof f) => ({
    name: k,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value })),
  });
  const [loginError, loginAction, loginPending] = useActionState(login, null);
  const [signupError, signupAction, signupPending] = useActionState(signup, null);

  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="card w-full max-w-sm p-8 pop">
        <div className="mincho text-6xl text-center text-shu mb-2">漢字</div>
        <h1 className="text-center font-semibold text-lg mb-5">Kanji Memory</h1>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-ink/5 mb-5 text-sm">
          {(["login", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`py-1.5 rounded-lg transition ${mode === m ? "bg-card shadow-sm font-medium" : "text-muted"}`}
            >
              {m === "login" ? "เข้าสู่ระบบ" : "สร้างบัญชี"}
            </button>
          ))}
        </div>

        {mode === "login" ? (
          <form action={loginAction} key="login">
            {claim && (
              <p className="text-xs text-muted bg-kin/10 border border-kin/30 rounded-lg p-2.5 mb-4 leading-relaxed">
                ครั้งแรกหลังอัปเดต: ตั้งชื่อผู้ใช้ที่ต้องการ แล้วใส่<b>รหัสผ่านเดิม</b> — ความคืบหน้าทั้งหมดที่มีอยู่จะเป็นของบัญชีนี้
              </p>
            )}
            <label className="label" htmlFor="username">
              ชื่อผู้ใช้
            </label>
            <input id="username" {...bind("username")} autoComplete="username" autoCapitalize="none" autoFocus className="input mt-1 mb-3" />
            <label className="label" htmlFor="password">
              รหัสผ่าน
            </label>
            <input id="password" {...bind("password")} type="password" autoComplete="current-password" className="input mt-1 mb-4" />
            {loginError && <p className="text-shu text-sm mb-3">{loginError}</p>}
            <button className="btn btn-primary w-full" disabled={loginPending}>
              {loginPending ? "กำลังเข้า…" : "เข้าสู่ระบบ"}
            </button>
          </form>
        ) : (
          <form action={signupAction} key="signup">
            <label className="label" htmlFor="su-username">
              ชื่อผู้ใช้
            </label>
            <input id="su-username" {...bind("username")} autoComplete="username" autoCapitalize="none" className="input mt-1 mb-3" />
            <label className="label" htmlFor="su-password">
              รหัสผ่าน (อย่างน้อย 6 ตัว)
            </label>
            <input id="su-password" {...bind("password")} type="password" autoComplete="new-password" className="input mt-1 mb-3" />
            <label className="label" htmlFor="su-password2">
              ยืนยันรหัสผ่าน
            </label>
            <input id="su-password2" {...bind("password2")} type="password" autoComplete="new-password" className="input mt-1 mb-3" />
            <label className="label" htmlFor="su-code">
              รหัสเชิญ
            </label>
            <input id="su-code" {...bind("code")} autoComplete="off" className="input mt-1 mb-1" />
            <p className="text-xs text-muted mb-4">ขอรหัสเชิญจากเจ้าของเว็บ · บัญชีใหม่เริ่มจากศูนย์</p>
            {signupError && <p className="text-shu text-sm mb-3">{signupError}</p>}
            <button className="btn btn-primary w-full" disabled={signupPending}>
              {signupPending ? "กำลังสร้าง…" : "สร้างบัญชี"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
