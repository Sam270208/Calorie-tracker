"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, ChevronRight, Dumbbell, Flame, Moon, Scale, UtensilsCrossed } from "lucide-react";
import { Segmented } from "@/components/client";
import { cx } from "@/components/ui";

export type Habit = {
  id: "weigh" | "food" | "train" | "sleep";
  label: string;
  /** "r g b" */
  tint: string;
  /** Where tapping an unticked habit takes me to do it. */
  href: string;
  cta: string;
  /** One entry per day, oldest first, ending today. Ticks come from what was actually logged. */
  days: boolean[];
  /** Days in a row, counting today or (if today is still open) up to yesterday. */
  streak: number;
  /** Shown instead of a day streak, for habits that are not meant to be daily (training). */
  note?: string;
};

type View = "day" | "week" | "month";
const ICON = { weigh: Scale, food: UtensilsCrossed, train: Dumbbell, sleep: Moon };

/**
 * The week's habits as a tracker: tick-offs for today, the week at a glance,
 * and a month of history, each with its streak. Nothing here is typed in by
 * hand: a habit ticks itself when the thing is logged, and an open one is a
 * shortcut to logging it.
 */
export function HabitTracker({ habits, letters, weekFrom }: { habits: Habit[]; /** Narrow weekday letter per day, same order as `days`. */ letters: string[]; /** Index of this week's Monday in `days`. */ weekFrom: number }) {
  const [view, setView] = useState<View>("day");
  const last = letters.length - 1;
  const doneToday = habits.filter((h) => h.days[last]).length;

  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-accent-soft">
            <Flame size={15} aria-hidden /> Habits
          </h3>
          <p className="num mt-0.5 truncate text-[13px] text-muted">
            {`${doneToday} of ${habits.length} done today`}
          </p>
        </div>
        <Segmented
          label="Habit view"
          value={view}
          onChange={setView}
          options={[
            { value: "day", label: "Day" },
            { value: "week", label: "Week" },
            { value: "month", label: "Month" },
          ]}
        />
      </div>

      <ul className={cx(view === "day" ? "space-y-1.5" : "space-y-3")}>
        {habits.map((h) => {
          const Icon = ICON[h.id];
          const done = h.days[last];
          const streak = h.note ?? (h.streak > 0 ? `${h.streak}-day streak` : "No streak yet");
          if (view === "day") {
            const inner = (
              <>
                <span
                  className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors duration-200", done ? "bg-carbs text-[#04210d]" : "border-[1.5px] border-white/25 text-transparent")}
                  aria-hidden
                >
                  <Check size={16} strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx("block truncate text-[15px] font-semibold", done && "text-muted")}>{h.label}</span>
                  <span className={cx("num block truncate text-[12px]", h.streak > 1 && !h.note ? "text-accent-soft" : "text-faint")}>{done ? `Done · ${streak}` : h.note ? h.note : h.streak > 0 ? `${streak}. Keep it going` : "Start a streak today"}</span>
                </span>
              </>
            );
            return (
              <li key={h.id}>
                {done ? (
                  <div className="flex min-h-[52px] items-center gap-3 rounded-2xl px-2.5">{inner}</div>
                ) : (
                  <Link href={h.href} className="tile-tint flex min-h-[52px] items-center gap-3 px-2.5 transition-colors hover:brightness-110" style={{ "--tint": h.tint } as React.CSSProperties}>
                    {inner}
                    <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-semibold" style={{ color: `rgb(${h.tint})` }}>
                      {h.cta} <ChevronRight size={15} aria-hidden />
                    </span>
                  </Link>
                )}
              </li>
            );
          }
          const from = view === "week" ? weekFrom : 0;
          const cells = view === "week" ? Array.from({ length: 7 }, (_, i) => from + i) : h.days.map((_, i) => i);
          const count = cells.filter((i) => i <= last && h.days[i]).length;
          return (
            <li key={h.id}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium">
                  <Icon size={14} aria-hidden style={{ color: `rgb(${h.tint})` }} />
                  <span className="truncate">{h.label}</span>
                </span>
                <span className="num shrink-0 text-[12px] text-muted">
                  {count} of {view === "week" ? 7 : cells.length} · {streak.toLowerCase()}
                </span>
              </div>
              <div className={cx("flex", view === "week" ? "gap-1.5" : "gap-[3px]")} role="img" aria-label={`${h.label}: ${count} days`}>
                {cells.map((i) => {
                  const future = i > last;
                  const on = !future && h.days[i];
                  return view === "week" ? (
                    <span
                      key={i}
                      className={cx("grid h-9 min-w-0 flex-1 place-items-center rounded-xl text-[11px] font-semibold", !on && (future ? "bg-white/3 text-faint/60" : "bg-white/7 text-faint"), i === last && !on && "ring-1 ring-inset ring-white/35")}
                      style={on ? { background: `rgb(${h.tint} / 0.9)`, color: "#0b0c0f" } : undefined}
                    >
                      {on ? <Check size={14} strokeWidth={3} aria-hidden /> : letters[i] ?? ["M", "T", "W", "T", "F", "S", "S"][i - from]}
                    </span>
                  ) : (
                    <span key={i} className={cx("h-6 min-w-0 flex-1 rounded-[4px]", !on && "bg-white/8", i === last && !on && "ring-1 ring-inset ring-white/35")} style={on ? { background: `rgb(${h.tint} / 0.9)` } : undefined} />
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
