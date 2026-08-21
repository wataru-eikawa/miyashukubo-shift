/**
 * 日本の祝日判定（振替休日・国民の休日を含む）。
 * 外部APIに依存せず、その場で算出する。
 */

function nthMonday(year: number, month: number, nth: number): number {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=日
  const firstMonday = 1 + ((8 - first) % 7);
  return firstMonday + (nth - 1) * 7;
}

function vernalEquinox(year: number): number {
  return Math.floor(20.8431 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
}

function autumnalEquinox(year: number): number {
  return Math.floor(23.2488 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
}

/** その年の固定・移動祝日（振替前）を Map<"MM-DD", 名称> で返す */
function baseHolidays(year: number): Map<string, string> {
  const key = (m: number, d: number) => `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const m = new Map<string, string>();
  m.set(key(1, 1), "元日");
  m.set(key(1, nthMonday(year, 1, 2)), "成人の日");
  m.set(key(2, 11), "建国記念の日");
  m.set(key(2, 23), "天皇誕生日");
  m.set(key(3, vernalEquinox(year)), "春分の日");
  m.set(key(4, 29), "昭和の日");
  m.set(key(5, 3), "憲法記念日");
  m.set(key(5, 4), "みどりの日");
  m.set(key(5, 5), "こどもの日");
  m.set(key(7, nthMonday(year, 7, 3)), "海の日");
  m.set(key(8, 11), "山の日");
  m.set(key(9, nthMonday(year, 9, 3)), "敬老の日");
  m.set(key(9, autumnalEquinox(year)), "秋分の日");
  m.set(key(10, nthMonday(year, 10, 2)), "スポーツの日");
  m.set(key(11, 3), "文化の日");
  m.set(key(11, 23), "勤労感謝の日");
  return m;
}

const cache = new Map<number, Map<string, string>>();

function holidaysOfYear(year: number): Map<string, string> {
  const cached = cache.get(year);
  if (cached) return cached;

  const base = baseHolidays(year);
  const result = new Map(base);

  // 振替休日：祝日が日曜の場合、その後の最初の平日を休日にする
  for (const [md] of base) {
    const [mm, dd] = md.split("-").map(Number);
    const d = new Date(Date.UTC(year, mm - 1, dd));
    if (d.getUTCDay() === 0) {
      const next = new Date(d);
      do {
        next.setUTCDate(next.getUTCDate() + 1);
      } while (result.has(fmtMD(next)));
      result.set(fmtMD(next), "振替休日");
    }
  }

  // 国民の休日：祝日に挟まれた平日（例：敬老の日と秋分の日の間）
  for (let month = 1; month <= 12; month++) {
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= days; day++) {
      const d = new Date(Date.UTC(year, month - 1, day));
      if (result.has(fmtMD(d)) || d.getUTCDay() === 0) continue;
      const prev = new Date(d);
      prev.setUTCDate(prev.getUTCDate() - 1);
      const next = new Date(d);
      next.setUTCDate(next.getUTCDate() + 1);
      if (result.has(fmtMD(prev)) && result.has(fmtMD(next))) {
        result.set(fmtMD(d), "国民の休日");
      }
    }
  }

  cache.set(year, result);
  return result;
}

function fmtMD(d: Date): string {
  return `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** "2026-09-23" のような日付文字列に対する祝日名。祝日でなければ null */
export function holidayName(isoDate: string): string | null {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return null;
  return holidaysOfYear(y).get(`${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`) ?? null;
}
