"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Segmented } from "@/components/client";
import { Bar, Ring, btn, fmt } from "@/components/ui";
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
export function TodayCard({ eaten, targets }: { eaten: { kcal: number; protein: number; carbs: number; fat: number }; targets: Targets }) {
  const mode = useSyncExternalStore(subscribe, read, () => "eaten" as Mode);
  const setMode = (m: Mode) => {
    localStorage.setItem(KEY, m);
    listeners.forEach((l) => l());
  };
  const show = (v: number, t: number) => (mode === "eaten" ? v : t - v);
  const kcal = show(eaten.kcal, targets.calories);
  const over = mode === "remaining" && kcal < 0;

  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted">Today</h2>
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
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
        <Ring value={eaten.kcal} max={targets.calories} size={150} stroke={12}>
          <div>
            <div className="text-3xl font-semibold tabular-nums">{fmt(Math.abs(kcal))}</div>
            <div className="text-xs text-muted">{mode === "eaten" ? `of ${fmt(targets.calories)} kcal` : over ? "kcal over target" : "kcal remaining"}</div>
          </div>
        </Ring>
        <div className="w-full flex-1 space-y-3.5">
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
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="text-muted">{label}</span>
                  <span className="tabular-nums">
                    {fmt(Math.abs(n))} g
                    <span className="text-faint">{mode === "eaten" ? ` / ${t} g` : n < 0 ? " over" : " left"}</span>
                  </span>
                </div>
                <Bar value={v} max={t} color={color} />
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-5 flex gap-2">
        <Link href="/food" className={btn({ variant: "primary" }, "flex-1")}>
          Log food
        </Link>
      </div>
    </section>
  );
}
