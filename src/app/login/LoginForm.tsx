"use client";

import { useActionState } from "react";
import { login } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-9 space-y-3 text-left">
      <input type="hidden" name="next" value={next} />
      <label className="sr-only" htmlFor="password">
        Password
      </label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        autoFocus
        required
        placeholder="Password"
        className="h-[52px] w-full rounded-2xl border border-transparent bg-raised px-4 text-center text-[17px] text-fg placeholder:text-faint focus:border-accent/70 focus:outline-none"
      />
      {error && (
        <p role="alert" className="text-center text-[14px] text-accent-soft">
          {error}
        </p>
      )}
      <button
        disabled={pending}
        className="h-[52px] w-full rounded-full bg-accent text-[17px] font-semibold text-[#1c1100] transition hover:bg-accent-soft active:scale-[0.98] disabled:opacity-60"
      >
        {pending ? "Checking…" : "Unlock"}
      </button>
    </form>
  );
}
