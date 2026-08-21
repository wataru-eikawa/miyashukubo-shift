/**
 * データベースの初期化と初期データ投入。
 * 実行： npm run db:setup
 */
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL が設定されていません（.env.local を確認してください）。");
  process.exit(1);
}
const sql = neon(url);

const statements = [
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

const STAFF = ["山本", "荒川", "水谷", "山口", "Diana", "酒井", "橋爪", "永井"];

function code6() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function romaji(name, index) {
  // 日本語名はログインIDに使えないため、連番ベースの安全なIDを振る
  const ascii = name.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
  return ascii || `staff${String(index + 1).padStart(3, "0")}`;
}

async function issueToken(userId) {
  const plain = code6();
  const hash = await bcrypt.hash(plain, 10);
  await sql.query(
    `INSERT INTO registration_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + interval '30 days')`,
    [userId, hash],
  );
  return plain;
}

async function main() {
  console.log("テーブルを作成しています...");
  for (const stmt of statements) {
    await sql.query(stmt);
  }
  console.log("テーブル作成 完了\n");

  const existing = await sql.query(`SELECT count(*)::int AS n FROM users`);
  if (existing[0].n > 0) {
    console.log(`既にユーザーが ${existing[0].n} 件あるため、初期データ投入はスキップします。`);
    return;
  }

  console.log("初期ユーザーを登録しています...\n");
  const issued = [];

  const adminRows = await sql.query(
    `INSERT INTO users (name, login_id, role, display_order) VALUES ($1,$2,'admin',0) RETURNING id`,
    ["管理者", "admin"],
  );
  issued.push({ name: "管理者（店長）", loginId: "admin", code: await issueToken(adminRows[0].id) });

  for (let i = 0; i < STAFF.length; i++) {
    const name = STAFF[i];
    const rows = await sql.query(
      `INSERT INTO users (name, login_id, role, display_order) VALUES ($1,$2,'staff',$3) RETURNING id`,
      [name, romaji(name, i), (i + 1) * 10],
    );
    issued.push({ name, loginId: romaji(name, i), code: await issueToken(rows[0].id) });
  }

  console.log("=========== 初回登録コード（有効期限30日） ===========");
  for (const row of issued) {
    console.log(`  ${row.name.padEnd(12, "　")}  コード: ${row.code}`);
  }
  console.log("=====================================================");
  console.log("\n各自 /setup で「名前 + 初回登録コード + 新しいパスワード」を入力してもらってください。");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
