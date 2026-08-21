import Link from "next/link";
import { sql } from "@/lib/db";
import SetupForm from "./SetupForm";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const users = (await sql`
    SELECT login_id, name FROM users
    WHERE is_active = true
    ORDER BY display_order, name
  `) as { login_id: string; name: string }[];

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-bold tracking-widest text-ai">初回登録</h1>
        <p className="mt-2 text-sm text-sumi-soft">
          店長から受け取った登録コードで、自分のパスワードを設定します。
        </p>
      </div>

      <div className="card p-6 shadow-sm">
        <SetupForm users={users} />
      </div>

      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-bold text-ai underline underline-offset-4">
          ログイン画面にもどる
        </Link>
      </p>
    </main>
  );
}
