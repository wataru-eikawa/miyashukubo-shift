import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const current = await getCurrentUser();
  if (current) redirect(current.role === "admin" ? "/admin" : "/shift");

  const users = (await sql`
    SELECT login_id, name FROM users
    WHERE is_active = true
    ORDER BY display_order, name
  `) as { login_id: string; name: string }[];

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 text-center">
        <p className="text-xs tracking-[0.4em] text-sumi-soft">MIYASHUKUBO</p>
        <h1 className="mt-2 text-3xl font-bold tracking-widest text-ai">宮宿房</h1>
        <p className="mt-1 text-sm font-bold tracking-widest text-sumi-soft">シフト管理</p>
      </div>

      <div className="card p-6 shadow-sm">
        <LoginForm users={users} />
      </div>

      <div className="mt-6 space-y-2 text-center text-sm">
        <p>
          <Link href="/setup" className="font-bold text-ai underline underline-offset-4">
            はじめての方（初回登録）
          </Link>
        </p>
        <p className="text-sumi-soft">
          パスワードを忘れた場合は、店長に連絡してください。
        </p>
      </div>
    </main>
  );
}
