import { redirect } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import { requireUser } from "@/lib/auth";
import { getCurrentPeriodForStaff } from "@/lib/shift";

export const dynamic = "force-dynamic";

export default async function ShiftIndexPage() {
  const me = await requireUser();
  const period = await getCurrentPeriodForStaff();

  if (period) redirect(`/shift/${me.id}/${period.id}`);

  return (
    <>
      <AppHeader title="宮宿房 シフト管理" subtitle={me.name + " さん"} />
      <main className="mx-auto w-full max-w-md px-4 py-10">
        <div className="card p-6 text-center">
          <p className="font-bold">現在、受付中のシフト希望はありません。</p>
          <p className="mt-2 text-sm text-sumi-soft">
            募集が始まると、ここから入力できるようになります。
          </p>
        </div>
      </main>
    </>
  );
}
