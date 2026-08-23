"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { hashSecret, requireAdmin, writeAuditLog } from "@/lib/auth";

export type AdminState = { error?: string; ok?: string; code?: string; codeFor?: string };

function code6(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

async function uniqueLoginId(name: string): Promise<string> {
  const ascii = name.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
  const base = ascii || "staff";
  for (let i = 0; i < 100; i++) {
    const candidate = i === 0 ? base : `${base}${i + 1}`;
    const rows = (await sql`SELECT 1 FROM users WHERE login_id = ${candidate}`) as unknown[];
    if (rows.length === 0) return candidate;
  }
  return `${base}${Date.now()}`;
}

async function issueToken(userId: string): Promise<string> {
  const plain = code6();
  const hash = await hashSecret(plain);
  await sql`UPDATE registration_tokens SET used_at = now() WHERE user_id = ${userId} AND used_at IS NULL`;
  await sql`
    INSERT INTO registration_tokens (user_id, token_hash, expires_at)
    VALUES (${userId}, ${hash}, now() + interval '30 days')
  `;
  return plain;
}

export async function addStaff(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const admin = await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const role = String(formData.get("role") ?? "staff") === "admin" ? "admin" : "staff";
  const orderRaw = String(formData.get("display_order") ?? "").trim();
  const inLunch = formData.get("in_lunch") !== null;
  const inDinner = formData.get("in_dinner") !== null;

  if (!name) return { error: "スタッフ名を入力してください。" };
  if (name.length > 30) return { error: "スタッフ名が長すぎます。" };
  if (role === "staff" && !inLunch && !inDinner) {
    return { error: "ランチ・ディナーのどちらか（または両方）を選んでください。" };
  }

  const displayOrder = orderRaw === "" ? null : Number(orderRaw);
  if (displayOrder !== null && !Number.isFinite(displayOrder)) {
    return { error: "表示順は数字で入力してください。" };
  }

  const loginId = await uniqueLoginId(name);
  const order =
    displayOrder ??
    (((await sql`SELECT COALESCE(MAX(display_order), 0) + 10 AS next FROM users`) as { next: number }[])[0]
      .next);

  const rows = (await sql`
    INSERT INTO users (name, login_id, role, display_order, in_lunch, in_dinner)
    VALUES (${name}, ${loginId}, ${role}, ${order}, ${inLunch}, ${inDinner})
    RETURNING id
  `) as { id: string }[];

  const code = await issueToken(rows[0].id);
  await writeAuditLog({ actorUserId: admin.id, action: "add_staff", targetUserId: rows[0].id, detail: { name } });

  revalidatePath("/admin/staff");
  return { ok: `${name} さんを追加しました。`, code, codeFor: name };
}

export async function reissueCode(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const admin = await requireAdmin();
  const userId = String(formData.get("user_id") ?? "");
  const rows = (await sql`SELECT name FROM users WHERE id = ${userId}`) as { name: string }[];
  if (!rows[0]) return { error: "スタッフが見つかりません。" };

  const code = await issueToken(userId);
  // 旧パスワードとセッションを無効化する
  await sql`
    UPDATE users
    SET password_hash = NULL, session_version = session_version + 1,
        failed_attempts = 0, locked_until = NULL, updated_at = now()
    WHERE id = ${userId}
  `;
  await writeAuditLog({ actorUserId: admin.id, action: "reset_password", targetUserId: userId });

  revalidatePath("/admin/staff");
  return { ok: `${rows[0].name} さんの登録コードを再発行しました。`, code, codeFor: rows[0].name };
}

export async function toggleActive(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const admin = await requireAdmin();
  const userId = String(formData.get("user_id") ?? "");
  const next = String(formData.get("next") ?? "") === "true";

  if (userId === admin.id && !next) return { error: "自分自身を停止することはできません。" };

  await sql`
    UPDATE users SET is_active = ${next}, session_version = session_version + 1, updated_at = now()
    WHERE id = ${userId}
  `;
  await writeAuditLog({
    actorUserId: admin.id,
    action: next ? "activate_staff" : "deactivate_staff",
    targetUserId: userId,
  });

  revalidatePath("/admin/staff");
  return { ok: next ? "在籍中に戻しました。" : "停止しました。ログインできなくなります。" };
}

export async function updateStaff(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const admin = await requireAdmin();
  const userId = String(formData.get("user_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const order = Number(String(formData.get("display_order") ?? "0"));
  const inLunch = formData.get("in_lunch") !== null;
  const inDinner = formData.get("in_dinner") !== null;

  if (!name) return { error: "スタッフ名を入力してください。" };
  if (!Number.isFinite(order)) return { error: "表示順は数字で入力してください。" };

  const roleRows = (await sql`SELECT role FROM users WHERE id = ${userId}`) as { role: string }[];
  if (roleRows[0]?.role === "staff" && !inLunch && !inDinner) {
    return { error: "ランチ・ディナーのどちらか（または両方）を選んでください。" };
  }

  await sql`
    UPDATE users
    SET name = ${name}, display_order = ${order},
        in_lunch = ${inLunch}, in_dinner = ${inDinner}, updated_at = now()
    WHERE id = ${userId}
  `;
  await writeAuditLog({
    actorUserId: admin.id,
    action: "update_staff",
    targetUserId: userId,
    detail: { name, order, inLunch, inDinner },
  });

  revalidatePath("/admin/staff");
  return { ok: "変更しました。" };
}

export async function createPeriod(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const admin = await requireAdmin();
  const year = Number(String(formData.get("year") ?? ""));
  const month = Number(String(formData.get("month") ?? ""));
  const startDate = String(formData.get("start_date") ?? "");
  const deadlineDate = String(formData.get("deadline_date") ?? "");
  const deadlineTime = String(formData.get("deadline_time") ?? "23:59");
  const openNow = String(formData.get("open_now") ?? "") === "on";

  if (!Number.isInteger(year) || year < 2020 || year > 2100) return { error: "年が正しくありません。" };
  if (!Number.isInteger(month) || month < 1 || month > 12) return { error: "月が正しくありません。" };
  if (!startDate) return { error: "募集開始日を入力してください。" };
  if (!deadlineDate) return { error: "提出締切日を入力してください。" };

  // 日本時間として保存する
  const deadline = `${deadlineDate} ${deadlineTime}:00+09`;

  const dup = (await sql`SELECT 1 FROM shift_periods WHERE year = ${year} AND month = ${month}`) as unknown[];
  if (dup.length > 0) return { error: `${year}年${month}月の募集はすでに作成されています。` };

  const rows = (await sql`
    INSERT INTO shift_periods (year, month, start_date, deadline, status)
    VALUES (${year}, ${month}, ${startDate}::date, ${deadline}::timestamptz, ${openNow ? "open" : "draft"})
    RETURNING id
  `) as { id: string }[];

  await writeAuditLog({ actorUserId: admin.id, action: "create_period", detail: { year, month, id: rows[0].id } });

  revalidatePath("/admin/periods");
  revalidatePath("/admin");
  return { ok: `${year}年${month}月の募集を作成しました。` };
}

export async function updatePeriod(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const admin = await requireAdmin();
  const periodId = String(formData.get("period_id") ?? "");
  const status = String(formData.get("status") ?? "");
  const deadlineDate = String(formData.get("deadline_date") ?? "");
  const deadlineTime = String(formData.get("deadline_time") ?? "23:59");

  if (!["draft", "open", "closed"].includes(status)) return { error: "状態が正しくありません。" };
  if (!deadlineDate) return { error: "提出締切日を入力してください。" };

  const deadline = `${deadlineDate} ${deadlineTime}:00+09`;

  await sql`
    UPDATE shift_periods
    SET status = ${status}, deadline = ${deadline}::timestamptz, updated_at = now()
    WHERE id = ${periodId}
  `;
  await writeAuditLog({ actorUserId: admin.id, action: "update_period", detail: { periodId, status, deadline } });

  revalidatePath("/admin/periods");
  revalidatePath(`/admin/periods/${periodId}`);
  revalidatePath("/admin");
  return { ok: "募集の設定を更新しました。" };
}

/**
 * スタッフを完全に削除する。過去のシフト希望・提出状況も一緒に消える。
 * 退職者は「停止」を使い、削除は誤って追加した人だけに使う想定。
 */
export async function deleteStaff(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const admin = await requireAdmin();
  const userId = String(formData.get("user_id") ?? "");

  if (userId === admin.id) return { error: "自分自身は削除できません。" };

  const rows = (await sql`SELECT name, role FROM users WHERE id = ${userId}`) as {
    name: string;
    role: "staff" | "admin";
  }[];
  const target = rows[0];
  if (!target) return { error: "スタッフが見つかりません。" };

  if (target.role === "admin") {
    const others = (await sql`
      SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND is_active = true AND id <> ${userId}
    `) as { n: number }[];
    if ((others[0]?.n ?? 0) === 0) {
      return { error: "管理者が1人もいなくなるため削除できません。先に別の管理者を追加してください。" };
    }
  }

  const counts = (await sql`
    SELECT count(*)::int AS n FROM shift_requests WHERE user_id = ${userId}
  `) as { n: number }[];

  await writeAuditLog({
    actorUserId: admin.id,
    action: "delete_staff",
    targetUserId: userId,
    detail: { name: target.name, deletedRequests: counts[0]?.n ?? 0 },
  });

  // shift_requests / shift_submissions / registration_tokens は ON DELETE CASCADE で消える
  await sql`DELETE FROM users WHERE id = ${userId}`;

  revalidatePath("/admin/staff");
  revalidatePath("/admin");
  return {
    ok: `${target.name} さんを削除しました。${
      (counts[0]?.n ?? 0) > 0 ? `シフト希望 ${counts[0].n} 件も削除されました。` : ""
    }`,
  };
}
