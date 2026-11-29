import Link from "next/link";
import { Nav } from "@/components/Nav";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen pb-24 md:pb-10">
      <header className="sticky top-0 z-20 bg-paper/85 backdrop-blur border-b border-line">
        <div className="mx-auto max-w-5xl px-4 h-14 flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <span className="mincho text-2xl text-shu leading-none">漢</span>
            <span className="font-semibold">Kanji Memory</span>
          </Link>
          <Nav variant="top" />
          <form action={logout} className="ml-auto">
            <button className="text-sm text-muted hover:text-ink">ออกจากระบบ</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      <Nav variant="bottom" />
    </div>
  );
}
