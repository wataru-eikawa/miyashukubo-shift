import { notFound } from "next/navigation";
import PrintControls from "@/components/PrintControls";
import { requireAdmin } from "@/lib/auth";
import { headcountTone, SECTIONS, SECTION_LABEL, SECTION_SHORT, SECTION_TARGET, type Section } from "@/lib/db";
import { daysInMonth, formatJST, type DayInfo } from "@/lib/date";
import { AVAILABILITY_MARK, getBoard, getPeriod, type BoardRow } from "@/lib/shift";

export const dynamic = "force-dynamic";

const SHEET_CSS = `
@page { size: A4 landscape; margin: 8mm; }

.sheet, .sheet * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }

.sheet {
  width: 281mm;
  margin: 0 auto;
  background: #fff;
  color: #000;
  font-size: 9pt;
  line-height: 1.25;
}

.sheet-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 8mm; margin-bottom: 2.5mm; }
.sheet-title { font-size: 15pt; font-weight: 700; letter-spacing: 0.08em; }
.sheet-sub { font-size: 8pt; color: #444; }
.sheet-meta { text-align: right; font-size: 8pt; color: #444; white-space: nowrap; }

.block { margin-bottom: 3mm; break-inside: avoid; }
.block-title {
  font-size: 10pt; font-weight: 700; letter-spacing: 0.05em;
  border-left: 1.2mm solid #333; padding-left: 2mm; margin-bottom: 1.2mm;
}
.block-title .n { font-size: 7.5pt; font-weight: 400; color: #555; margin-left: 2mm; }

.sheet table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.sheet th, .sheet td { border: 0.3mm solid #555; text-align: center; padding: 0.5mm 0; }

.sheet col.c-name { width: 24mm; }
.sheet col.c-sum { width: 12mm; }

.sheet th.name, .sheet td.name {
  text-align: left;
  padding-left: 1.5mm;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
}

.sheet thead th { background: #eee; font-weight: 700; }
.sheet .dnum { font-size: 8.5pt; font-weight: 700; }
.sheet .dwk { font-size: 6.5pt; }
.sheet .sat { background: #dde8f2; }
.sheet .sun { background: #f6dcda; }
.sheet .hol-name { font-size: 5pt; line-height: 1; }

.sheet td.mark { font-size: 10pt; font-weight: 700; height: 6.8mm; }
.sheet td.ok { background: #e8f3ed; }
.sheet td.maybe { background: #fbf1dc; }
.sheet td.ng { background: #f9e7e5; }
.sheet td.none { color: #999; }
.sheet td.mark .star { font-size: 6pt; vertical-align: super; }

.sheet tfoot td { background: #f4f4f4; font-size: 8pt; font-weight: 700; height: 5.6mm; }
.sheet tfoot td.short { color: #c0453b; }
.sheet tfoot td.over { color: #24455f; }
.sheet .target { font-size: 6.5pt; font-weight: 400; color: #555; }

.sheet-legend { margin-top: 1.5mm; font-size: 8pt; display: flex; gap: 5mm; flex-wrap: wrap; }
.sheet-notes { margin-top: 2mm; font-size: 8pt; break-inside: avoid; }
.sheet-notes h2 { font-size: 9pt; font-weight: 700; margin-bottom: 1mm; }
.sheet-notes ul { columns: 2; column-gap: 8mm; }
.sheet-notes li { break-inside: avoid; margin-bottom: 0.8mm; }
.sheet-notes .who { font-weight: 700; }
.sheet-notes .sec { color: #555; font-size: 7pt; }

html.sheet-dense .sheet { font-size: 7.5pt; }
html.sheet-dense .sheet td.mark { font-size: 8.5pt; height: 5.4mm; }
html.sheet-dense .sheet .dnum { font-size: 7.5pt; }
html.sheet-dense .sheet tfoot td { height: 4.6mm; }

@media print {
  .no-print { display: none !important; }
  body { background: #fff !important; }
  .sheet { width: auto; }
}
`;

function SectionBlock({
  section,
  rows,
  days,
}: {
  section: Section;
  rows: BoardRow[];
  days: DayInfo[];
}) {
  const countFor = (date: string, kind: "available" | "conditional") =>
    rows.filter((r) => r.entries[date]?.availability === kind).length;

  return (
    <div className="block">
      <div className="block-title">
        {SECTION_LABEL[section]}
        <span className="n">{rows.length}名</span>
      </div>

      {rows.length === 0 ? (
        <div style={{ fontSize: "8pt", color: "#666" }}>担当スタッフが登録されていません。</div>
      ) : (
        <table>
          <colgroup>
            <col className="c-name" />
            {days.map((d) => (
              <col key={d.date} />
            ))}
            <col className="c-sum" />
          </colgroup>

          <thead>
            <tr>
              <th className="name">スタッフ</th>
              {days.map((d) => (
                <th key={d.date} className={d.isRed ? "sun" : d.isBlue ? "sat" : undefined}>
                  <div className="dnum">{d.day}</div>
                  <div className="dwk">{d.weekdayLabel}</div>
                  {d.holiday && <div className="hol-name">祝</div>}
                </th>
              ))}
              <th>○の数</th>
            </tr>
          </thead>

          <tbody>
            {rows.map((row) => {
              const okCount = days.filter((d) => row.entries[d.date]?.availability === "available").length;
              return (
                <tr key={row.id}>
                  <td className="name">{row.name}</td>
                  {days.map((d) => {
                    const entry = row.entries[d.date];
                    const cls = !entry
                      ? "none"
                      : entry.availability === "available"
                        ? "ok"
                        : entry.availability === "conditional"
                          ? "maybe"
                          : "ng";
                    return (
                      <td key={d.date} className={`mark ${cls}`}>
                        {entry ? AVAILABILITY_MARK[entry.availability] : "－"}
                        {entry?.comment ? <span className="star">*</span> : null}
                      </td>
                    );
                  })}
                  <td className="mark">{okCount}</td>
                </tr>
              );
            })}
          </tbody>

          <tfoot>
            <tr>
              <td className="name">
                ○ 入れる人数<span className="target">（適正{SECTION_TARGET[section]}名）</span>
              </td>
              {days.map((d) => {
                const n = countFor(d.date, "available");
                const tone = headcountTone(n, section);
                return (
                  <td key={d.date} className={tone === "ok" ? undefined : tone}>
                    {n}
                  </td>
                );
              })}
              <td />
            </tr>
            <tr>
              <td className="name">△ 未確定</td>
              {days.map((d) => (
                <td key={d.date}>{countFor(d.date, "conditional") || ""}</td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}

export default async function PrintPage({ params }: { params: Promise<{ periodId: string }> }) {
  await requireAdmin();

  const { periodId } = await params;
  const period = await getPeriod(periodId);
  if (!period) notFound();

  const board = await getBoard(periodId);
  const days = daysInMonth(period.year, period.month);

  const notSubmitted = new Map<string, string>();
  for (const section of SECTIONS) {
    for (const row of board.sections[section]) {
      if (!row.submitted_at) notSubmitted.set(row.id, row.name);
    }
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: SHEET_CSS }} />

      <main className="mx-auto w-full max-w-[300mm] px-4 py-5">
        <PrintControls backHref={`/admin/periods/${periodId}`} />

        <div className="sheet">
          <div className="sheet-head">
            <div>
              <div className="sheet-title">
                宮宿房　{period.year}年{period.month}月　シフト希望表
              </div>
              <div className="sheet-sub">
                ○ 入れる　／　△ 入れるけど未確定（下の備考参照）　／　× 入れない（店長入力）　／　空欄 入れない
                <br />
                人数の色：<span style={{ color: "#c0453b", fontWeight: 700 }}>赤＝不足</span>
                {"　黒＝適正　"}
                <span style={{ color: "#24455f", fontWeight: 700 }}>青＝多い</span>
              </div>
            </div>
            <div className="sheet-meta">
              提出締切：{formatJST(period.deadline)}
              <br />
              出力日：{formatJST(new Date())}
            </div>
          </div>

          {SECTIONS.map((section) => (
            <SectionBlock key={section} section={section} rows={board.sections[section]} days={days} />
          ))}

          {board.comments.length > 0 && (
            <div className="sheet-notes">
              <h2>備考（△の条件）　※表の「*」印がついた日</h2>
              <ul>
                {board.comments.map((c, i) => (
                  <li key={i}>
                    {Number(c.date.slice(8))}日　<span className="sec">{SECTION_SHORT[c.section]}</span>{" "}
                    <span className="who">{c.name}</span>　{c.comment}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="sheet-legend">
            <span>提出済：{board.staffCount - notSubmitted.size}名</span>
            <span>未提出：{notSubmitted.size}名</span>
            {notSubmitted.size > 0 && <span>（未提出：{[...notSubmitted.values()].join("・")}）</span>}
          </div>
        </div>
      </main>
    </>
  );
}
