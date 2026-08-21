import Link from "next/link";

export default function AppHeader({
  title,
  subtitle,
  backHref,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-ai text-white">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
        {backHref && (
          <Link href={backHref} className="text-sm font-bold opacity-90">
            ← 戻る
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold tracking-wide">{title}</p>
          {subtitle && <p className="truncate text-xs opacity-80">{subtitle}</p>}
        </div>
        <form action="/logout" method="post">
          <button type="submit" className="rounded-lg border border-white/40 px-3 py-1.5 text-xs font-bold">
            ログアウト
          </button>
        </form>
      </div>
    </header>
  );
}
