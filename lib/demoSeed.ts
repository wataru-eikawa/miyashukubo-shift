/**
 * 説明書用のデモデータ。
 * 環境変数 MANUAL_DEMO=1 のときだけ使う。本番では一切読み込まれない。
 * 実在するスタッフの名前や希望が説明書に写り込まないよう、架空の名前を使う。
 */
import { SCHEMA_STATEMENTS } from "./schemaStatements";

type Run = (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;

/** デモ用の共通パスワード（ローカル専用） */
export const DEMO_PASSWORD = "demo1234";

const STAFF: { name: string; login: string; lunch: boolean; dinner: boolean; order: number }[] = [
  { name: "山田", login: "yamada", lunch: true, dinner: true, order: 10 },
  { name: "佐藤", login: "sato", lunch: true, dinner: false, order: 20 },
  { name: "鈴木", login: "suzuki", lunch: true, dinner: false, order: 30 },
  { name: "高橋", login: "takahashi", lunch: true, dinner: false, order: 40 },
  { name: "Anna", login: "anna", lunch: true, dinner: false, order: 50 },
  { name: "田中", login: "tanaka", lunch: true, dinner: false, order: 60 },
  { name: "渡辺", login: "watanabe", lunch: false, dinner: true, order: 70 },
  { name: "中村", login: "nakamura", lunch: false, dinner: true, order: 80 },
  { name: "小林", login: "kobayashi", lunch: false, dinner: true, order: 90 },
];

/** 日付ごとの記号を決める（説明書の図として自然に見える並びにする） */
function markFor(day: number, index: number, section: "lunch" | "dinner"): string | null {
  const seed = (day * 7 + index * 13 + (section === "dinner" ? 5 : 0)) % 10;
  if (seed <= 4) return "available";
  if (seed === 5) return "conditional";
  if (seed === 6) return "unavailable";
  return null;
}

export async function seedDemo(run: Run, hash: (plain: string) => Promise<string>): Promise<void> {
  for (const statement of SCHEMA_STATEMENTS) {
    // PGlite には pgcrypto が無いことがあるが、gen_random_uuid は本体に入っているので無視してよい
    try {
      await run(statement);
    } catch {
      /* デモ用なので失敗しても続行する */
    }
  }

  const existing = await run("SELECT count(*)::int AS n FROM users");
  if (Number(existing.rows[0]?.n ?? 0) > 0) return;

  const passwordHash = await hash(DEMO_PASSWORD);

  await run(
    `INSERT INTO users (name, login_id, password_hash, role, display_order, in_lunch, in_dinner)
     VALUES ('店長', 'tencho', $1, 'admin', 0, false, false)`,
    [passwordHash],
  );

  const ids: string[] = [];
  for (const s of STAFF) {
    const r = await run(
      `INSERT INTO users (name, login_id, password_hash, role, display_order, in_lunch, in_dinner)
       VALUES ($1, $2, $3, 'staff', $4, $5, $6) RETURNING id`,
      [s.name, s.login, passwordHash, s.order, s.lunch, s.dinner],
    );
    ids.push(String(r.rows[0].id));
  }

  // 説明書では「受付中」の状態を見せたいので、締切はいつ撮り直しても必ず先の日付にする
  const period = await run(
    `INSERT INTO shift_periods (year, month, start_date, deadline, status)
     VALUES (2026, 9, (now() - interval '8 days')::date,
             date_trunc('day', now() + interval '3 days') + interval '23 hours 59 minutes', 'open')
     RETURNING id`,
  );
  const periodId = String(period.rows[0].id);

  const comments: Record<string, string> = {
    "5-lunch": "17時以降なら勤務可能",
    "12-lunch": "昼のみ可能",
    "9-dinner": "21時まで",
    "18-dinner": "要相談",
  };

  for (let i = 0; i < STAFF.length; i++) {
    const s = STAFF[i];
    const sections: ("lunch" | "dinner")[] = [];
    if (s.lunch) sections.push("lunch");
    if (s.dinner) sections.push("dinner");

    for (const section of sections) {
      for (let day = 1; day <= 30; day++) {
        const mark = markFor(day, i, section);
        if (!mark) continue;
        const comment = mark === "conditional" ? (comments[`${day}-${section}`] ?? null) : null;
        await run(
          `INSERT INTO shift_requests (user_id, shift_period_id, shift_date, section, availability, comment)
           VALUES ($1, $2, $3::date, $4, $5, $6)`,
          [ids[i], periodId, `2026-09-${String(day).padStart(2, "0")}`, section, mark, comment],
        );
      }
    }

    // 最後のひとりだけ「未提出」にして、説明書で状態の違いが分かるようにする
    const submitted = i < STAFF.length - 1;
    await run(
      `INSERT INTO shift_submissions (user_id, shift_period_id, submitted_at, updated_at)
       VALUES ($1, $2, $3, now())`,
      [ids[i], periodId, submitted ? "2026-08-23 11:18:00+09" : null],
    );
  }
}
