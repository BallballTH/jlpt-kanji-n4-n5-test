import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, verifyToken } from "./auth";

/** id of the logged-in user (the proxy already sent anyone else to /login) */
export const userId = cache(async (): Promise<number> => {
  const uid = await verifyToken((await cookies()).get(COOKIE)?.value);
  if (!uid) redirect("/login");
  return uid;
});

/** for route handlers: null instead of a redirect */
export async function userIdOrNull(): Promise<number | null> {
  return verifyToken((await cookies()).get(COOKIE)?.value);
}
