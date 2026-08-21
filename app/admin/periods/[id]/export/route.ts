import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { sql, type Availability } from "@/lib/db";
import { daysInMonth, toISODate } from "@/lib/date";
import { AVAILABILITY_MARK, getPeriod } from "@/lib/shift";

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return '"' + value.replace(/"/g, '""') + '"';
  return value;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me || me.role !== "admin") {
    return new NextResponse("アクセス権限がありません", { status: 403 });
  }

  const { id } = await params;
  const period = await getPeriod(id);
  if (!period) return new NextResponse("見つかりません", { status: 404 });

  const staff = (await sql`
    SELECT id, name FROM users WHERE is_active = true AND role = 'staff'
    ORDER BY display_order, name
  `) as { id: string; name: string }[];

  const requests = (await sql`
    SELECT user_id, shift_date, availability, comment
    FROM shift_requests WHERE shift_period_id = ${id}
  `) as { user_id: string; shift_date: string | Date; availability: Availability; comment: string | null }[];

  const submissions = (await sql`
    SELECT user_id, submitted_at FROM shift_submissions WHERE shift_period_id = ${id}
  `) as { user_id: string; submitted_at: string | Date | null }[];
  const submittedSet = new Set(submissions.filter((s) => s.submitted_at).map((s) => s.user_id));

  const byUser = new Map<string, Map<string, { availability: Availability; comment: string }>>();
  for (const req of requests) {
    if (!byUser.has(req.user_id)) byUser.set(req.user_id, new Map());
    byUser
      .get(req.user_id)!
      .set(toISODate(req.shift_date), { availability: req.availability, comment: req.comment ?? "" });
  }

  const days = daysInMonth(period.year, period.month);
  const lines: string[] = [];
  lines.push(["スタッフ", ...days.map((d) => `${d.day}(${d.weekdayLabel})`), "状態"].map(csvCell).join(","));

  for (const s of staff) {
    const entries = byUser.get(s.id);
    const cells = days.map((d) => {
      const entry = entries?.get(d.date);
      if (!entry) return "－";
      const mark = AVAILABILITY_MARK[entry.availability];
      return entry.comment ? `${mark}(${entry.comment})` : mark;
    });
    const filled = entries?.size ?? 0;
    const status = submittedSet.has(s.id) ? "提出済" : filled > 0 ? "入力途中" : "未提出";
    lines.push([s.name, ...cells, status].map(csvCell).join(","));
  }

  const body = "﻿" + lines.join("\r\n") + "\r\n";
  const filename = `miyashukubo-shift-${period.year}${String(period.month).padStart(2, "0")}.csv`;

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
