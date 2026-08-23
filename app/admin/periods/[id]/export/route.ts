import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { SECTIONS, SECTION_SHORT } from "@/lib/db";
import { daysInMonth } from "@/lib/date";
import { AVAILABILITY_MARK, getBoard, getPeriod } from "@/lib/shift";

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

  const board = await getBoard(id);
  const days = daysInMonth(period.year, period.month);

  const lines: string[] = [];
  lines.push(
    ["部門", "スタッフ", ...days.map((d) => `${d.day}(${d.weekdayLabel})`), "状態"].map(csvCell).join(","),
  );

  for (const section of SECTIONS) {
    for (const row of board.sections[section]) {
      const cells = days.map((d) => {
        const entry = row.entries[d.date];
        if (!entry) return "－";
        const mark = AVAILABILITY_MARK[entry.availability];
        return entry.comment ? `${mark}(${entry.comment})` : mark;
      });
      const status = row.submitted_at ? "提出済" : row.filled > 0 ? "入力途中" : "未提出";
      lines.push([SECTION_SHORT[section], row.name, ...cells, status].map(csvCell).join(","));
    }

    // 部門ごとに「その日シフトに入れる人数」を集計行として入れる
    const okCounts = days.map((d) =>
      String(board.sections[section].filter((r) => r.entries[d.date]?.availability === "available").length),
    );
    lines.push([SECTION_SHORT[section], "○ 入れる人数", ...okCounts, ""].map(csvCell).join(","));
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
