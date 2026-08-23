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

  // --- ランチ／ディナーの2部門対応（後から追加したもの・何度実行しても安全） ---
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS in_lunch boolean NOT NULL DEFAULT true`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS in_dinner boolean NOT NULL DEFAULT false`,
  `ALTER TABLE shift_requests ADD COLUMN IF NOT EXISTS section text NOT NULL DEFAULT 'lunch'`,
  `ALTER TABLE shift_requests DROP CONSTRAINT IF EXISTS shift_requests_section_check`,
  `ALTER TABLE shift_requests ADD CONSTRAINT shift_requests_section_check CHECK (section IN ('lunch','dinner'))`,
  // 希望は「スタッフ×月×日×部門」で一意にする（山本さんのようにランチとディナー両方に出す人がいるため）
  `ALTER TABLE shift_requests DROP CONSTRAINT IF EXISTS shift_requests_user_id_shift_period_id_shift_date_key`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_shift_requests_user_period_date_section
     ON shift_requests (user_id, shift_period_id, shift_date, section)`,
];

/** 初期の担当分け。ランチ＝上から6名、ディナー＝山本・橋爪・永井・南。 */
const SECTION_ASSIGNMENT: { name: string; lunch: boolean; dinner: boolean; order: number }[] = [
  { name: "山本", lunch: true, dinner: true, order: 10 },
  { name: "荒川", lunch: true, dinner: false, order: 20 },
  { name: "水谷", lunch: true, dinner: false, order: 30 },
  { name: "山口", lunch: true, dinner: false, order: 40 },
  { name: "Diana", lunch: true, dinner: false, order: 50 },
  { name: "酒井", lunch: true, dinner: false, order: 60 },
  { name: "橋爪", lunch: false, dinner: true, order: 70 },
  { name: "永井", lunch: false, dinner: true, order: 80 },
  { name: "南", lunch: false, dinner: true, order: 90 },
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
  sectionsApplied: string[];
  message: string;
};

/**
 * ランチ／ディナーの担当分けを反映する。
 * 既に誰かがディナー担当になっている場合は、管理画面での変更を上書きしないよう何もしない。
 */
async function applySectionAssignment(codes: SetupResult["codes"]): Promise<string[]> {
  const already = (await sql`
    SELECT count(*)::int AS n FROM users WHERE role = 'staff' AND in_dinner = true
  `) as { n: number }[];
  if (already[0].n > 0) return [];

  const applied: string[] = [];

  for (const row of SECTION_ASSIGNMENT) {
    const found = (await sql`
      SELECT id FROM users WHERE name = ${row.name} AND role = 'staff'
    `) as { id: string }[];

    if (found[0]) {
      await sql`
        UPDATE users
        SET in_lunch = ${row.lunch}, in_dinner = ${row.dinner},
            display_order = ${row.order}, updated_at = now()
        WHERE id = ${found[0].id}
      `;
      applied.push(row.name);
      continue;
    }

    // 名簿に無い人（南さん）は新規登録して登録コードを発行する
    const loginId = `staff${String(row.order).padStart(3, "0")}`;
    const created = (await sql`
      INSERT INTO users (name, login_id, role, display_order, in_lunch, in_dinner)
      VALUES (${row.name}, ${loginId}, 'staff', ${row.order}, ${row.lunch}, ${row.dinner})
      RETURNING id
    `) as { id: string }[];
    codes.push({ name: row.name, loginId, code: await issueToken(created[0].id) });
    applied.push(`${row.name}（新規）`);
  }

  return applied;
}

/** テーブル作成・スキーマ更新と、ユーザーが1人もいない場合の初期スタッフ登録。 */
export async function runSetup(): Promise<SetupResult> {
  for (const statement of SCHEMA_STATEMENTS) {
    await sql.query(statement);
  }

  const existing = (await sql`SELECT count(*)::int AS n FROM users`) as { n: number }[];
  if (existing[0].n > 0) {
    const codes: SetupResult["codes"] = [];
    const sectionsApplied = await applySectionAssignment(codes);
    return {
      createdTables: true,
      seeded: false,
      codes,
      sectionsApplied,
      message:
        sectionsApplied.length > 0
          ? "スキーマを更新し、ランチ／ディナーの担当分けを反映しました。"
          : `テーブルは最新です。既にユーザーが ${existing[0].n} 件あるため初期登録はスキップしました。`,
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

  const sectionsApplied = await applySectionAssignment(codes);

  return {
    createdTables: true,
    seeded: true,
    codes,
    sectionsApplied,
    message: "テーブル作成と初期スタッフ登録が完了しました。登録コードは30日間有効です。",
  };
}
