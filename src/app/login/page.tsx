import { ownerExists } from "@/lib/users";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  // before the owner account exists, APP_PASSWORD claims the existing progress
  const claim = !(await ownerExists());
  return <LoginForm claim={claim} />;
}
