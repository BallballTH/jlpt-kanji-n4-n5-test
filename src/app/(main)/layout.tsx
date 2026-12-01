import Link from "next/link";
import { Nav } from "@/components/Nav";
import { userId } from "@/lib/session";
import { getUser } from "@/lib/users";

export const dynamic = "force-dynamic";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser(await userId());
  const name = user?.username ?? "บัญชี";
  return (
    <div className="min-h-screen pb-24 md:pb-10">
      <header className="sticky top-0 z-20 bg-paper/85 backdrop-blur border-b border-line">
        <div className="mx-auto max-w-5xl px-4 h-14 flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <span className="mincho text-2xl text-shu leading-none">漢</span>
            <span className="font-semibold">Kanji Memory</span>
          </Link>
          <Nav variant="top" />
          <Link
            href="/account"
            title="บัญชี"
            className="ml-auto flex items-center gap-2 rounded-full border border-line pl-1 pr-3 py-1 text-sm text-muted hover:text-ink hover:bg-ink/5 transition max-w-[45%]"
          >
            <span className="w-6 h-6 shrink-0 rounded-full bg-ink text-card grid place-items-center text-xs font-semibold uppercase">
              {[...name][0]}
            </span>
            <span className="truncate">{name}</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      <Nav variant="bottom" />
    </div>
  );
}
