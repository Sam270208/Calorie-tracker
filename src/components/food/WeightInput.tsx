"use client";

import { useState, useTransition } from "react";
import { logWeight } from "@/app/(app)/food/actions";
import { Button, cx } from "@/components/ui";

const p = (s: string) => parseFloat(s.replace(",", ".")) || 0;

/** Morning weight for one day: a number, a unit and a Save button. */
export function WeightInput({ date, weight, bare, onSaved }: { date: string; weight: number | null; bare?: boolean; onSaved?: () => void }) {
  const [value, setValue] = useState(weight != null ? String(weight) : "");
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const dirty = value.trim() !== (weight != null ? String(weight) : "");
  const save = () =>
    start(async () => {
      await logWeight(date, p(value) || null);
      setSaved(true);
      onSaved?.();
      setTimeout(() => setSaved(false), 2000);
    });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className={cx("flex items-center gap-2.5", !bare && "card py-2.5 pl-4 pr-2.5 sm:pl-5")}
    >
      <label htmlFor={`weight-${date}`} className="min-w-0 flex-1 truncate text-[15px] font-medium">
        Morning weight
      </label>
      <div className="flex h-10 items-center rounded-xl bg-raised pr-3 transition focus-within:ring-1 focus-within:ring-accent/70">
        <input
          id={`weight-${date}`}
          inputMode="decimal"
          placeholder="0.0"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="num h-full w-[4.5rem] bg-transparent pl-3 pr-1.5 text-right text-[17px] font-semibold placeholder:text-faint focus:outline-none"
        />
        <span className="text-[13px] text-muted">kg</span>
      </div>
      <Button type="submit" size="sm" variant={dirty ? "primary" : "soft"} disabled={pending || !dirty} className="!h-10 min-w-[4.25rem]">
        {pending ? "…" : saved ? "Saved" : "Save"}
      </Button>
    </form>
  );
}
