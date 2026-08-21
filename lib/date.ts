import { holidayName } from "./holidays";

export const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

export type DayInfo = {
  date: string; // YYYY-MM-DD
  day: number;
  weekday: number; // 0=日
  weekdayLabel: string;
  holiday: string | null;
  /** 日曜・祝日 */
  isRed: boolean;
  /** 土曜 */
  isBlue: boolean;
};

export function daysInMonth(year: number, month: number): DayInfo[] {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const out: DayInfo[] = [];
  for (let day = 1; day <= last; day++) {
    const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const holiday = holidayName(date);
    out.push({
      date,
      day,
      weekday,
      weekdayLabel: WEEKDAY_JA[weekday],
      holiday,
      isRed: weekday === 0 || holiday !== null,
      isBlue: weekday === 6,
    });
  }
  return out;
}

/** Date（DBから来る値も含む）を YYYY-MM-DD に正規化 */
export function toISODate(value: string | Date): string {
  if (value instanceof Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
      value.getDate(),
    ).padStart(2, "0")}`;
  }
  return String(value).slice(0, 10);
}

const JST_OFFSET_MIN = 9 * 60;

/** 日本時間での表示（例：2026年8月25日 23:59） */
export function formatJST(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  const jst = new Date(d.getTime() + (JST_OFFSET_MIN + d.getTimezoneOffset()) * 60 * 1000);
  return `${jst.getFullYear()}年${jst.getMonth() + 1}月${jst.getDate()}日 ${String(
    jst.getHours(),
  ).padStart(2, "0")}:${String(jst.getMinutes()).padStart(2, "0")}`;
}

/** 日本時間での日付部分・時刻部分（input[type=date/time] 用） */
export function jstParts(value: string | Date): { date: string; time: string } {
  const d = value instanceof Date ? value : new Date(value);
  const jst = new Date(d.getTime() + (JST_OFFSET_MIN + d.getTimezoneOffset()) * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${jst.getFullYear()}-${pad(jst.getMonth() + 1)}-${pad(jst.getDate())}`,
    time: `${pad(jst.getHours())}:${pad(jst.getMinutes())}`,
  };
}

/** 現在の日本時間 */
export function nowJST(): Date {
  const now = new Date();
  return new Date(now.getTime() + (JST_OFFSET_MIN + now.getTimezoneOffset()) * 60 * 1000);
}
