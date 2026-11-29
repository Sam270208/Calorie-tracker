// Progress towards a goal weight. Pure: no database, no clock.
// The goal weight is only a finish line. Calorie targets still come from the
// goal direction and weekly rate; nothing here feeds them.
import { addDays } from "./dates";

export type GoalProgress = {
  goalKg: number;
  /** Distance left, always positive. */
  toGoKg: number;
  reached: boolean;
  /** 0..1 of the way from where I started to the goal, or null without a starting point. */
  pct: number | null;
  /** Projected day ("YYYY-MM-DD"), or null when there is nothing to project from. */
  eta: string | null;
  /** "pace" = my measured trend rate, "plan" = the weekly rate set in settings. */
  basis: "pace" | "plan" | null;
};

const MIN_RATE = 0.05; // kg per week: slower than this is not a pace worth projecting
const MAX_DAYS = 730;

export function goalProgress(args: {
  goalKg: number;
  startKg: number | null;
  currentKg: number;
  /** Measured trend rate, kg per week (negative = losing), or null. */
  rate: number | null;
  /** Planned rate, kg per week, signed the same way. */
  planRate: number;
  today: string;
}): GoalProgress {
  const { goalKg, startKg, currentKg, rate, planRate, today } = args;
  const remaining = goalKg - currentKg; // negative = need to lose
  // Which way the goal lies is fixed by where I started, so overshooting still counts as reached.
  const dir = Math.sign(goalKg - (startKg ?? currentKg));
  const reached = Math.abs(remaining) < 0.05 || (dir !== 0 && Math.sign(remaining) !== dir);
  const pct = startKg != null && startKg !== goalKg ? Math.min(1, Math.max(0, (currentKg - startKg) / (goalKg - startKg))) : null;

  let eta: string | null = null;
  let basis: GoalProgress["basis"] = null;
  if (!reached) {
    const towards = (r: number | null): r is number => r != null && Math.abs(r) >= MIN_RATE && Math.sign(r) === Math.sign(remaining);
    const use = towards(rate) ? rate : towards(planRate) ? planRate : null;
    if (use != null) {
      const days = Math.ceil((remaining / use) * 7);
      if (days <= MAX_DAYS) {
        eta = addDays(today, days);
        basis = towards(rate) ? "pace" : "plan";
      }
    }
  }
  return { goalKg, toGoKg: Math.abs(remaining), reached, pct: reached ? 1 : pct, eta, basis };
}
