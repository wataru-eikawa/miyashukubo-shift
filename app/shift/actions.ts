"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { getCurrentUser, writeAuditLog } from "@/lib/auth";
import { getPeriod, isClosedForStaff, isValidAvailability } from "@/lib/shift";

export type SaveResult = { ok?: string; error?: string };

export type EntryInput = { date: string; availability: string | null; comment: string };

const MAX_COMMENT = 100;

export async function saveShift(
  userId: string,
  periodId: string,
  entries: EntryInput[],
  submit: boolean,
): Promise<SaveResult> {
  const me = await getCurrentUser();
  if (!me) return { error: "ログインの有効期限が切れました。もう一度ログインしてください。" };

  const isAdmin = me.role === "admin";
  // 【重要】本人以外のデータは、URLを書き換えても保存できない
  if (!isAdmin && me.id !== userId) return { error: "アクセス権限がありません。" };

  const period = await getPeriod(periodId);
  if (!period) return { error: "対象のシフト募集が見つかりません。" };

  if (!isAdmin && isClosedForStaff(period)) {
    return { error: `${period.year}年${period.month}月のシフト希望受付は終了しました。変更が必要な場合は店長へ連絡してください。` };
  }

  const prefix = `${period.year}-${String(period.month).padStart(2, "0")}-`;

  const upserts: EntryInput[] = [];
  const clears: string[] = [];

  for (const entry of entries) {
    if (typeof entry.date !== "string" || !entry.date.startsWith(prefix)) {
      return { error: "対象月以外の日付が含まれています。" };
    }
    if (entry.availability === null || entry.availability === "") {
      clears.push(entry.date);
      continue;
    }
    if (!isValidAvailability(entry.availability)) {
      return { error: "入力内容が正しくありません。" };
    }
    upserts.push({
      date: entry.date,
      availability: entry.availability,
      comment:
        entry.availability === "conditional" ? String(entry.comment ?? "").slice(0, MAX_COMMENT).trim() : "",
    });
  }

  if (upserts.length > 0) {
    const params: unknown[] = [userId, periodId];
    const values = upserts.map((e) => {
      params.push(e.date, e.availability, e.comment || null);
      const base = params.length;
      return `($1, $2, $${base - 2}::date, $${base - 1}, $${base})`;
    });
    await sql.query(
      `INSERT INTO shift_requests (user_id, shift_period_id, shift_date, availability, comment)
       VALUES ${values.join(",")}
       ON CONFLICT (user_id, shift_period_id, shift_date)
       DO UPDATE SET availability = EXCLUDED.availability, comment = EXCLUDED.comment, updated_at = now()`,
      params,
    );
  }

  if (clears.length > 0) {
    await sql.query(
      `DELETE FROM shift_requests
       WHERE user_id = $1 AND shift_period_id = $2 AND shift_date = ANY($3::date[])`,
      [userId, periodId, clears],
    );
  }

  if (submit) {
    await sql`
      INSERT INTO shift_submissions (user_id, shift_period_id, submitted_at, updated_at)
      VALUES (${userId}, ${periodId}, now(), now())
      ON CONFLICT (user_id, shift_period_id)
      DO UPDATE SET submitted_at = now(), updated_at = now()
    `;
  } else {
    await sql`
      INSERT INTO shift_submissions (user_id, shift_period_id, submitted_at, updated_at)
      VALUES (${userId}, ${periodId}, NULL, now())
      ON CONFLICT (user_id, shift_period_id)
      DO UPDATE SET updated_at = now()
    `;
  }

  if (isAdmin && me.id !== userId) {
    await writeAuditLog({
      actorUserId: me.id,
      action: submit ? "admin_submit_shift" : "admin_save_shift",
      targetUserId: userId,
      detail: { periodId, changed: upserts.length, cleared: clears.length },
    });
  }

  revalidatePath(`/shift/${userId}/${periodId}`);
  revalidatePath(`/admin/periods/${periodId}`);

  return { ok: submit ? "シフト希望を提出しました。" : "保存しました。" };
}
