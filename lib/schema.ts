import "server-only";
import { randomInt } from "node:crypto";
import { sql } from "./db";
import { hashSecret } from "./auth";

/** テーブル定義。何度実行しても安全（IF NOT EXISTS）。 */
export const SCHEMA_STATEMENTS: string[] = [
  `CREATE EXTENSION IF NOT EXISTS pgcrypto`,

  `CREATE TABLE IF NOT EXISTS users (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     name text NOT NULL,
     login_id text NOT NULL UNIQUE,
     password_hash text,
     role text NOT NULL DEFAULT 'staff' CHECK (role IN ('staff','admin')),
     display_order integer NOT NULL DEFAULT 0,
     is_active boolean NOT NULL DEFAULT true,
     session_version integer NOT NULL DEFAULT 0,
     failed_attempts integer NOT NULL DEFAULT 0,
     locked_until timestamptz,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,

  `CREATE TABLE IF NOT EXISTS registration_tokens (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     token_hash text NOT NULL,
     expires_at timestamptz NOT NULL,
     used_at timestamptz,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_registration_tokens_user ON registration_tokens(user_id)`,

  `CREATE TABLE IF NOT EXISTS shift_periods (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     year integer NOT NULL,
     month integer NOT NULL,
     start_date date NOT NULL,
     deadline timestamptz NOT NULL,
     status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','closed')),
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now(),
     UNIQUE (year, month)
   )`,

  `CREATE TABLE IF NOT EXISTS shift_requests (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     shift_period_id uuid NOT NULL REFERENCES shift_periods(id) ON DELETE CASCADE,
     shift_date date NOT NULL,
     availability text NOT NULL CHECK (availability IN ('available','conditional','unavailable')),
     comment text,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now(),
     UNIQUE (user_id, shift_period_id, shift_date)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_shift_requests_period ON shift_requests(shift_period_id)`,

  `CREATE TABLE IF NOT EXISTS shift_submissions (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     shift_period_id uuid NOT NULL REFERENCES shift_periods(id) ON DELETE CASCADE,
     submitted_at timestamptz,
     updated_at timestamptz NOT NULL DEFAULT now(),
     UNIQUE (user_id, shift_period_id)
   )`,

  `CREATE TABLE IF NOT EXISTS audit_logs (
     id bigserial PRIMARY KEY,
     actor_user_id uuid,
     action text NOT NULL,
     target_user_id uuid,
     detail jsonb NOT NULL DEFAULT '{}'::jsonb,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC)`,
];

export const INITIAL_STAFF = ["山本", "荒川", "水谷", "山口", "Diana", "酒井", "橋爪", "永井"];

function code6(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function loginIdFor(name: string, index: number): string {
  const ascii = name.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
  return ascii || `staff${String(index + 1).padStart(3, "0")}`;
}

async function issueToken(userId: string): Promise<string> {
  const plain = code6();
  const hash = await hashSecret(plain);
  await sql`
    INSERT INTO registration_tokens (user_id, token_hash, expires_at)
    VALUES (${userId}, ${hash}, now() + interval '30 days')
  `;
  return plain;
}

export type SetupResult = {
  createdTables: boolean;
  seeded: boolean;
  codes: { name: string; loginId: string; code: string }[];
  message: string;
};

/** テーブル作成と、ユーザーが1人もいない場合の初期スタッフ登録。 */
export async function runSetup(): Promise<SetupResult> {
  for (const statement of SCHEMA_STATEMENTS) {
    await sql.query(statement);
  }

  const existing = (await sql`SELECT count(*)::int AS n FROM users`) as { n: number }[];
  if (existing[0].n > 0) {
    return {
      createdTables: true,
      seeded: false,
      codes: [],
      message: `テーブルは最新です。既にユーザーが ${existing[0].n} 件あるため初期登録はスキップしました。`,
    };
  }

  const codes: SetupResult["codes"] = [];

  const admin = (await sql`
    INSERT INTO users (name, login_id, role, display_order)
    VALUES ('管理者', 'admin', 'admin', 0) RETURNING id
  `) as { id: string }[];
  codes.push({ name: "管理者（店長）", loginId: "admin", code: await issueToken(admin[0].id) });

  for (let i = 0; i < INITIAL_STAFF.length; i++) {
    const name = INITIAL_STAFF[i];
    const loginId = loginIdFor(name, i);
    const rows = (await sql`
      INSERT INTO users (name, login_id, role, display_order)
      VALUES (${name}, ${loginId}, 'staff', ${(i + 1) * 10}) RETURNING id
    `) as { id: string }[];
    codes.push({ name, loginId, code: await issueToken(rows[0].id) });
  }

  return {
    createdTables: true,
    seeded: true,
    codes,
    message: "テーブル作成と初期スタッフ登録が完了しました。登録コードは30日間有効です。",
  };
}
