import { addDays } from "@/lib/dates";

const KCAL_PER_STEP_70KG = 0.04;
const CLAMP = 300;

/**
 * Step-informed expenditure modifier: how far my last 3 full days of steps sit
 * above or below my own 28-day baseline, converted to kcal/day.
 * Returns null without enough data (needs 2 of the last 3 days and 7 baseline days).
 */
export function activityAdjustment({
  steps,
  weightKg,
  today,
}: {
  steps: { date: string; value: number }[];
  weightKg: number;
  today: string;
}): { kcal: number; recentAvg: number; baselineAvg: number } | null {
  const yesterday = addDays(today, -1);
  const recentFrom = addDays(today, -3);
  const baseFrom = addDays(today, -28);
  const usable = steps.filter((s) => s.value > 0 && s.date <= yesterday && s.date >= baseFrom);
  const recent = usable.filter((s) => s.date >= recentFrom);
  if (recent.length < 2 || usable.length < 7) return null;
  const avg = (xs: { value: number }[]) => xs.reduce((a, x) => a + x.value, 0) / xs.length;
  const recentAvg = avg(recent);
  const baselineAvg = avg(usable);
  const raw = (recentAvg - baselineAvg) * KCAL_PER_STEP_70KG * (weightKg / 70);
  const kcal = Math.round(Math.max(-CLAMP, Math.min(CLAMP, raw)));
  return { kcal, recentAvg: Math.round(recentAvg), baselineAvg: Math.round(baselineAvg) };
}
