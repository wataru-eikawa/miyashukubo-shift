import "server-only";
import {
  isSection,
  SECTIONS,
  sectionsOf,
  sql,
  type Availability,
  type Section,
  type ShiftPeriod,
} from "./db";
import { toISODate } from "./date";

export type ShiftEntry = { availability: Availability | null; comment: string };
export type EntryMap = Record<string, ShiftEntry>;
/** 部門ごとの希望。両方に所属する人は lunch と dinner の両方に値が入る。 */
export type SectionEntries = Record<Section, EntryMap>;

export const AVAILABILITY_MARK: Record<Availability, string> = {
  available: "○",
  conditional: "△",
  unavailable: "×",
};

export function isValidAvailability(value: unknown): value is Availability {
  return value === "available" || value === "conditional" || value === "unavailable";
}

function normalizePeriod(row: Record<string, unknown>): ShiftPeriod {
  return {
    id: String(row.id),
    year: Number(row.year),
    month: Number(row.month),
    start_date: toISODate(row.start_date as string | Date),
    deadline: new Date(row.deadline as string | Date).toISOString(),
    status: row.status as ShiftPeriod["status"],
  };
}

export async function listPeriods(includeDraft: boolean): Promise<ShiftPeriod[]> {
  const rows = includeDraft
    ? await sql`SELECT * FROM shift_periods ORDER BY year DESC, month DESC`
    : await sql`SELECT * FROM shift_periods WHERE status <> 'draft' ORDER BY year DESC, month DESC`;
  return (rows as Record<string, unknown>[]).map(normalizePeriod);
}

export async function getPeriod(id: string): Promise<ShiftPeriod | null> {
  const rows = (await sql`SELECT * FROM shift_periods WHERE id = ${id}`) as Record<string, unknown>[];
  return rows[0] ? normalizePeriod(rows[0]) : null;
}

/** スタッフが今開くべき募集（公開中を優先し、無ければ直近の締切済） */
export async function getCurrentPeriodForStaff(): Promise<ShiftPeriod | null> {
  const rows = (await sql`
    SELECT * FROM shift_periods
    WHERE status <> 'draft'
    ORDER BY (status = 'open') DESC, year DESC, month DESC
    LIMIT 1
  `) as Record<string, unknown>[];
  return rows[0] ? normalizePeriod(rows[0]) : null;
}

/** 締切を過ぎている、または closed になっている */
export function isClosedForStaff(period: ShiftPeriod): boolean {
  if (period.status !== "open") return true;
  return new Date(period.deadline).getTime() < Date.now();
}

export async function getEntries(userId: string, periodId: string): Promise<SectionEntries> {
  const rows = (await sql`
    SELECT shift_date, section, availability, comment
    FROM shift_requests
    WHERE user_id = ${userId} AND shift_period_id = ${periodId}
  `) as {
    shift_date: string | Date;
    section: Section;
    availability: Availability;
    comment: string | null;
  }[];

  const map: SectionEntries = { lunch: {}, dinner: {} };
  for (const row of rows) {
    const section = isSection(row.section) ? row.section : "lunch";
    map[section][toISODate(row.shift_date)] = {
      availability: row.availability,
      comment: row.comment ?? "",
    };
  }
  return map;
}

export type SubmissionInfo = { submitted_at: string | null; updated_at: string | null };

export async function getSubmission(userId: string, periodId: string): Promise<SubmissionInfo | null> {
  const rows = (await sql`
    SELECT submitted_at, updated_at FROM shift_submissions
    WHERE user_id = ${userId} AND shift_period_id = ${periodId}
  `) as { submitted_at: string | Date | null; updated_at: string | Date | null }[];
  const row = rows[0];
  if (!row) return null;
  return {
    submitted_at: row.submitted_at ? new Date(row.submitted_at).toISOString() : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

export type StaffStatus = "未提出" | "入力途中" | "提出済";

export function computeStatus(filledCount: number, submittedAt: string | null): StaffStatus {
  if (submittedAt) return "提出済";
  if (filledCount > 0) return "入力途中";
  return "未提出";
}

export type BoardRow = {
  id: string;
  name: string;
  submitted_at: string | null;
  entries: Record<string, { availability: Availability; comment: string }>;
  filled: number;
};

export type Board = {
  /** 部門ごとの行。両方所属の人は両方に登場する（希望は部門ごとに別々） */
  sections: Record<Section, BoardRow[]>;
  comments: { name: string; section: Section; date: string; comment: string }[];
  /** 在籍スタッフの実人数（延べではない） */
  staffCount: number;
  submittedCount: number;
};

/** 1か月分の全スタッフの希望を部門別にまとめて取得する（管理画面・印刷で共用） */
export async function getBoard(periodId: string): Promise<Board> {
  // 管理者でも「担当」にチェックがあればシフトに登場する（店長がシフトに入るケース）
  const staff = (await sql`
    SELECT id, name, in_lunch, in_dinner FROM users
    WHERE is_active = true AND (in_lunch = true OR in_dinner = true)
    ORDER BY display_order, name
  `) as { id: string; name: string; in_lunch: boolean; in_dinner: boolean }[];

  const requests = (await sql`
    SELECT user_id, shift_date, section, availability, comment
    FROM shift_requests WHERE shift_period_id = ${periodId}
  `) as {
    user_id: string;
    shift_date: string | Date;
    section: Section;
    availability: Availability;
    comment: string | null;
  }[];

  const submissions = (await sql`
    SELECT user_id, submitted_at FROM shift_submissions WHERE shift_period_id = ${periodId}
  `) as { user_id: string; submitted_at: string | Date | null }[];

  const submissionMap = new Map(
    submissions.map((s) => [s.user_id, s.submitted_at ? new Date(s.submitted_at).toISOString() : null]),
  );

  const sections: Record<Section, BoardRow[]> = { lunch: [], dinner: [] };
  const rowMap = new Map<string, BoardRow>();

  for (const s of staff) {
    for (const section of sectionsOf(s)) {
      const row: BoardRow = {
        id: s.id,
        name: s.name,
        submitted_at: submissionMap.get(s.id) ?? null,
        entries: {},
        filled: 0,
      };
      sections[section].push(row);
      rowMap.set(`${s.id}__${section}`, row);
    }
  }

  for (const req of requests) {
    const section = isSection(req.section) ? req.section : "lunch";
    const row = rowMap.get(`${req.user_id}__${section}`);
    if (!row) continue;
    row.entries[toISODate(req.shift_date)] = {
      availability: req.availability,
      comment: req.comment ?? "",
    };
    row.filled += 1;
  }

  const comments = SECTIONS.flatMap((section) =>
    sections[section].flatMap((r) =>
      Object.entries(r.entries)
        .filter(([, e]) => e.availability === "conditional" && e.comment)
        .map(([date, e]) => ({ name: r.name, section, date, comment: e.comment })),
    ),
  ).sort((a, b) => a.date.localeCompare(b.date));

  return {
    sections,
    comments,
    staffCount: staff.length,
    submittedCount: staff.filter((s) => submissionMap.get(s.id)).length,
  };
}
