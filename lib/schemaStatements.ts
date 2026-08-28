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
