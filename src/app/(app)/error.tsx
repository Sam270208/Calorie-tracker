"use client";

import { btn } from "@/components/ui";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <div className="card max-w-md p-7 text-center">
        <h1 className="text-xl font-semibold">This screen did not load</h1>
        <p className="mt-2 text-sm text-muted">Nothing was lost. It is usually a brief connection hiccup, so try again.</p>
        <button type="button" onClick={reset} className={btn({ variant: "primary" }, "mt-5")}>
          Try again
        </button>
      </div>
    </div>
  );
}
