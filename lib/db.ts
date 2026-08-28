import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  // ビルド時に環境変数が無い場合でも落ちないよう、実行時にだけ検証する
  console.warn("DATABASE_URL が設定されていません。");
}

type Rows = Record<string, unknown>[];
type SqlClient = ((strings: TemplateStringsArray, ...values: unknown[]) => Promise<Rows>) & {
  query: (text: string, params?: unknown[]) => Promise<Rows>;
};

/**
 * 説明書の画面写真を撮るためのローカル専用モード（MANUAL_DEMO=1）。
 * 本番では絶対に有効にならない。データベースの代わりに、その場で立ち上げた
 * 組み込みPostgres（PGlite）にデモデータを入れて動かす。
 */
function createDemoSql(): SqlClient {
  const store = globalThis as { __manualDemoDb?: Promise<{ query: (t: string, p?: unknown[]) => Promise<{ rows: Rows }> }> };

  async function db() {
    if (!store.__manualDemoDb) {
      store.__manualDemoDb = (async () => {
        const { PGlite } = await import("@electric-sql/pglite");
        const pg = new PGlite();
        const run = (t: string, p?: unknown[]) => pg.query(t, p) as Promise<{ rows: Rows }>;
        const [{ seedDemo }, bcrypt] = await Promise.all([import("./demoSeed"), import("bcryptjs")]);
        await seedDemo(run, (plain) => bcrypt.default.hash(plain, 10));
        return { query: run };
      })();
    }
    return store.__manualDemoDb;
  }

  const run = async (text: string, params: unknown[] = []): Promise<Rows> => {
    const pg = await db();
    const result = await pg.query(text, params);
    return result.rows ?? [];
  };

  const client = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.reduce((acc, part, i) => acc + part + (i < values.length ? `$${i + 1}` : ""), "");
    return run(text, values);
  }) as SqlClient;
  client.query = (text, params) => run(text, params ?? []);
  return client;
}

// ビルド時など環境変数が無い場面でも読み込めるよう、形式だけ正しいダミーを使う
export const sql: SqlClient =
  process.env.MANUAL_DEMO === "1"
    ? createDemoSql()
    : (neon(process.env.DATABASE_URL || "postgresql://user:pass@example.neon.tech/db") as unknown as SqlClient);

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
