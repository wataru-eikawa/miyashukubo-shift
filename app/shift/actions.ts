"use server";

import { revalidatePath } from "next/cache";
import { isSection, sectionsOf, sql, type Section } from "@/lib/db";
import { getCurrentUser, writeAuditLog } from "@/lib/auth";
import { getPeriod, isClosedForStaff, isValidAvailability } from "@/lib/shift";

export type SaveResult = { ok?: string; error?: string };

export type EntryInput = {
  date: string;
  section: string;
  availability: string | null;
  comment: string;
};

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

  // 対象スタッフが担当している部門以外は保存させない
  const targetRows = (await sql`
    SELECT in_lunch, in_dinner FROM users WHERE id = ${userId} AND is_active = true
  `) as { in_lunch: boolean; in_dinner: boolean }[];
  if (!targetRows[0]) return { error: "対象のスタッフが見つかりません。" };
  const allowed = new Set<Section>(sectionsOf(targetRows[0]));

  const prefix = `${period.year}-${String(period.month).padStart(2, "0")}-`;

  const upserts: { date: string; section: Section; availability: string; comment: string }[] = [];
  const clears: Record<Section, string[]> = { lunch: [], dinner: [] };

  for (const entry of entries) {
    if (typeof entry.date !== "string" || !entry.date.startsWith(prefix)) {
      return { error: "対象月以外の日付が含まれています。" };
    }
    if (!isSection(entry.section) || !allowed.has(entry.section)) {
      return { error: "担当していない営業区分は保存できません。" };
    }

    if (entry.availability === null || entry.availability === "") {
      clears[entry.section].push(entry.date);
      continue;
    }
    if (!isValidAvailability(entry.availability)) {
      return { error: "入力内容が正しくありません。" };
    }
    // 「×」を入力できるのは店長だけ。スタッフは ○ △ と未入力（＝入れない）のみ。
    if (entry.availability === "unavailable" && !isAdmin) {
      return { error: "「×」を入力できるのは店長だけです。入れない日は選ばずに提出してください。" };
    }
    upserts.push({
      date: entry.date,
      section: entry.section,
      availability: entry.availability,
      comment:
        entry.availability === "conditional" ? String(entry.comment ?? "").slice(0, MAX_COMMENT).trim() : "",
    });
  }

  if (upserts.length > 0) {
    const params: unknown[] = [userId, periodId];
    const values = upserts.map((e) => {
      params.push(e.date, e.section, e.availability, e.comment || null);
      const base = params.length;
      return `($1, $2, $${base - 3}::date, $${base - 2}, $${base - 1}, $${base})`;
    });
    await sql.query(
      `INSERT INTO shift_requests (user_id, shift_period_id, shift_date, section, availability, comment)
       VALUES ${values.join(",")}
       ON CONFLICT (user_id, shift_period_id, shift_date, section)
       DO UPDATE SET availability = EXCLUDED.availability, comment = EXCLUDED.comment, updated_at = now()`,
      params,
    );
  }

  let clearedCount = 0;
  for (const section of Object.keys(clears) as Section[]) {
    const dates = clears[section];
    if (dates.length === 0) continue;
    clearedCount += dates.length;
    await sql.query(
      `DELETE FROM shift_requests
       WHERE user_id = $1 AND shift_period_id = $2 AND section = $3 AND shift_date = ANY($4::date[])`,
      [userId, periodId, section, dates],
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
      detail: { periodId, changed: upserts.length, cleared: clearedCount },
    });
  }

  revalidatePath(`/shift/${userId}/${periodId}`);
  revalidatePath(`/admin/periods/${periodId}`);
  revalidatePath(`/print/${periodId}`);

  return { ok: submit ? "シフト希望を提出しました。" : "保存しました。" };
}
