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

export type User = {
  id: string;
  name: string;
  login_id: string;
  role: Role;
  display_order: number;
  is_active: boolean;
  has_password: boolean;
};

export type ShiftPeriod = {
  id: string;
  year: number;
  month: number;
  start_date: string;
  deadline: string;
  status: PeriodStatus;
};
