import "server-only";
import { randomBytes, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { query, run } from "./db";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export type User = { id: number; username: string; created_at: number };

export const USERNAME_RE = /^[\p{L}\p{N}_.-]{2,24}$/u;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [algo, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const got = await scrypt(pw, Buffer.from(salt, "hex"), 32);
  const want = Buffer.from(hash, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

type Row = User & { pw_hash: string };

export async function findUser(username: string): Promise<Row | null> {
  const rows = await query<Row>("SELECT * FROM users WHERE username = ?", [username.trim()]);
  return rows[0] ?? null;
}

export async function getUser(id: number): Promise<User | null> {
  const rows = await query<User>("SELECT id, username, created_at FROM users WHERE id = ?", [id]);
  return rows[0] ? { ...rows[0], id: Number(rows[0].id) } : null;
}

export async function ownerExists(): Promise<boolean> {
  const rows = await query<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE id = 1");
  return Number(rows[0]?.n) > 0;
}

export async function checkLogin(username: string, pw: string): Promise<number | null> {
  const u = await findUser(username);
  if (!u) return null;
  return (await verifyPassword(pw, u.pw_hash)) ? Number(u.id) : null;
}

/**
 * Create an account. id 1 is reserved for the owner, who inherits the progress from the
 * single-account version; everyone else starts empty.
 */
export async function createUser(username: string, pw: string, owner = false): Promise<number> {
  const hash = await hashPassword(pw);
  const now = Date.now();
  if (owner) {
    await run("INSERT INTO users (id, username, pw_hash, created_at) VALUES (1, ?, ?, ?)", [username.trim(), hash, now]);
    return 1;
  }
  const rs = await run(
    `INSERT INTO users (id, username, pw_hash, created_at)
     VALUES ((SELECT MAX(COALESCE(MAX(id), 1), 1) + 1 FROM users), ?, ?, ?)`,
    [username.trim(), hash, now],
  );
  return Number(rs.lastInsertRowid);
}

export async function changePassword(id: number, oldPw: string, newPw: string): Promise<boolean> {
  const rows = await query<Row>("SELECT * FROM users WHERE id = ?", [id]);
  if (!rows[0] || !(await verifyPassword(oldPw, rows[0].pw_hash))) return false;
  await run("UPDATE users SET pw_hash = ? WHERE id = ?", [await hashPassword(newPw), id]);
  return true;
}

export async function renameUser(id: number, username: string) {
  await run("UPDATE users SET username = ? WHERE id = ?", [username.trim(), id]);
}

export async function listUsers(): Promise<User[]> {
  return query<User>("SELECT id, username, created_at FROM users ORDER BY id");
}
