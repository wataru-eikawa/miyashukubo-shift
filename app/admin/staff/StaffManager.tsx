"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { addStaff, deleteStaff, reissueCode, toggleActive, updateStaff, type AdminState } from "../actions";

type Staff = {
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
};

function SectionChecks({ lunch, dinner }: { lunch: boolean; dinner: boolean }) {
  return (
    <div>
      <label className="label">担当</label>
      <div className="flex gap-3 py-2">
        <label className="flex items-center gap-1.5 text-sm font-bold">
          <input type="checkbox" name="in_lunch" defaultChecked={lunch} className="size-4" />
          ランチ
        </label>
        <label className="flex items-center gap-1.5 text-sm font-bold">
          <input type="checkbox" name="in_dinner" defaultChecked={dinner} className="size-4" />
          ディナー
        </label>
      </div>
    </div>
  );
}

function Pending({ label, busy }: { label: string; busy?: string }) {
  const { pending } = useFormStatus();
  return <>{pending ? (busy ?? "処理中...") : label}</>;
}

function CodeBox({ state }: { state: AdminState }) {
  if (!state.code) return null;
  return (
    <div className="mt-3 rounded-xl border border-line bg-mark-maybe-bg px-4 py-3">
      <p className="text-xs font-bold text-mark-maybe">
        {state.codeFor} さんの登録コード（この画面でしか表示されません）
      </p>
      <p className="mt-1 text-3xl font-bold tracking-[0.3em] text-sumi">{state.code}</p>
      <p className="mt-1 text-xs text-sumi-soft">
        本人に伝えてください。ログイン画面の「はじめての方（初回登録）」から使います。有効期限は30日です。
      </p>
    </div>
  );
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

function DeleteStaffBlock({ staff }: { staff: Staff }) {
  const [state, action] = useActionState<AdminState, FormData>(deleteStaff, {});
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <>
        <button
          type="button"
          className="btn px-3 py-2 text-sm text-mark-ng underline underline-offset-4"
          onClick={() => setConfirming(true)}
        >
          削除する
        </button>
        <Message state={state} />
      </>
    );
  }

  return (
    <div className="w-full rounded-xl border border-mark-ng bg-mark-ng-bg p-3">
      <p className="text-sm font-bold text-mark-ng">
        {staff.name} さんを完全に削除します。元に戻せません。
      </p>
      <p className="mt-1 text-xs text-sumi-soft">
        {staff.request_count > 0
          ? `この人が入力したシフト希望 ${staff.request_count} 件も一緒に消えます。退職された方は、記録を残せる「停止する」をおすすめします。`
          : "シフト希望のデータはまだありません。"}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="user_id" value={staff.id} />
          <button type="submit" className="btn btn-accent px-4 py-2 text-sm">
            <Pending label="完全に削除する" busy="削除中..." />
          </button>
        </form>
        <button type="button" className="btn btn-ghost px-4 py-2 text-sm" onClick={() => setConfirming(false)}>
          やめる
        </button>
      </div>
      <Message state={state} />
    </div>
  );
}

function StaffRow({ staff }: { staff: Staff }) {
  const [updateState, updateAction] = useActionState<AdminState, FormData>(updateStaff, {});
  const [toggleState, toggleActionFn] = useActionState<AdminState, FormData>(toggleActive, {});
  const [codeState, codeAction] = useActionState<AdminState, FormData>(reissueCode, {});

  return (
    <li className="card p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span
          className={
            "rounded-full px-2 py-0.5 text-xs font-bold " +
            (staff.is_active ? "bg-mark-ok-bg text-mark-ok" : "bg-washi-deep text-sumi-soft")
          }
        >
          {staff.is_active ? "在籍中" : "停止中"}
        </span>
        {staff.role === "admin" && (
          <span className="rounded-full bg-ai-light px-2 py-0.5 text-xs font-bold text-ai">管理者</span>
        )}
        <span
          className={
            "rounded-full px-2 py-0.5 text-xs font-bold " +
            (staff.has_password ? "bg-ai-light text-ai" : "bg-mark-maybe-bg text-mark-maybe")
          }
        >
          {staff.has_password ? "パスワード設定済" : "初回登録まち"}
        </span>
        {staff.role === "staff" && (
          <span className="rounded-full bg-washi-deep px-2 py-0.5 text-xs font-bold text-sumi-soft">
            {[staff.in_lunch ? "ランチ" : null, staff.in_dinner ? "ディナー" : null]
              .filter(Boolean)
              .join("・") || "担当なし"}
          </span>
        )}
      </div>

      <form action={updateAction} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="user_id" value={staff.id} />
        <div className="min-w-32 flex-1">
          <label className="label">スタッフ名</label>
          <input name="name" defaultValue={staff.name} className="field" required />
        </div>
        <div className="w-24">
          <label className="label">表示順</label>
          <input name="display_order" type="number" defaultValue={staff.display_order} className="field" />
        </div>
        <SectionChecks lunch={staff.in_lunch} dinner={staff.in_dinner} />
        <button type="submit" className="btn btn-ghost px-4 py-2.5 text-sm">
          <Pending label="保存" />
        </button>
      </form>
      <Message state={updateState} />

      <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
        <form action={codeAction}>
          <input type="hidden" name="user_id" value={staff.id} />
          <button type="submit" className="btn btn-ghost px-3 py-2 text-sm">
            <Pending label="登録コードを再発行" />
          </button>
        </form>

        <form action={toggleActionFn}>
          <input type="hidden" name="user_id" value={staff.id} />
          <input type="hidden" name="next" value={staff.is_active ? "false" : "true"} />
          <button type="submit" className="btn btn-ghost px-3 py-2 text-sm">
            <Pending label={staff.is_active ? "停止する" : "在籍中に戻す"} />
          </button>
        </form>

        <DeleteStaffBlock staff={staff} />
      </div>
      <CodeBox state={codeState} />
      <Message state={codeState} />
      <Message state={toggleState} />
    </li>
  );
}

export default function StaffManager({ staff }: { staff: Staff[] }) {
  const [addState, addAction] = useActionState<AdminState, FormData>(addStaff, {});

  return (
    <div className="space-y-5">
      <section className="card p-5">
        <h2 className="mb-3 text-base font-bold">スタッフを追加</h2>
        <form action={addAction} className="flex flex-wrap items-end gap-2">
          <div className="min-w-32 flex-1">
            <label className="label">スタッフ名</label>
            <input name="name" className="field" placeholder="例：山本" required />
          </div>
          <div className="w-24">
            <label className="label">表示順</label>
            <input name="display_order" type="number" className="field" placeholder="自動" />
          </div>
          <div className="w-28">
            <label className="label">権限</label>
            <select name="role" className="field" defaultValue="staff">
              <option value="staff">スタッフ</option>
              <option value="admin">管理者</option>
            </select>
          </div>
          <SectionChecks lunch dinner={false} />
          <button type="submit" className="btn btn-primary px-5 py-2.5 text-sm">
            <Pending label="追加" busy="追加中..." />
          </button>
        </form>
        <Message state={addState} />
        <CodeBox state={addState} />
      </section>

      <ul className="space-y-3">
        {staff.map((s) => (
          <StaffRow key={s.id} staff={s} />
        ))}
      </ul>
    </div>
  );
}
