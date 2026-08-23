"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { DayInfo } from "@/lib/date";
import { SECTION_SHORT, type Section } from "@/lib/db";
import { saveShift, type EntryInput } from "@/app/shift/actions";

type Availability = "available" | "conditional" | "unavailable";
type Entry = { availability: Availability | null; comment: string };
type Entries = Record<Section, Record<string, Entry>>;

const MARKS: { value: Availability; mark: string; label: string; on: string; off: string }[] = [
  {
    value: "available",
    mark: "○",
    label: "シフトに入れる",
    on: "bg-mark-ok text-white border-mark-ok",
    off: "bg-white text-mark-ok border-line",
  },
  {
    value: "conditional",
    mark: "△",
    label: "入れるけど未確定",
    on: "bg-mark-maybe text-white border-mark-maybe",
    off: "bg-white text-mark-maybe border-line",
  },
  {
    value: "unavailable",
    mark: "×",
    label: "入れない（店長のみ）",
    on: "bg-mark-ng text-white border-mark-ng",
    off: "bg-white text-mark-ng border-line",
  },
];

const EMPTY: Entry = { availability: null, comment: "" };

export default function ShiftEditor({
  userId,
  periodId,
  days,
  sections,
  initial,
  editable,
  lockedMessage,
  isProxy,
  isAdmin,
  submitted,
}: {
  userId: string;
  periodId: string;
  days: DayInfo[];
  sections: Section[];
  initial: Record<string, Record<string, Entry>>;
  editable: boolean;
  lockedMessage?: string;
  isProxy: boolean;
  /** 店長かどうか。× を入力できるのは店長だけ。 */
  isAdmin: boolean;
  /** すでに提出済みか。締切前なら何度でも出し直せる。 */
  submitted: boolean;
}) {
  const marks = isAdmin ? MARKS : MARKS.filter((m) => m.value !== "unavailable");
  const [entries, setEntries] = useState<Entries>(() => {
    const base = { lunch: {}, dinner: {} } as Entries;
    for (const section of sections) {
      for (const d of days) {
        base[section][d.date] = initial[section]?.[d.date] ?? { ...EMPTY };
      }
    }
    return base;
  });
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const total = days.length * sections.length;
  const filled = useMemo(
    () =>
      sections.reduce(
        (sum, section) => sum + days.filter((d) => entries[section][d.date]?.availability !== null).length,
        0,
      ),
    [days, entries, sections],
  );
  const blank = total - filled;
  const multi = sections.length > 1;

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function setMark(section: Section, date: string, value: Availability) {
    if (!editable) return;
    setDirty(true);
    setMessage(null);
    setEntries((prev) => {
      const current = prev[section][date];
      // 同じものをもう一度押したら未入力に戻す
      const next: Entry =
        current.availability === value
          ? { ...EMPTY }
          : { availability: value, comment: value === "conditional" ? current.comment : "" };
      return { ...prev, [section]: { ...prev[section], [date]: next } };
    });
  }

  function setComment(section: Section, date: string, comment: string) {
    setDirty(true);
    setEntries((prev) => ({
      ...prev,
      [section]: { ...prev[section], [date]: { ...prev[section][date], comment } },
    }));
  }

  function bulk(kind: "allOk" | "allNg" | "weekdayOk" | "weekendOk" | "clear") {
    if (!editable) return;
    if (kind === "allNg" && !isAdmin) return;
    setDirty(true);
    setMessage(null);
    setEntries((prev) => {
      const next = { ...prev } as Entries;
      for (const section of sections) {
        const map = { ...next[section] };
        for (const d of days) {
          const isWeekend = d.isRed || d.isBlue;
          if (kind === "allOk") map[d.date] = { availability: "available", comment: "" };
          else if (kind === "allNg") map[d.date] = { availability: "unavailable", comment: "" };
          else if (kind === "clear") map[d.date] = { ...EMPTY };
          else if (kind === "weekdayOk" && !isWeekend) map[d.date] = { availability: "available", comment: "" };
          else if (kind === "weekendOk" && isWeekend) map[d.date] = { availability: "available", comment: "" };
        }
        next[section] = map;
      }
      return next;
    });
  }

  function persist(submit: boolean) {
    if (!editable) return;
    if (submit) {
      // 押していない日は「入れない」という意思表示なので、未入力の警告は出さない
      const ok = window.confirm(
        (submitted ? "この内容で出し直します。\n" : "この内容で提出します。\n") +
          "選んでいない日は「シフトに入れない」として扱われます。\nよろしいですか？",
      );
      if (!ok) return;
    }
    const payload: EntryInput[] = sections.flatMap((section) =>
      days.map((d) => ({
        date: d.date,
        section,
        availability: entries[section][d.date].availability,
        comment: entries[section][d.date].comment,
      })),
    );

    startTransition(async () => {
      const result = await saveShift(userId, periodId, payload, submit);
      if (result.error) {
        setMessage({ kind: "error", text: result.error });
      } else {
        setDirty(false);
        setMessage({ kind: "ok", text: result.ok ?? "保存しました。" });
      }
    });
  }

  function MarkRow({ section, date, day }: { section: Section; date: string; day: number }) {
    const entry = entries[section][date] ?? EMPTY;
    return (
      <div className="flex items-center gap-2">
        {multi && (
          <span className="w-14 shrink-0 text-xs font-bold text-sumi-soft">{SECTION_SHORT[section]}</span>
        )}
        <div className="flex flex-1 gap-1.5">
          {marks.map((m) => {
            const active = entry.availability === m.value;
            return (
              <button
                key={m.value}
                type="button"
                aria-pressed={active}
                aria-label={`${day}日 ${SECTION_SHORT[section]} ${m.label}`}
                disabled={!editable}
                onClick={() => setMark(section, date, m.value)}
                className={
                  "min-h-11 flex-1 rounded-lg border text-lg font-bold " +
                  (active ? m.on : m.off) +
                  (editable ? "" : " opacity-60")
                }
              >
                {m.mark}
              </button>
            );
          })}
        </div>
        <span className="w-12 shrink-0 text-right text-[11px] font-bold text-sumi-soft">
          {entry.availability === null ? "入れない" : ""}
        </span>
      </div>
    );
  }

  return (
    <div className="pb-44">
      {!editable && lockedMessage && (
        <p className="mb-4 rounded-xl border border-line bg-washi-deep px-4 py-3 text-sm font-bold text-sumi-soft">
          {lockedMessage}
        </p>
      )}

      {isProxy && editable && (
        <p className="mb-4 rounded-xl border border-line bg-mark-ng-bg px-4 py-3 text-sm font-bold text-shu">
          店長として代理で編集しています。変更内容は記録されます。
        </p>
      )}

      {editable && (
        <div className="mb-4 rounded-xl border border-line bg-white px-4 py-3 text-sm">
          <p className="font-bold">入力のしかた</p>
          <ul className="mt-1 space-y-0.5 text-sumi-soft">
            <li>
              <span className="font-bold text-mark-ok">○</span> シフトに入れる日
            </li>
            <li>
              <span className="font-bold text-mark-maybe">△</span> 入れるけど、まだ確定ではない日
            </li>
            <li>
              <span className="font-bold">押さない</span> ＝ その日は入れない
            </li>
            {isAdmin && (
              <li>
                <span className="font-bold text-mark-ng">×</span>{" "}
                入れないことを明示（店長のみ入力できます）
              </li>
            )}
          </ul>
        </div>
      )}

      {multi && (
        <p className="mb-4 rounded-xl border border-line bg-ai-light px-4 py-3 text-sm font-bold text-ai">
          ランチとディナーの両方を担当しています。日ごとに、それぞれ選んでください。
        </p>
      )}

      {editable && (
        <div className="mb-4">
          <p className="label">まとめて入力{multi && "（ランチ・ディナー両方に反映されます）"}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("allOk")}>
              全日 ○
            </button>
            <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("weekdayOk")}>
              平日 ○
            </button>
            <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("weekendOk")}>
              土日祝 ○
            </button>
            {isAdmin && (
              <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("allNg")}>
                全日 ×
              </button>
            )}
            <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("clear")}>
              すべてクリア
            </button>
          </div>
        </div>
      )}

      <ul className="space-y-2">
        {days.map((d) => {
          const dateColor = d.isRed ? "text-mark-ng" : d.isBlue ? "text-ai" : "text-sumi";
          const anyBlank = sections.some((s) => entries[s][d.date]?.availability === null);
          return (
            <li key={d.date} className={"card px-3 py-2.5 " + (anyBlank ? "border-dashed" : "")}>
              <div className={multi ? "space-y-2" : "flex items-center gap-3"}>
                <div className={`${multi ? "" : "w-16 shrink-0"} ${dateColor}`}>
                  <div className="flex items-baseline gap-1">
                    <span className="text-lg font-bold">{d.day}</span>
                    <span className="text-xs font-bold">{d.weekdayLabel}</span>
                    {d.holiday && <span className="text-[10px]">{d.holiday}</span>}
                  </div>
                </div>

                {multi ? (
                  <div className="space-y-2">
                    {sections.map((section) => (
                      <MarkRow key={section} section={section} date={d.date} day={d.day} />
                    ))}
                  </div>
                ) : (
                  <div className="flex-1">
                    <MarkRow section={sections[0]} date={d.date} day={d.day} />
                  </div>
                )}
              </div>

              {sections.map((section) =>
                entries[section][d.date]?.availability === "conditional" ? (
                  <div key={`c-${section}`} className="mt-2">
                    <input
                      type="text"
                      className="field text-sm"
                      maxLength={100}
                      placeholder={
                        (multi ? `${SECTION_SHORT[section]}／` : "") + "例：17時以降なら可 / 要相談"
                      }
                      value={entries[section][d.date].comment}
                      disabled={!editable}
                      onChange={(e) => setComment(section, d.date, e.target.value)}
                    />
                  </div>
                ) : null,
              )}
            </li>
          );
        })}
      </ul>

      {editable && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white px-4 py-3">
          <div className="mx-auto w-full max-w-md">
            {message && (
              <p
                className={
                  "mb-2 rounded-lg px-3 py-2 text-sm font-bold " +
                  (message.kind === "ok" ? "bg-mark-ok-bg text-mark-ok" : "bg-mark-ng-bg text-mark-ng")
                }
              >
                {message.text}
              </p>
            )}
            <p className="mb-2 text-center text-xs font-bold text-sumi-soft">
              入れる日：{filled} / {total}
              <span className="ml-1 font-normal">（残り {blank} は「入れない」）</span>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-ghost flex-1"
                disabled={pending}
                onClick={() => persist(false)}
              >
                保存
              </button>
              <button
                type="button"
                className="btn btn-accent flex-[1.4]"
                disabled={pending}
                onClick={() => persist(true)}
              >
                {pending ? "処理中..." : submitted ? "変更して再提出する" : "希望を提出する"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
