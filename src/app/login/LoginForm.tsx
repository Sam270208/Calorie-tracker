"use client";

import { useActionState } from "react";
import { login } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-6 space-y-3">
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm text-muted" htmlFor="password">
        Password
      </label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        autoFocus
        required
        className="w-full rounded-xl border border-line bg-white/5 px-4 py-3 text-fg placeholder:text-faint"
      />
      {error && (
        <p role="alert" className="text-sm text-accent-soft">
          {error}
        </p>
      )}
      <button
        disabled={pending}
        className="w-full rounded-xl bg-accent px-4 py-3 font-semibold text-ink transition hover:bg-accent-soft disabled:opacity-60"
      >
        {pending ? "Checking…" : "Unlock"}
      </button>
    </form>
  );
}
