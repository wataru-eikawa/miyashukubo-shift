"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { DayInfo } from "@/lib/date";
import { saveShift, type EntryInput } from "@/app/shift/actions";

type Availability = "available" | "conditional" | "unavailable";
type Entry = { availability: Availability | null; comment: string };

const MARKS: { value: Availability; mark: string; label: string; on: string; off: string }[] = [
  {
    value: "available",
    mark: "○",
    label: "勤務できる",
    on: "bg-mark-ok text-white border-mark-ok",
    off: "bg-white text-mark-ok border-line",
  },
  {
    value: "conditional",
    mark: "△",
    label: "条件つき",
    on: "bg-mark-maybe text-white border-mark-maybe",
    off: "bg-white text-mark-maybe border-line",
  },
  {
    value: "unavailable",
    mark: "×",
    label: "勤務できない",
    on: "bg-mark-ng text-white border-mark-ng",
    off: "bg-white text-mark-ng border-line",
  },
];

export default function ShiftEditor({
  userId,
  periodId,
  days,
  initial,
  editable,
  lockedMessage,
  isProxy,
}: {
  userId: string;
  periodId: string;
  days: DayInfo[];
  initial: Record<string, Entry>;
  editable: boolean;
  lockedMessage?: string;
  isProxy: boolean;
}) {
  const [entries, setEntries] = useState<Record<string, Entry>>(() => {
    const base: Record<string, Entry> = {};
    for (const d of days) base[d.date] = initial[d.date] ?? { availability: null, comment: "" };
    return base;
  });
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const filled = useMemo(
    () => days.filter((d) => entries[d.date]?.availability !== null).length,
    [days, entries],
  );
  const blank = days.length - filled;

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function setMark(date: string, value: Availability) {
    if (!editable) return;
    setDirty(true);
    setMessage(null);
    setEntries((prev) => {
      const current = prev[date];
      // 同じものをもう一度押したら未入力に戻す
      const next: Entry =
        current.availability === value
          ? { availability: null, comment: "" }
          : { availability: value, comment: value === "conditional" ? current.comment : "" };
      return { ...prev, [date]: next };
    });
  }

  function setComment(date: string, comment: string) {
    setDirty(true);
    setEntries((prev) => ({ ...prev, [date]: { ...prev[date], comment } }));
  }

  function bulk(kind: "allOk" | "allNg" | "weekdayOk" | "weekendNg" | "clear") {
    if (!editable) return;
    setDirty(true);
    setMessage(null);
    setEntries((prev) => {
      const next = { ...prev };
      for (const d of days) {
        const isWeekend = d.isRed || d.isBlue;
        if (kind === "allOk") next[d.date] = { availability: "available", comment: "" };
        else if (kind === "allNg") next[d.date] = { availability: "unavailable", comment: "" };
        else if (kind === "clear") next[d.date] = { availability: null, comment: "" };
        else if (kind === "weekdayOk" && !isWeekend) next[d.date] = { availability: "available", comment: "" };
        else if (kind === "weekendNg" && isWeekend) next[d.date] = { availability: "unavailable", comment: "" };
      }
      return next;
    });
  }

  function persist(submit: boolean) {
    if (!editable) return;
    if (submit && blank > 0) {
      const ok = window.confirm(
        "まだ入力していない日が " + blank + " 日あります。\nこのまま提出しますか？",
      );
      if (!ok) return;
    }
    const payload: EntryInput[] = days.map((d) => ({
      date: d.date,
      availability: entries[d.date].availability,
      comment: entries[d.date].comment,
    }));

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
        <div className="mb-4">
          <p className="label">まとめて入力</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("allOk")}>
              全日 ○
            </button>
            <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("allNg")}>
              全日 ×
            </button>
            <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("weekdayOk")}>
              平日 ○
            </button>
            <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("weekendNg")}>
              土日祝 ×
            </button>
            <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => bulk("clear")}>
              すべてクリア
            </button>
          </div>
        </div>
      )}

      <ul className="space-y-2">
        {days.map((d) => {
          const entry = entries[d.date];
          const dateColor = d.isRed ? "text-mark-ng" : d.isBlue ? "text-ai" : "text-sumi";
          return (
            <li
              key={d.date}
              className={"card px-3 py-2.5 " + (entry.availability === null ? "border-dashed" : "")}
            >
              <div className="flex items-center gap-3">
                <div className={"w-16 shrink-0 " + dateColor}>
                  <div className="flex items-baseline gap-1">
                    <span className="text-lg font-bold">{d.day}</span>
                    <span className="text-xs font-bold">{d.weekdayLabel}</span>
                  </div>
                  {d.holiday && <div className="text-[10px] leading-tight">{d.holiday}</div>}
                </div>

                <div className="flex flex-1 gap-1.5">
                  {MARKS.map((m) => {
                    const active = entry.availability === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        aria-pressed={active}
                        aria-label={d.day + "日 " + m.label}
                        disabled={!editable}
                        onClick={() => setMark(d.date, m.value)}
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

                <span className="w-10 shrink-0 text-right text-xs font-bold text-sumi-soft">
                  {entry.availability === null ? "未入力" : ""}
                </span>
              </div>

              {entry.availability === "conditional" && (
                <div className="mt-2">
                  <input
                    type="text"
                    className="field text-sm"
                    maxLength={100}
                    placeholder="例：17時以降なら可 / 昼のみ可 / 要相談"
                    value={entry.comment}
                    disabled={!editable}
                    onChange={(e) => setComment(d.date, e.target.value)}
                  />
                </div>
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
              入力済 {filled} 日 / 全 {days.length} 日
              {blank > 0 && <span className="text-mark-ng">（未入力 {blank} 日）</span>}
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
                {pending ? "処理中..." : "希望を提出する"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
