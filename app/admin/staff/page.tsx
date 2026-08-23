import { sql } from "@/lib/db";
import StaffManager from "./StaffManager";

export const dynamic = "force-dynamic";

export default async function AdminStaffPage() {
  const staff = (await sql`
    SELECT id, name, login_id, role, display_order, is_active,
           (password_hash IS NOT NULL) AS has_password,
           in_lunch, in_dinner
    FROM users
    ORDER BY is_active DESC, display_order, name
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
  }[];

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold">スタッフ管理</h1>
      <StaffManager staff={staff} />
    </div>
  );
}
