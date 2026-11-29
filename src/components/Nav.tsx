"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "หน้าแรก", icon: "家", mobile: true },
  { href: "/quiz", label: "ทดสอบ", icon: "試", mobile: true },
  { href: "/sets", label: "ชุด", icon: "組", mobile: true },
  { href: "/kanji", label: "คันจิ", icon: "字", mobile: true },
  { href: "/vocab", label: "คำศัพท์", icon: "語", mobile: true },
  // on phones categories are reached from the "ชุด" page
  { href: "/tags", label: "หมวดหมู่", icon: "類", mobile: false },
];

export function Nav({ variant }: { variant: "top" | "bottom" }) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const activeMobile = (href: string) => active(href) || (href === "/sets" && path.startsWith("/tags"));

  if (variant === "top") {
    return (
      <nav className="hidden md:flex items-center gap-1">
        {ITEMS.map((it) => (
          <Link
            key={it.href}
            href={it.href}
            className={`px-3 py-1.5 rounded-lg text-sm transition ${
              active(it.href) ? "bg-ink text-card" : "text-muted hover:text-ink hover:bg-ink/5"
            }`}
          >
            {it.label}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav className="bottom-nav md:hidden fixed bottom-0 inset-x-0 z-20 bg-card/95 backdrop-blur border-t border-line pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-5">
        {ITEMS.filter((it) => it.mobile).map((it) => (
          <Link
            key={it.href}
            href={it.href}
            className={`h-14 flex flex-col items-center justify-center text-xs ${activeMobile(it.href) ? "text-shu" : "text-muted"}`}
          >
            <span className="mincho text-xl leading-tight">{it.icon}</span>
            {it.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
