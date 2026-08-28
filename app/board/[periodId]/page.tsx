import Link from "next/link";
import { notFound } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import BoardViewer from "@/components/BoardViewer";
import { requireUser } from "@/lib/auth";
import { headcountTone, SECTIONS, SECTION_LABEL, SECTION_SHORT, SECTION_TARGET, type Section } from "@/lib/db";
import { daysInMonth, formatJST, type DayInfo } from "@/lib/date";
import { AVAILABILITY_MARK, getBoard, getPeriod, isClosedForStaff, type BoardRow } from "@/lib/shift";

export const dynamic = "force-dynamic";

/** 印刷のときだけ、横スクロールの枠と固定列を解除して表全体を出す */
const BOARD_CSS = `
@media print {
  @page { size: A4 landscape; margin: 8mm; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { background: #fff !important; }
  header, nav, .no-print { display: none !important; }
  main { padding: 0 !important; max-width: none !important; }
  .board-scroll { overflow: visible !important; }
  .print-title { display: block !important; margin-bottom: 4mm; }
  .card { border: none !important; }
  table { font-size: 8pt !important; }
}
`;

function SectionTable({
  section,
  rows,
  days,
  meId,
}: {
  section: Section;
  rows: BoardRow[];
  days: DayInfo[];
  meId: string;
}) {
  if (rows.length === 0) return null;

  const okCount = (date: string) => rows.filter((r) => r.entries[date]?.availability === "available").length;

  return (
    <section className="card p-4">
      <h2 className="mb-3 text-base font-bold">
        {SECTION_LABEL[section]}
        <span className="ml-2 text-xs font-normal text-sumi-soft">{rows.length}名</span>
      </h2>

      <div className="board-scroll -mx-4 overflow-x-auto px-4">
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
            {rows.map((row) => {
              const isMe = row.id === meId;
              const status = row.submitted_at ? "提出済" : row.filled > 0 ? "入力途中" : "未提出";
              return (
                <tr key={row.id} className={isMe ? "bg-ai-light/40" : undefined}>
                  <th
                    className={
                      "sticky left-0 z-10 border border-line px-2 py-1.5 text-left font-bold " +
                      (isMe ? "bg-ai-light" : "bg-white")
                    }
                  >
                    {row.name}
                    {isMe && <span className="ml-1 text-[10px] font-bold text-ai">（あなた）</span>}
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
                        title={isMe ? entry?.comment || undefined : undefined}
                        className={"border border-line px-1 py-1.5 font-bold " + cls}
                      >
                        {entry ? AVAILABILITY_MARK[entry.availability] : "－"}
                      </td>
                    );
                  })}
                  <td className="border border-line px-2 py-1.5 text-xs font-bold">
                    <span
                      className={
                        status === "提出済"
                          ? "text-mark-ok"
                          : status === "入力途中"
                            ? "text-mark-maybe"
                            : "text-mark-ng"
                      }
                    >
                      {status}
                    </span>
                  </td>
                </tr>
              );
            })}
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

export default async function BoardPage({ params }: { params: Promise<{ periodId: string }> }) {
  const { periodId } = await params;
  const me = await requireUser();
  const isAdmin = me.role === "admin";

  const period = await getPeriod(periodId);
  if (!period) notFound();
  if (!isAdmin && period.status === "draft") notFound();

  const board = await getBoard(periodId);
  const days = daysInMonth(period.year, period.month);
  const closed = isClosedForStaff(period);

  // 自分以外の△コメントは表示しない（個人の事情が書かれていることがあるため）
  const myComments = SECTIONS.flatMap((section) =>
    board.sections[section]
      .filter((row) => row.id === me.id)
      .flatMap((row) =>
        Object.entries(row.entries)
          .filter(([, e]) => e.availability === "conditional" && e.comment)
          .map(([date, e]) => ({ section, date, comment: e.comment })),
      ),
  ).sort((a, b) => a.date.localeCompare(b.date));

  const monthLabel = `${period.year}年${period.month}月`;

  // 画像・PDF用に、表の中身をそのまま描ける形に変換しておく
  const canvasDays = days.map((d) => ({
    day: d.day,
    weekdayLabel: d.weekdayLabel,
    isRed: d.isRed,
    isBlue: d.isBlue,
  }));

  const toCanvasSection = (section: Section) => ({
    label: SECTION_LABEL[section],
    target: SECTION_TARGET[section],
    rows: board.sections[section].map((row) => ({
      name: row.name,
      isMe: row.id === me.id,
      status: row.submitted_at ? "提出済" : row.filled > 0 ? "入力途中" : "未提出",
      marks: days.map((d) => {
        const entry = row.entries[d.date];
        return entry ? AVAILABILITY_MARK[entry.availability] : null;
      }),
    })),
    okCounts: days.map(
      (d) => board.sections[section].filter((r) => r.entries[d.date]?.availability === "available").length,
    ),
  });

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: BOARD_CSS }} />

      <AppHeader
        title="みんなのシフト状況"
        subtitle={`${monthLabel}／${me.name} さん`}
        backHref={isAdmin ? "/admin" : "/shift"}
      />

      <main className="mx-auto w-full max-w-3xl px-4 py-5">
        <div className="card mb-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xl font-bold">{monthLabel}</p>
              <p className="text-xs text-sumi-soft">
                {closed ? "受付は終了しました" : `提出締切：${formatJST(period.deadline)}`}
              </p>
            </div>
            {!closed && (
              <Link href={`/shift/${me.id}/${periodId}`} className="btn btn-primary px-4 py-2 text-sm">
                自分の希望を入力する
              </Link>
            )}
          </div>
          <p className="mt-3 border-t border-line pt-3 text-xs text-sumi-soft">
            ○ 入れる ／ △ 入れるけど未確定
            <br />
            人数の色：<span className="font-bold text-mark-ng">赤＝人が足りない</span> ／ 黒＝適正 ／{" "}
            <span className="font-bold text-ai">青＝多い</span>
          </p>
        </div>

        <BoardViewer
          monthLabel={monthLabel}
          days={canvasDays}
          sectionData={{ lunch: toCanvasSection("lunch"), dinner: toCanvasSection("dinner") }}
          lunch={<SectionTable section="lunch" rows={board.sections.lunch} days={days} meId={me.id} />}
          dinner={<SectionTable section="dinner" rows={board.sections.dinner} days={days} meId={me.id} />}
        />

        {myComments.length > 0 && (
          <section className="card mt-4 p-4">
            <h2 className="mb-2 text-base font-bold">自分が書いた △ のメモ</h2>
            <ul className="divide-y divide-line text-sm">
              {myComments.map((c, i) => (
                <li key={i} className="flex gap-3 py-2">
                  <span className="w-12 shrink-0 font-bold text-sumi-soft">{Number(c.date.slice(8))}日</span>
                  <span className="w-14 shrink-0 text-xs font-bold text-sumi-soft">
                    {SECTION_SHORT[c.section]}
                  </span>
                  <span className="flex-1">{c.comment}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="no-print mt-4 text-xs text-sumi-soft">
          この画面は見るだけです。変更できるのは自分の希望だけで、上の「自分の希望を入力する」から行えます。
          ほかの人が △ に書いたメモは表示されません。
        </p>
      </main>
    </>
  );
}
