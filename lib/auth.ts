import "server-only";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { sql, type User } from "./db";
import { readSession } from "./session";

export const BCRYPT_ROUNDS = 10;

export async function hashSecret(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifySecret(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * ログイン中のユーザーを返す。
 * 在籍停止・パスワード変更後の旧セッションはここで無効になる。
 */
export async function getCurrentUser(): Promise<User | null> {
  const session = await readSession();
  if (!session) return null;

  const rows = (await sql`
    SELECT id, name, login_id, role, display_order, is_active,
           (password_hash IS NOT NULL) AS has_password,
           in_lunch, in_dinner, session_version
    FROM users
    WHERE id = ${session.uid}
  `) as (User & { session_version: number })[];

  const user = rows[0];
  if (!user) return null;
  if (!user.is_active) return null;
  if (user.session_version !== session.sv) return null;
  return user;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/shift");
  return user;
}

export async function writeAuditLog(params: {
  actorUserId: string;
  action: string;
  targetUserId?: string | null;
  detail?: unknown;
}): Promise<void> {
  try {
    await sql`
      INSERT INTO audit_logs (actor_user_id, action, target_user_id, detail)
      VALUES (${params.actorUserId}, ${params.action}, ${params.targetUserId ?? null},
              ${JSON.stringify(params.detail ?? {})}::jsonb)
    `;
  } catch (e) {
    console.error("audit log failed", e);
  }
}
