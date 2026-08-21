"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { createPeriod, updatePeriod, type AdminState } from "../actions";

type Period = {
  id: string;
  year: number;
  month: number;
  start_date: string;
  deadline: string;
  status: "draft" | "open" | "closed";
  deadlineDate: string;
  deadlineTime: string;
  deadlineLabel: string;
};

function Pending({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <>{pending ? "処理中..." : label}</>;
}

function Message({ state }: { state: AdminState }) {
  if (state.error) {
    return <p className="mt-2 rounded-lg bg-mark-ng-bg px-3 py-2 text-sm font-bold text-mark-ng">{state.error}</p>;
  }
  if (state.ok) {
    return <p className="mt-2 rounded-lg bg-mark-ok-bg px-3 py-2 text-sm font-bold text-mark-ok">{state.ok}</p>;
  }
  return null;
}

function PeriodRow({ period }: { period: Period }) {
  const [state, action] = useActionState<AdminState, FormData>(updatePeriod, {});

  return (
    <li className="card p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-lg font-bold">
            {period.year}年{period.month}月
          </p>
          <p className="text-xs text-sumi-soft">締切：{period.deadlineLabel}</p>
        </div>
        <Link href={`/admin/periods/${period.id}`} className="btn btn-ghost px-3 py-2 text-sm">
          希望一覧 →
        </Link>
      </div>

      <form action={action} className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <input type="hidden" name="period_id" value={period.id} />
        <div className="w-32">
          <label className="label">状態</label>
          <select name="status" className="field" defaultValue={period.status}>
            <option value="draft">下書き</option>
            <option value="open">受付中</option>
            <option value="closed">締切</option>
          </select>
        </div>
        <div className="w-40">
          <label className="label">提出締切日</label>
          <input name="deadline_date" type="date" className="field" defaultValue={period.deadlineDate} required />
        </div>
        <div className="w-28">
          <label className="label">時刻</label>
          <input name="deadline_time" type="time" className="field" defaultValue={period.deadlineTime} />
        </div>
        <button type="submit" className="btn btn-ghost px-4 py-2.5 text-sm">
          <Pending label="更新" />
        </button>
      </form>
      <Message state={state} />
    </li>
  );
}

export default function PeriodManager({
  periods,
  defaults,
}: {
  periods: Period[];
  defaults: { year: number; month: number; startDate: string; deadlineDate: string };
}) {
  const [state, action] = useActionState<AdminState, FormData>(createPeriod, {});

  return (
    <div className="space-y-5">
      <section className="card p-5">
        <h2 className="mb-3 text-base font-bold">シフト募集を作成</h2>
        <form action={action} className="flex flex-wrap items-end gap-2">
          <div className="w-24">
            <label className="label">年</label>
            <input name="year" type="number" className="field" defaultValue={defaults.year} required />
          </div>
          <div className="w-20">
            <label className="label">月</label>
            <input name="month" type="number" min={1} max={12} className="field" defaultValue={defaults.month} required />
          </div>
          <div className="w-40">
            <label className="label">募集開始日</label>
            <input name="start_date" type="date" className="field" defaultValue={defaults.startDate} required />
          </div>
          <div className="w-40">
            <label className="label">提出締切日</label>
            <input name="deadline_date" type="date" className="field" defaultValue={defaults.deadlineDate} required />
          </div>
          <div className="w-28">
            <label className="label">時刻</label>
            <input name="deadline_time" type="time" className="field" defaultValue="23:59" />
          </div>
          <label className="flex items-center gap-2 px-1 py-2 text-sm font-bold">
            <input type="checkbox" name="open_now" defaultChecked className="size-4" />
            すぐに受付を開始する
          </label>
          <button type="submit" className="btn btn-primary px-5 py-2.5 text-sm">
            <Pending label="作成" />
          </button>
        </form>
        <Message state={state} />
      </section>

      {periods.length === 0 ? (
        <p className="card p-5 text-center text-sm text-sumi-soft">まだ募集がありません。</p>
      ) : (
        <ul className="space-y-3">
          {periods.map((p) => (
            <PeriodRow key={p.id} period={p} />
          ))}
        </ul>
      )}
    </div>
  );
}
