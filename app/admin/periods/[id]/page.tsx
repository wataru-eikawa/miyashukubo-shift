import Link from "next/link";
import { notFound } from "next/navigation";
import { headcountTone, SECTIONS, SECTION_LABEL, SECTION_SHORT, SECTION_TARGET, type Section } from "@/lib/db";
import { daysInMonth, formatJST, type DayInfo } from "@/lib/date";
import { AVAILABILITY_MARK, getBoard, getPeriod, type BoardRow } from "@/lib/shift";

export const dynamic = "force-dynamic";

function statusOf(row: BoardRow) {
  return row.submitted_at ? "提出済" : row.filled > 0 ? "入力途中" : "未提出";
}

function statusClass(status: string) {
  return status === "提出済"
    ? "bg-mark-ok-bg text-mark-ok"
    : status === "入力途中"
      ? "bg-mark-maybe-bg text-mark-maybe"
      : "bg-mark-ng-bg text-mark-ng";
}

function SectionTable({
  section,
  rows,
  days,
  periodId,
}: {
  section: Section;
  rows: BoardRow[];
  days: DayInfo[];
  periodId: string;
}) {
  if (rows.length === 0) {
    return (
      <section className="card p-4">
        <h2 className="mb-2 text-base font-bold">{SECTION_LABEL[section]}</h2>
        <p className="text-sm text-sumi-soft">担当スタッフがまだ登録されていません。</p>
      </section>
    );
  }

  const okCount = (date: string) => rows.filter((r) => r.entries[date]?.availability === "available").length;

  return (
    <section className="card p-4">
      <h2 className="mb-3 text-base font-bold">
        {SECTION_LABEL[section]}
        <span className="ml-2 text-xs font-normal text-sumi-soft">{rows.length}名</span>
      </h2>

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
                  <Link href={`/shift/${row.id}/${periodId}`} className="text-ai underline underline-offset-2">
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

          <tfoot>
            <tr>
              <th className="sticky left-0 z-10 border border-line bg-washi-deep px-2 py-1.5 text-left text-xs">
                ○ 入れる人数
                <span className="ml-1 font-normal text-sumi-soft">（適正{SECTION_TARGET[section]}名）</span>
              </th>
              {days.map((d) => {
                const n = okCount(d.date);
                const tone = headcountTone(n, section);
                return (
                  <td
                    key={d.date}
                    className={
                      "border border-line bg-washi-deep px-1 py-1.5 text-xs font-bold " +
                      (tone === "short" ? "text-mark-ng" : tone === "over" ? "text-ai" : "text-sumi")
                    }
                  >
                    {n}
                  </td>
                );
              })}
              <td className="border border-line bg-washi-deep" />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

export default async function AdminPeriodDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const period = await getPeriod(id);
  if (!period) notFound();

  const board = await getBoard(id);
  const days = daysInMonth(period.year, period.month);

  // 提出状況は「人」単位（両方担当の人も1人として数える）
  const people = new Map<string, BoardRow>();
  for (const section of SECTIONS) {
    for (const row of board.sections[section]) {
      const current = people.get(row.id);
      if (!current) {
        people.set(row.id, { ...row });
      } else {
        current.filled += row.filled;
      }
    }
  }
  const peopleRows = [...people.values()];
  const notSubmitted = peopleRows.filter((r) => !r.submitted_at);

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

      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-full bg-mark-ok-bg px-3 py-1 text-sm font-bold text-mark-ok">
          提出済 {peopleRows.length - notSubmitted.length} 名
        </span>
        <span className="rounded-full bg-mark-ng-bg px-3 py-1 text-sm font-bold text-mark-ng">
          未提出 {notSubmitted.length} 名
        </span>
        {notSubmitted.length > 0 && (
          <span className="text-xs text-sumi-soft">（{notSubmitted.map((r) => r.name).join("・")}）</span>
        )}
      </div>

      {SECTIONS.map((section) => (
        <SectionTable key={section} section={section} rows={board.sections[section]} days={days} periodId={id} />
      ))}

      <p className="text-xs text-sumi-soft">
        ○＝入れる／△＝入れるけど未確定／－＝入れない（スタッフは押していない）／×＝店長が「入れない」と入力。
        人数の色は <span className="font-bold text-mark-ng">赤＝不足</span>／黒＝適正／
        <span className="font-bold text-ai">青＝多い</span>（ランチ適正{SECTION_TARGET.lunch}名・ディナー適正
        {SECTION_TARGET.dinner}名）。
        スタッフ名をタップすると、店長が代わりに入力・修正でき、× もそこで入力できます。「*」は△のコメントつきです。
      </p>

      {board.comments.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-2 text-base font-bold">△ のコメント</h2>
          <ul className="divide-y divide-line text-sm">
            {board.comments.map((c, i) => (
              <li key={i} className="flex gap-3 py-2">
                <span className="w-12 shrink-0 font-bold text-sumi-soft">{Number(c.date.slice(8))}日</span>
                <span className="w-14 shrink-0 text-xs font-bold text-sumi-soft">
                  {SECTION_SHORT[c.section]}
                </span>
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
          {peopleRows.map((row) => (
            <li key={row.id} className="flex items-center justify-between py-2">
              <Link href={`/shift/${row.id}/${id}`} className="font-bold text-ai underline underline-offset-2">
                {row.name}
              </Link>
              <span className="flex items-center gap-3">
                <span className="text-xs text-sumi-soft">
                  {row.submitted_at ? formatJST(row.submitted_at) : `入力 ${row.filled} 件`}
                </span>
                <span
                  className={"rounded-full px-2 py-0.5 text-xs font-bold " + statusClass(statusOf(row))}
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
