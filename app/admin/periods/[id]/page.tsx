import Link from "next/link";
import { notFound } from "next/navigation";
import { sql, type Availability } from "@/lib/db";
import { daysInMonth, formatJST, toISODate } from "@/lib/date";
import { AVAILABILITY_MARK, getPeriod } from "@/lib/shift";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  name: string;
  submitted_at: string | Date | null;
  entries: Record<string, { availability: Availability; comment: string }>;
  filled: number;
};

export default async function AdminPeriodDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const period = await getPeriod(id);
  if (!period) notFound();

  const staff = (await sql`
    SELECT id, name FROM users
    WHERE is_active = true AND role = 'staff'
    ORDER BY display_order, name
  `) as { id: string; name: string }[];

  const requests = (await sql`
    SELECT user_id, shift_date, availability, comment
    FROM shift_requests WHERE shift_period_id = ${id}
  `) as { user_id: string; shift_date: string | Date; availability: Availability; comment: string | null }[];

  const submissions = (await sql`
    SELECT user_id, submitted_at FROM shift_submissions WHERE shift_period_id = ${id}
  `) as { user_id: string; submitted_at: string | Date | null }[];

  const submissionMap = new Map(submissions.map((s) => [s.user_id, s.submitted_at]));

  const rows: Row[] = staff.map((s) => ({
    id: s.id,
    name: s.name,
    submitted_at: submissionMap.get(s.id) ?? null,
    entries: {},
    filled: 0,
  }));
  const rowMap = new Map(rows.map((r) => [r.id, r]));

  for (const req of requests) {
    const row = rowMap.get(req.user_id);
    if (!row) continue;
    row.entries[toISODate(req.shift_date)] = { availability: req.availability, comment: req.comment ?? "" };
    row.filled += 1;
  }

  const days = daysInMonth(period.year, period.month);
  const notSubmitted = rows.filter((r) => !r.submitted_at);
  const comments = rows
    .flatMap((r) =>
      Object.entries(r.entries)
        .filter(([, e]) => e.availability === "conditional" && e.comment)
        .map(([date, e]) => ({ name: r.name, date, comment: e.comment })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const statusOf = (row: Row) => (row.submitted_at ? "提出済" : row.filled > 0 ? "入力途中" : "未提出");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">
            {period.year}年{period.month}月 シフト希望
          </h1>
          <p className="text-xs text-sumi-soft">
            締切：{formatJST(period.deadline)}／
            {period.status === "open" ? "受付中" : period.status === "closed" ? "締切済" : "下書き"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/print/${id}`} className="btn btn-primary px-4 py-2 text-sm">
            A4で印刷する
          </Link>
          <a href={`/admin/periods/${id}/export`} className="btn btn-ghost px-4 py-2 text-sm">
            CSVダウンロード
          </a>
        </div>
      </div>

      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-mark-ok-bg px-3 py-1 text-sm font-bold text-mark-ok">
            提出済 {rows.length - notSubmitted.length} 名
          </span>
          <span className="rounded-full bg-mark-ng-bg px-3 py-1 text-sm font-bold text-mark-ng">
            未提出 {notSubmitted.length} 名
          </span>
          {notSubmitted.length > 0 && (
            <span className="text-xs text-sumi-soft">（{notSubmitted.map((r) => r.name).join("・")}）</span>
          )}
        </div>

        <div className="-mx-4 overflow-x-auto px-4">
          <table className="min-w-max border-collapse text-center text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 border border-line bg-washi-deep px-2 py-1.5 text-left">
                  スタッフ
                </th>
                {days.map((d) => (
                  <th
                    key={d.date}
                    title={d.holiday ?? undefined}
                    className={
                      "w-9 border border-line px-1 py-1.5 " +
                      (d.isRed ? "bg-mark-ng-bg text-mark-ng" : d.isBlue ? "bg-ai-light text-ai" : "bg-washi-deep")
                    }
                  >
                    <div className="text-xs font-bold">{d.day}</div>
                    <div className="text-[10px]">{d.weekdayLabel}</div>
                  </th>
                ))}
                <th className="border border-line bg-washi-deep px-2 py-1.5">状態</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th className="sticky left-0 z-10 border border-line bg-white px-2 py-1.5 text-left font-bold">
                    <Link href={`/shift/${row.id}/${id}`} className="text-ai underline underline-offset-2">
                      {row.name}
                    </Link>
                  </th>
                  {days.map((d) => {
                    const entry = row.entries[d.date];
                    const cls = !entry
                      ? "text-sumi-soft"
                      : entry.availability === "available"
                        ? "bg-mark-ok-bg text-mark-ok"
                        : entry.availability === "conditional"
                          ? "bg-mark-maybe-bg text-mark-maybe"
                          : "bg-mark-ng-bg text-mark-ng";
                    return (
                      <td
                        key={d.date}
                        title={entry?.comment || undefined}
                        className={"border border-line px-1 py-1.5 font-bold " + cls}
                      >
                        {entry ? AVAILABILITY_MARK[entry.availability] : "－"}
                        {entry?.comment ? <span className="align-super text-[9px]">*</span> : null}
                      </td>
                    );
                  })}
                  <td className="border border-line px-2 py-1.5 text-xs font-bold">
                    <span
                      className={
                        statusOf(row) === "提出済"
                          ? "text-mark-ok"
                          : statusOf(row) === "入力途中"
                            ? "text-mark-maybe"
                            : "text-mark-ng"
                      }
                    >
                      {statusOf(row)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-sumi-soft">
          スタッフ名をタップすると、店長が代わりに入力・修正できます。「*」は△のコメントつきです。
        </p>
      </section>

      {comments.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-2 text-base font-bold">△ のコメント</h2>
          <ul className="divide-y divide-line text-sm">
            {comments.map((c, i) => (
              <li key={i} className="flex gap-3 py-2">
                <span className="w-14 shrink-0 font-bold text-sumi-soft">{Number(c.date.slice(8))}日</span>
                <span className="w-20 shrink-0 font-bold">{c.name}</span>
                <span className="flex-1">{c.comment}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card p-4">
        <h2 className="mb-2 text-base font-bold">提出状況</h2>
        <ul className="divide-y divide-line text-sm">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between py-2">
              <Link href={`/shift/${row.id}/${id}`} className="font-bold text-ai underline underline-offset-2">
                {row.name}
              </Link>
              <span className="flex items-center gap-3">
                <span className="text-xs text-sumi-soft">
                  {row.submitted_at ? formatJST(row.submitted_at) : `入力 ${row.filled}/${days.length} 日`}
                </span>
                <span
                  className={
                    "rounded-full px-2 py-0.5 text-xs font-bold " +
                    (statusOf(row) === "提出済"
                      ? "bg-mark-ok-bg text-mark-ok"
                      : statusOf(row) === "入力途中"
                        ? "bg-mark-maybe-bg text-mark-maybe"
                        : "bg-mark-ng-bg text-mark-ng")
                  }
                >
                  {statusOf(row)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
