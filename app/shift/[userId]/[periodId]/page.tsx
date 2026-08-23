import Link from "next/link";
import { notFound } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import ShiftEditor from "@/components/ShiftEditor";
import { requireUser } from "@/lib/auth";
import { SECTION_SHORT, sectionsOf, sql } from "@/lib/db";
import { daysInMonth, formatJST } from "@/lib/date";
import { computeStatus, getEntries, getPeriod, getSubmission, isClosedForStaff } from "@/lib/shift";

export const dynamic = "force-dynamic";

export default async function ShiftEditPage({
  params,
}: {
  params: Promise<{ userId: string; periodId: string }>;
}) {
  const { userId, periodId } = await params;
  const me = await requireUser();
  const isAdmin = me.role === "admin";

  // 【最重要】他スタッフのシフトには、URLを直接開いてもアクセスさせない
  if (!isAdmin && me.id !== userId) {
    return (
      <>
        <AppHeader title="宮宿房 シフト管理" subtitle={me.name + " さん"} />
        <main className="mx-auto w-full max-w-md px-4 py-10">
          <div className="card p-6 text-center">
            <p className="text-lg font-bold text-mark-ng">アクセス権限がありません</p>
            <p className="mt-2 text-sm text-sumi-soft">他のスタッフのシフト希望は表示できません。</p>
            <Link href="/shift" className="btn btn-primary mt-5 w-full">
              自分のシフト希望へ
            </Link>
          </div>
        </main>
      </>
    );
  }

  const targetRows = (await sql`
    SELECT id, name, is_active, in_lunch, in_dinner FROM users WHERE id = ${userId}
  `) as { id: string; name: string; is_active: boolean; in_lunch: boolean; in_dinner: boolean }[];
  const target = targetRows[0];
  if (!target) notFound();

  const sections = sectionsOf(target);

  const period = await getPeriod(periodId);
  if (!period) notFound();
  if (!isAdmin && period.status === "draft") notFound();

  const [entries, submission] = await Promise.all([
    getEntries(userId, periodId),
    getSubmission(userId, periodId),
  ]);

  const days = daysInMonth(period.year, period.month);
  const closed = isClosedForStaff(period);
  const editable = isAdmin || !closed;
  const filled = sections.reduce(
    (sum, section) => sum + days.filter((d) => entries[section][d.date]?.availability).length,
    0,
  );

  const statusLabel = !isAdmin && closed ? "受付終了" : computeStatus(filled, submission?.submitted_at ?? null);
  const statusStyle =
    statusLabel === "提出済"
      ? "bg-mark-ok-bg text-mark-ok"
      : statusLabel === "入力途中"
        ? "bg-mark-maybe-bg text-mark-maybe"
        : statusLabel === "受付終了"
          ? "bg-washi-deep text-sumi-soft"
          : "bg-mark-ng-bg text-mark-ng";

  const monthLabel = period.year + "年" + period.month + "月";

  return (
    <>
      <AppHeader
        title={isAdmin && me.id !== userId ? target.name + " さんのシフト希望（代理編集）" : "宮宿房 シフト管理"}
        subtitle={isAdmin && me.id !== userId ? monthLabel : me.name + " さん"}
        backHref={isAdmin ? (me.id !== userId ? `/admin/periods/${periodId}` : "/admin") : undefined}
      />

      <main className="mx-auto w-full max-w-md px-4 py-5">
        <div className="card mb-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xl font-bold">{monthLabel}</p>
              <p className="text-xs text-sumi-soft">
                シフト希望
                {sections.length > 0 && (
                  <span className="ml-1">（{sections.map((s) => SECTION_SHORT[s]).join("・")}）</span>
                )}
              </p>
            </div>
            <span className={"rounded-full px-3 py-1.5 text-sm font-bold " + statusStyle}>{statusLabel}</span>
          </div>

          <p className="mt-3 border-t border-line pt-3 text-xs text-sumi-soft">
            提出締切：{formatJST(period.deadline)}
            {submission?.submitted_at && (
              <span className="ml-2 text-mark-ok">（提出済 {formatJST(submission.submitted_at)}）</span>
            )}
          </p>

          {submission?.submitted_at && !closed && (
            <p className="mt-2 rounded-lg bg-mark-ok-bg px-3 py-2 text-xs font-bold text-mark-ok">
              提出済みですが、締切までは何度でも変更できます。直したら「変更して再提出する」を押してください。
            </p>
          )}

          <Link href={`/board/${periodId}`} className="btn btn-ghost mt-3 w-full py-2 text-sm">
            みんなのシフト状況を見る
          </Link>
        </div>

        <ShiftEditor
          userId={userId}
          periodId={periodId}
          days={days}
          sections={sections}
          initial={entries}
          editable={editable}
          isAdmin={isAdmin}
          submitted={Boolean(submission?.submitted_at)}
          isProxy={isAdmin && me.id !== userId}
          lockedMessage={
            closed
              ? monthLabel + "のシフト希望受付は終了しました。変更が必要な場合は店長へ連絡してください。"
              : undefined
          }
        />
      </main>
    </>
  );
}
