import { sql } from "@/lib/db";
import StaffManager from "./StaffManager";

export const dynamic = "force-dynamic";

export default async function AdminStaffPage() {
  const staff = (await sql`
    SELECT u.id, u.name, u.login_id, u.role, u.display_order, u.is_active,
           (u.password_hash IS NOT NULL) AS has_password,
           u.in_lunch, u.in_dinner,
           (SELECT count(*)::int FROM shift_requests r WHERE r.user_id = u.id) AS request_count
    FROM users u
    ORDER BY u.is_active DESC, u.display_order, u.name
  `) as {
    id: string;
    name: string;
    login_id: string;
    role: "staff" | "admin";
    display_order: number;
    is_active: boolean;
    has_password: boolean;
    in_lunch: boolean;
    in_dinner: boolean;
    request_count: number;
  }[];

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold">スタッフ管理</h1>
      <p className="mb-4 text-xs text-sumi-soft">
        「担当」にチェックを入れた人が、その営業のシフト一覧に並びます（権限が管理者の方でもシフトに入れます）。
        シフトに入らない方は、両方のチェックを外してください。<br />
        退職された方は「停止する」（ログインできなくなりますが、過去のシフト記録は残ります）。
        「削除する」は誤って追加した人など、記録ごと消してよい場合だけに使ってください。
      </p>
      <StaffManager staff={staff} />
    </div>
  );
}
