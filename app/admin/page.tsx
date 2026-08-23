import Link from "next/link";
import { sql } from "@/lib/db";
import { formatJST } from "@/lib/date";
import { listPeriods } from "@/lib/shift";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const periods = await listPeriods(true);
  const current = periods.find((p) => p.status === "open") ?? periods[0] ?? null;

  const staffCountRows = (await sql`
    SELECT count(*)::int AS n FROM users
    WHERE is_active = true AND (in_lunch = true OR in_dinner = true)
  `) as { n: number }[];
  const staffCount = staffCountRows[0]?.n ?? 0;

  let submitted = 0;
  if (current) {
    const rows = (await sql`
      SELECT count(*)::int AS n
      FROM shift_submissions s
      JOIN users u ON u.id = s.user_id
      WHERE s.shift_period_id = ${current.id} AND s.submitted_at IS NOT NULL
        AND u.is_active = true AND (u.in_lunch = true OR u.in_dinner = true)
    `) as { n: number }[];
    submitted = rows[0]?.n ?? 0;
  }

  return (
    <div className="space-y-4">
      {current ? (
        <section className="card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-sumi-soft">
                {current.status === "open" ? "受付中の募集" : "直近の募集"}
              </p>
              <p className="text-2xl font-bold">
                {current.year}年{current.month}月
              </p>
              <p className="mt-1 text-xs text-sumi-soft">締切：{formatJST(current.deadline)}</p>
            </div>
            <span
              className={
                "rounded-full px-3 py-1.5 text-xs font-bold " +
                (current.status === "open"
                  ? "bg-mark-ok-bg text-mark-ok"
                  : current.status === "closed"
                    ? "bg-washi-deep text-sumi-soft"
                    : "bg-mark-maybe-bg text-mark-maybe")
              }
            >
              {current.status === "open" ? "受付中" : current.status === "closed" ? "締切済" : "下書き"}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-mark-ok-bg px-4 py-3">
              <p className="text-xs font-bold text-mark-ok">提出済</p>
              <p className="text-2xl font-bold text-mark-ok">
                {submitted}
                <span className="text-sm"> 名</span>
              </p>
            </div>
            <div className="rounded-xl bg-mark-ng-bg px-4 py-3">
              <p className="text-xs font-bold text-mark-ng">未提出</p>
              <p className="text-2xl font-bold text-mark-ng">
                {Math.max(staffCount - submitted, 0)}
                <span className="text-sm"> 名</span>
              </p>
            </div>
          </div>

          <Link href={`/admin/periods/${current.id}`} className="btn btn-primary mt-4 w-full">
            全スタッフの希望を見る
          </Link>
        </section>
      ) : (
        <section className="card p-5 text-center">
          <p className="font-bold">まだシフト募集がありません。</p>
          <Link href="/admin/periods" className="btn btn-primary mt-4 w-full">
            シフト募集を作成する
          </Link>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3">
        <Link href="/admin/periods" className="card p-4 text-center font-bold text-ai">
          シフト募集管理
        </Link>
        <Link href="/admin/staff" className="card p-4 text-center font-bold text-ai">
          スタッフ管理
        </Link>
      </section>

      {periods.length > 0 && (
        <section className="card p-4">
          <p className="label">過去の募集</p>
          <ul className="divide-y divide-line">
            {periods.map((p) => (
              <li key={p.id}>
                <Link href={`/admin/periods/${p.id}`} className="flex items-center justify-between py-3">
                  <span className="font-bold">
                    {p.year}年{p.month}月
                  </span>
                  <span className="text-xs text-sumi-soft">
                    {p.status === "open" ? "受付中" : p.status === "closed" ? "締切済" : "下書き"} →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
