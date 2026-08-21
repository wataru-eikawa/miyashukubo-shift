"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { setupAction, type SetupState } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary w-full" disabled={pending}>
      {pending ? "登録中..." : "パスワードを設定する"}
    </button>
  );
}

export default function SetupForm({ users }: { users: { login_id: string; name: string }[] }) {
  const [state, action] = useActionState<SetupState, FormData>(setupAction, {});

  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="login_id">
          名前
        </label>
        <select id="login_id" name="login_id" className="field" defaultValue="" required>
          <option value="" disabled>
            選んでください
          </option>
          {users.map((u) => (
            <option key={u.login_id} value={u.login_id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="code">
          登録コード（店長から受け取った番号）
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          className="field tracking-[0.3em]"
          required
        />
      </div>

      <div>
        <label className="label" htmlFor="password">
          新しいパスワード（6文字以上）
        </label>
        <input id="password" name="password" type="password" className="field" autoComplete="new-password" required />
      </div>

      <div>
        <label className="label" htmlFor="password_confirm">
          新しいパスワード（確認）
        </label>
        <input
          id="password_confirm"
          name="password_confirm"
          type="password"
          className="field"
          autoComplete="new-password"
          required
        />
      </div>

      {state.error && (
        <p className="rounded-lg bg-mark-ng-bg px-3 py-2 text-sm font-bold text-mark-ng">{state.error}</p>
      )}

      <SubmitButton />
    </form>
  );
}
