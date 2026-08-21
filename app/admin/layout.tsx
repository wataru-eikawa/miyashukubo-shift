import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin", label: "ホーム" },
  { href: "/admin/periods", label: "シフト募集" },
  { href: "/admin/staff", label: "スタッフ" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();

  return (
    <>
      <AppHeader title="宮宿房 シフト管理（管理）" subtitle={admin.name} />
      <nav className="border-b border-line bg-white">
        <div className="mx-auto flex w-full max-w-3xl gap-1 px-2 py-2">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-2 text-sm font-bold text-ai hover:bg-ai-light"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </nav>
      <main className="mx-auto w-full max-w-3xl px-4 py-5">{children}</main>
    </>
  );
}
