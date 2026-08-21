"use server";

import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { verifySecret } from "@/lib/auth";
import { createSession } from "@/lib/session";

export type LoginState = { error?: string };

const GENERIC = "名前またはパスワードが正しくありません。";
const MAX_ATTEMPTS = 5;

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const loginId = String(formData.get("login_id") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!loginId) return { error: "名前を選んでください。" };
  if (!password) return { error: "パスワードを入力してください。" };

  const rows = (await sql`
    SELECT id, name, role, password_hash, is_active, session_version, failed_attempts, locked_until
    FROM users WHERE login_id = ${loginId}
  `) as {
    id: string;
    name: string;
    role: "staff" | "admin";
    password_hash: string | null;
    is_active: boolean;
    session_version: number;
    failed_attempts: number;
    locked_until: string | null;
  }[];

  const user = rows[0];
  if (!user || !user.is_active) return { error: GENERIC };

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    return { error: "ログインの失敗が続いたため、一時的にロックされています。15分ほど待ってからお試しください。" };
  }

  if (!user.password_hash) {
    return { error: "まだパスワードが設定されていません。下の「はじめての方（初回登録）」から設定してください。" };
  }

  const ok = await verifySecret(password, user.password_hash);
  if (!ok) {
    const attempts = user.failed_attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await sql`UPDATE users SET failed_attempts = 0, locked_until = now() + interval '15 minutes' WHERE id = ${user.id}`;
      return { error: "5回続けて失敗したため、15分間ログインできません。" };
    }
    await sql`UPDATE users SET failed_attempts = ${attempts} WHERE id = ${user.id}`;
    return { error: GENERIC };
  }

  await sql`UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ${user.id}`;
  await createSession({ uid: user.id, role: user.role, sv: user.session_version });
  redirect(user.role === "admin" ? "/admin" : "/shift");
}
