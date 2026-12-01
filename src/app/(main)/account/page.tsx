import { redirect } from "next/navigation";
import { userId } from "@/lib/session";
import { getUser } from "@/lib/users";
import { logout } from "../../actions";
import { AccountForms } from "@/components/AccountForms";

export default async function AccountPage() {
  const user = await getUser(await userId());
  if (!user) redirect("/login");
  const since = new Date(Number(user.created_at)).toLocaleDateString("th-TH", { dateStyle: "medium" });
  return (
    <div className="max-w-md mx-auto space-y-5">
      <div className="card p-5 flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-ink text-card grid place-items-center text-2xl font-semibold uppercase">
          {[...user.username][0]}
        </div>
        <div className="min-w-0">
          <div className="text-lg font-semibold truncate">{user.username}</div>
          <div className="text-sm text-muted">สร้างเมื่อ {since}</div>
        </div>
        <form action={logout} className="ml-auto shrink-0">
          <button className="btn btn-ghost text-sm whitespace-nowrap">ออกจากระบบ</button>
        </form>
      </div>
      <AccountForms username={user.username} />
      <p className="text-xs text-muted text-center">
        ความคืบหน้า หมวดหมู่ โน้ต และชุดฝึก แยกกันในแต่ละบัญชี
      </p>
    </div>
  );
}
