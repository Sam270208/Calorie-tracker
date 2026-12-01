"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Check, Flame, Plus } from "lucide-react";
import { logItems } from "@/app/(app)/food/actions";
import { nowTime } from "@/lib/dates";
import { fmtKj } from "@/lib/energy";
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

/** Today's energy (shown in kJ) and macros, switchable between "eaten so far" and "remaining". */
export type QuickFood = { foodId: number; name: string; grams: number; kcal: number };

/** Which meal a tap belongs to, by the clock. */
const mealNow = () => {
  const h = Number(nowTime().slice(0, 2));
  return h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 21 ? "dinner" : "snacks";
};

export function TodayCard({ eaten, targets, date, aiEnabled, quick = [] }: { eaten: { kcal: number; protein: number; carbs: number; fat: number }; targets: Targets; date: string; aiEnabled: boolean; quick?: QuickFood[] }) {
  const [adding, startAdd] = useTransition();
  const [added, setAdded] = useState<number | null>(null);
  const add = (f: QuickFood) =>
    startAdd(async () => {
      await logItems(date, mealNow(), [{ foodId: f.foodId, grams: f.grams }]);
      setAdded(f.foodId);
      setTimeout(() => setAdded(null), 1600);
    });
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
          <Flame size={15} aria-hidden /> Energy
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

      <div className="flex flex-1 flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex items-center gap-4">
          <Ring value={eaten.kcal} max={targets.calories} size={132} stroke={13}>
            <div>
              <div className="num text-[34px] font-semibold leading-none">{fmtKj(Math.abs(kcal))}</div>
              <div className="mt-1.5 text-[12px] font-medium text-muted">{mode === "eaten" ? "kJ eaten" : over ? "kJ over" : "kJ left"}</div>
            </div>
          </Ring>
          <dl className="num min-w-0 flex-1 space-y-2 sm:hidden">
            {(
              [
                ["Target", fmtKj(targets.calories)],
                [mode === "eaten" ? "Left" : "Eaten", fmtKj(mode === "eaten" ? Math.max(0, targets.calories - eaten.kcal) : eaten.kcal)],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="font-sans text-[12px] text-faint">{k}</dt>
                <dd className="text-[20px] font-semibold leading-tight">
                  {v}
                  <span className="font-sans text-[12px] font-medium tracking-normal text-muted">{` kJ`}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {/* Macros as tinted glass tiles. */}
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-2">
          {(
            [
              ["Protein", eaten.protein, targets.protein, "100 210 255"],
              ["Carbs", eaten.carbs, targets.carbs, "48 209 88"],
              ["Fat", eaten.fat, targets.fat, "191 90 242"],
            ] as const
          ).map(([label, v, t, tint]) => {
            const n = show(v, t);
            return (
              <div key={label} className="tile-tint min-w-0 px-3 py-2.5" style={{ "--tint": tint } as React.CSSProperties}>
                <div className="truncate text-[12px] font-semibold" style={{ color: `rgb(${tint})` }}>
                  {label}
                </div>
                <div className="num mt-1 whitespace-nowrap text-[19px] font-semibold leading-none">
                  {fmt(Math.abs(n))}
                  <span className="font-sans text-[11px] font-medium tracking-normal text-muted">{` g`}</span>
                </div>
                <div className="num mb-2 mt-1 truncate text-[11px] text-faint">{mode === "eaten" ? `of ${t} g` : n < 0 ? "over" : "left"}</div>
                <Bar value={v} max={t} color={`rgb(${tint})`} className="!bg-white/12" />
              </div>
            );
          })}
        </div>
      </div>

      {quick.length > 0 && (
        // Tap to log a recent food again, at the amount used last time.
        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden" aria-label="Quick add">
          {quick.map((f) => (
            <button
              key={f.foodId}
              type="button"
              disabled={adding}
              onClick={() => add(f)}
              className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/8 pl-2.5 pr-3.5 text-[13px] font-medium transition-[background-color,transform] duration-150 ease-out hover:bg-white/12 active:scale-[0.97] disabled:opacity-60"
            >
              <span className={added === f.foodId ? "text-carbs" : "text-accent-soft"}>{added === f.foodId ? <Check size={15} strokeWidth={3} aria-hidden /> : <Plus size={15} strokeWidth={2.6} aria-hidden />}</span>
              {f.name}
              <span className="num text-faint">{fmtKj(f.kcal)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 flex gap-2.5">
        <Link href="/food" className={btn({ variant: "primary", size: "lg" }, "flex-1")}>
          <Plus size={19} strokeWidth={2.6} aria-hidden /> Log food
        </Link>
        <SnapMeal date={date} enabled={aiEnabled} variant="icon" />
      </div>
    </section>
  );
}
