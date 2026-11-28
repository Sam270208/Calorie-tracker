"use client";

import { useTransition } from "react";
import { setFeel } from "@/app/(app)/coach/actions";
import { cx } from "@/components/ui";

const OPTIONS = [
  { value: 1, label: "Rough" },
  { value: 2, label: "OK" },
  { value: 3, label: "Great" },
] as const;

/** One tap to say how I feel this morning. It nudges the readiness verdict. */
export function FeelButtons({ feel }: { feel: 1 | 2 | 3 | null }) {
  const [pending, start] = useTransition();
  return (
    <div role="radiogroup" aria-label="How do you feel today?" className={cx("flex items-center gap-1 rounded-full bg-raised p-1", pending && "opacity-60")}>
      <span className="hidden pl-2 pr-1 text-[12px] text-faint sm:inline">I feel</span>
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={feel === o.value}
          disabled={pending}
          onClick={() => start(() => setFeel(feel === o.value ? null : o.value))}
          className={cx("h-8 rounded-full px-3 text-[13px] font-medium transition-colors", feel === o.value ? "bg-white/14 text-fg" : "text-muted hover:text-fg")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
