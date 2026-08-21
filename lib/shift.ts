import "server-only";
import { sql, type Availability, type ShiftPeriod } from "./db";
import { toISODate } from "./date";

export type ShiftEntry = { availability: Availability | null; comment: string };
export type EntryMap = Record<string, ShiftEntry>;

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

export async function getEntries(userId: string, periodId: string): Promise<EntryMap> {
  const rows = (await sql`
    SELECT shift_date, availability, comment
    FROM shift_requests
    WHERE user_id = ${userId} AND shift_period_id = ${periodId}
  `) as { shift_date: string | Date; availability: Availability; comment: string | null }[];

  const map: EntryMap = {};
  for (const row of rows) {
    map[toISODate(row.shift_date)] = { availability: row.availability, comment: row.comment ?? "" };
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

export type StaffStatus = "未入力" | "入力途中" | "提出済";

export function computeStatus(filledCount: number, submittedAt: string | null): StaffStatus {
  if (submittedAt) return "提出済";
  if (filledCount > 0) return "入力途中";
  return "未入力";
}
