"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Flame, Plus } from "lucide-react";
import { Segmented } from "@/components/client";
import { Bar, Ring, btn, fmt } from "@/components/ui";
import { SnapMeal } from "@/components/food/SnapMeal";
import type { Targets } from "@/lib/nutrition";

type Mode = "eaten" | "remaining";
const KEY = "ember_today_mode";
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const read = (): Mode => (typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "remaining" ? "remaining" : "eaten");

/** Today's calories and macros, switchable between "eaten so far" and "remaining". */
export function TodayCard({ eaten, targets, date, aiEnabled }: { eaten: { kcal: number; protein: number; carbs: number; fat: number }; targets: Targets; date: string; aiEnabled: boolean }) {
  const mode = useSyncExternalStore(subscribe, read, () => "eaten" as Mode);
  const setMode = (m: Mode) => {
    localStorage.setItem(KEY, m);
    listeners.forEach((l) => l());
  };
  const show = (v: number, t: number) => (mode === "eaten" ? v : t - v);
  const kcal = show(eaten.kcal, targets.calories);
  const over = mode === "remaining" && kcal < 0;

  return (
    <section className="card-hero flex h-full flex-col p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-accent-soft">
          <Flame size={15} aria-hidden /> Calories
        </h2>
        <Segmented
          label="Show"
          value={mode}
          onChange={setMode}
          options={[
            { value: "eaten", label: "Eaten" },
            { value: "remaining", label: "Remaining" },
          ]}
        />
      </div>

      <div className="flex flex-1 items-center gap-4 sm:gap-8">
        <Ring value={eaten.kcal} max={targets.calories} size={152} stroke={14}>
          <div>
            <div className="num text-[38px] font-semibold leading-none">{fmt(Math.abs(kcal))}</div>
            <div className="mt-1.5 text-[12px] font-medium text-muted">{mode === "eaten" ? `of ${fmt(targets.calories)} kcal` : over ? "kcal over" : "kcal left"}</div>
          </div>
        </Ring>
        <div className="min-w-0 flex-1 space-y-4">
          {(
            [
              ["Protein", eaten.protein, targets.protein, "var(--color-protein)"],
              ["Carbs", eaten.carbs, targets.carbs, "var(--color-carbs)"],
              ["Fat", eaten.fat, targets.fat, "var(--color-fat)"],
            ] as const
          ).map(([label, v, t, color]) => {
            const n = show(v, t);
            return (
              <div key={label}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-semibold" style={{ color }}>
                    {label}
                  </span>
                  <span className="num text-[15px] font-semibold">
                    {fmt(Math.abs(n))}
                    <span className="font-sans text-[12px] font-normal tracking-normal text-faint">{mode === "eaten" ? ` / ${t} g` : n < 0 ? " g over" : " g left"}</span>
                  </span>
                </div>
                <Bar value={v} max={t} color={color} />
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-5 flex gap-2.5">
        <Link href="/food" className={btn({ variant: "primary", size: "lg" }, "flex-1")}>
          <Plus size={19} strokeWidth={2.6} aria-hidden /> Log food
        </Link>
        <SnapMeal date={date} enabled={aiEnabled} variant="icon" />
      </div>
    </section>
  );
}
