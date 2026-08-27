import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  // ビルド時に環境変数が無い場合でも落ちないよう、実行時にだけ検証する
  console.warn("DATABASE_URL が設定されていません。");
}

// ビルド時など環境変数が無い場面でも読み込めるよう、形式だけ正しいダミーを使う
export const sql = neon(process.env.DATABASE_URL || "postgresql://user:pass@example.neon.tech/db");

export type Role = "staff" | "admin";
export type Availability = "available" | "conditional" | "unavailable";
export type PeriodStatus = "draft" | "open" | "closed";

/** 営業区分。1人が両方に所属できる（例：ランチもディナーも入る人）。 */
export type Section = "lunch" | "dinner";

export const SECTIONS: Section[] = ["lunch", "dinner"];

export const SECTION_LABEL: Record<Section, string> = {
  lunch: "ランチ営業",
  dinner: "ディナー営業",
};

export const SECTION_SHORT: Record<Section, string> = {
  lunch: "ランチ",
  dinner: "ディナー",
};

export function isSection(value: unknown): value is Section {
  return value === "lunch" || value === "dinner";
}

/** 営業区分ごとの適正人数。人数を変えるときはここだけ直せばよい。 */
export const SECTION_TARGET: Record<Section, number> = {
  lunch: 4,
  dinner: 3,
};

export type Headcount = "short" | "ok" | "over";

/** その日の出勤人数が、適正人数に対して足りないか・ちょうどか・多いか */
export function headcountTone(count: number, section: Section): Headcount {
  const target = SECTION_TARGET[section];
  if (count < target) return "short";
  if (count > target) return "over";
  return "ok";
}

export type User = {
  id: string;
  name: string;
  login_id: string;
  role: Role;
  display_order: number;
  is_active: boolean;
  has_password: boolean;
  in_lunch: boolean;
  in_dinner: boolean;
};

/** そのスタッフが希望を出す営業区分。両方所属なら2つ返る。 */
export function sectionsOf(user: Pick<User, "in_lunch" | "in_dinner">): Section[] {
  const out: Section[] = [];
  if (user.in_lunch) out.push("lunch");
  if (user.in_dinner) out.push("dinner");
  return out;
}

export type ShiftPeriod = {
  id: string;
  year: number;
  month: number;
  start_date: string;
  deadline: string;
  status: PeriodStatus;
};
