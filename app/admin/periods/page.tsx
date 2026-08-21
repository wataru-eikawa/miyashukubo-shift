import { formatJST, jstParts, nowJST } from "@/lib/date";
import { listPeriods } from "@/lib/shift";
import PeriodManager from "./PeriodManager";

export const dynamic = "force-dynamic";

export default async function AdminPeriodsPage() {
  const periods = await listPeriods(true);

  const rows = periods.map((p) => {
    const parts = jstParts(p.deadline);
    return {
      ...p,
      deadlineDate: parts.date,
      deadlineTime: parts.time,
      deadlineLabel: formatJST(p.deadline),
    };
  });

  // 既定値は「翌月のシフト」を、今日募集開始・当月25日締切で用意する
  const now = nowJST();
  const target = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));
  const pad = (n: number) => String(n).padStart(2, "0");
  const defaults = {
    year: target.getUTCFullYear(),
    month: target.getUTCMonth() + 1,
    startDate: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    deadlineDate: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-25`,
  };

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold">シフト募集管理</h1>
      <PeriodManager periods={rows} defaults={defaults} />
    </div>
  );
}
