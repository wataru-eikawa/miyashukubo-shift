"use server";

import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { hashSecret, verifySecret } from "@/lib/auth";
import { createSession } from "@/lib/session";

export type SetupState = { error?: string };

const MIN_PASSWORD_LENGTH = 6;

export async function setupAction(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const loginId = String(formData.get("login_id") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("password_confirm") ?? "");

  if (!loginId) return { error: "名前を選んでください。" };
  if (!code) return { error: "登録コードを入力してください。" };
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `パスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください。` };
  }
  if (password !== confirm) return { error: "パスワード（確認）が一致しません。" };

  const users = (await sql`
    SELECT id, role, is_active, session_version, failed_attempts, locked_until
    FROM users WHERE login_id = ${loginId}
  `) as {
    id: string;
    role: "staff" | "admin";
    is_active: boolean;
    session_version: number;
    failed_attempts: number;
    locked_until: string | null;
  }[];

  const user = users[0];
  const generic = "登録コードが正しくないか、有効期限が切れています。店長に確認してください。";
  if (!user || !user.is_active) return { error: generic };

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    return { error: "入力の失敗が続いたため、一時的にロックされています。15分ほど待ってからお試しください。" };
  }

  const tokens = (await sql`
    SELECT id, token_hash FROM registration_tokens
    WHERE user_id = ${user.id} AND used_at IS NULL AND expires_at > now()
    ORDER BY created_at DESC
  `) as { id: string; token_hash: string }[];

  let matched: string | null = null;
  for (const token of tokens) {
    if (await verifySecret(code, token.token_hash)) {
      matched = token.id;
      break;
    }
  }

  if (!matched) {
    const attempts = user.failed_attempts + 1;
    if (attempts >= 5) {
      await sql`UPDATE users SET failed_attempts = 0, locked_until = now() + interval '15 minutes' WHERE id = ${user.id}`;
      return { error: "5回続けて失敗したため、15分間登録できません。" };
    }
    await sql`UPDATE users SET failed_attempts = ${attempts} WHERE id = ${user.id}`;
    return { error: generic };
  }

  const passwordHash = await hashSecret(password);

  // 使用済みにし、同じ人の未使用コードもすべて無効化する
  await sql`UPDATE registration_tokens SET used_at = now() WHERE id = ${matched}`;
  await sql`UPDATE registration_tokens SET used_at = now() WHERE user_id = ${user.id} AND used_at IS NULL`;

  const updated = (await sql`
    UPDATE users
    SET password_hash = ${passwordHash},
        session_version = session_version + 1,
        failed_attempts = 0,
        locked_until = NULL,
        updated_at = now()
    WHERE id = ${user.id}
    RETURNING session_version
  `) as { session_version: number }[];

  await createSession({ uid: user.id, role: user.role, sv: updated[0].session_version });
  redirect(user.role === "admin" ? "/admin" : "/shift");
}
