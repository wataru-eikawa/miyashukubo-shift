"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { loginAction, type LoginState } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary w-full text-base" disabled={pending}>
      {pending ? "ログイン中..." : "ログイン"}
    </button>
  );
}

export default function LoginForm({ users }: { users: { login_id: string; name: string }[] }) {
  const [state, action] = useActionState<LoginState, FormData>(loginAction, {});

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
        <label className="label" htmlFor="password">
          パスワード
        </label>
        <input
          id="password"
          name="password"
          type="password"
          className="field"
          autoComplete="current-password"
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
