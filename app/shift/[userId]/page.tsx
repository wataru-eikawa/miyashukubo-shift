import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCurrentPeriodForStaff } from "@/lib/shift";

export const dynamic = "force-dynamic";

export default async function ShiftUserPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const me = await requireUser();

  // 本人か管理者以外は、自分のページへ戻す
  if (me.role !== "admin" && me.id !== userId) redirect("/shift");

  const period = await getCurrentPeriodForStaff();
  if (!period) redirect("/shift");

  redirect(`/shift/${userId}/${period.id}`);
}
