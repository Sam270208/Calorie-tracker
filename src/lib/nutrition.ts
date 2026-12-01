// Pure nutrition maths: trend weight, adaptive expenditure, weekly targets.
// No database access in this file so every rule is easy to read and test.
import { addDays, diffDays } from "./dates";
import { kcalToKj } from "./energy";

export const KCAL_PER_KG = 7700; // approx. energy in 1 kg of body weight
export const TDEE_WINDOW_DAYS = 14;
const MIN_FOOD_DAYS = 7; // logged days needed inside the window
const MIN_WEIGH_INS = 4;
const MIN_SPAN_DAYS = 7;

export type WeighIn = { date: string; weightKg: number };
export type TrendPoint = WeighIn & { trend: number };

/**
 * Trend weight: an exponentially weighted moving average of weigh-ins.
 * `alpha` is the weight given to a new day (0.1 ≈ a ~20 day smoothing window).
 * Missed days are handled by compounding alpha over the gap, so the trend
 * reacts the same whether or not I weighed in every day.
 */
export function trendWeights(weighIns: WeighIn[], alpha = 0.1): TrendPoint[] {
  const sorted = [...weighIns].sort((a, b) => a.date.localeCompare(b.date));
  const out: TrendPoint[] = [];
  let trend = 0;
  let prev: string | null = null;
  for (const w of sorted) {
    if (prev === null) {
      trend = w.weightKg;
    } else {
      const gap = Math.max(1, diffDays(prev, w.date));
      const a = 1 - Math.pow(1 - alpha, gap);
      trend += a * (w.weightKg - trend);
    }
    prev = w.date;
    out.push({ ...w, trend });
  }
  return out;
}

/** Trend value on a given day = the last trend point on or before it. */
export function trendOn(points: TrendPoint[], day: string): number | null {
  let v: number | null = null;
  for (const p of points) {
    if (p.date > day) break;
    v = p.trend;
  }
  return v;
}

export type Profile = {
  sex: string;
  age: number;
  heightCm: number;
  activityFactor: number;
  goal: string;
  targetRateKg: number;
  proteinPerKg: number;
};

/** Mifflin-St Jeor resting energy × activity factor. Only a starting point. */
export function formulaTdee(p: Profile, weightKg: number): number {
  const bmr = 10 * weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === "female" ? -161 : 5);
  return Math.round(bmr * p.activityFactor);
}

export type TdeeEstimate =
  | {
      status: "live";
      tdee: number;
      avgIntake: number;
      trendChangeKg: number;
      spanDays: number;
      foodDays: number;
      weighIns: number;
    }
  | { status: "holding"; foodDays: number; weighIns: number; reason: string };

/**
 * Adaptive expenditure over the last 14 complete days (today is left out
 * because the day's food is not finished yet):
 *
 *   TDEE = average daily calories eaten + 7700 × (trend weight lost, kg) / days
 *
 * e.g. 2500 kcal/day eaten and trend down 0.5 kg in 14 days → 2500 + 3850/14 ≈ 2775.
 */
export function estimateTdee(args: {
  intake: Map<string, number>; // kcal eaten per day
  excluded: Set<string>; // days I marked as only partly logged
  trend: TrendPoint[];
  today: string;
}): TdeeEstimate {
  const { intake, excluded, trend, today } = args;
  const end = addDays(today, -1);
  const start = addDays(today, -TDEE_WINDOW_DAYS);

  const kcals: number[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const k = intake.get(d) ?? 0;
    if (k > 0 && !excluded.has(d)) kcals.push(k);
  }
  const inWindow = trend.filter((p) => p.date >= start && p.date <= end);
  const base = { foodDays: kcals.length, weighIns: inWindow.length };

  if (kcals.length < MIN_FOOD_DAYS || inWindow.length < MIN_WEIGH_INS) {
    return { status: "holding", ...base, reason: "Not enough recent days with both food and a weigh-in." };
  }
  // Start from the trend on the first day of the window if I have history
  // before it, otherwise from my first weigh-in inside the window.
  const before = trendOn(trend, addDays(start, -1));
  const startDay = before != null ? start : inWindow[0].date;
  const startTrend = before != null ? (trendOn(trend, start) as number) : inWindow[0].trend;
  const endTrend = trendOn(trend, end) as number;
  const spanDays = diffDays(startDay, end);
  if (spanDays < MIN_SPAN_DAYS) {
    return { status: "holding", ...base, reason: "Weigh-ins need to cover at least a week." };
  }

  const avgIntake = kcals.reduce((a, b) => a + b, 0) / kcals.length;
  const trendChangeKg = endTrend - startTrend; // negative when losing
  const tdee = avgIntake + (KCAL_PER_KG * -trendChangeKg) / spanDays;
  return {
    status: "live",
    tdee: Math.round(Math.min(6000, Math.max(1000, tdee))),
    avgIntake: Math.round(avgIntake),
    trendChangeKg,
    spanDays,
    ...base,
  };
}

/** Weekly rate of trend-weight change (kg/week, negative = losing) over the last `days`. */
export function actualRate(trend: TrendPoint[], today: string, days = 14): number | null {
  const end = trendOn(trend, today);
  if (end == null || trend.length < 2) return null;
  const startDay = addDays(today, -days);
  const first = trend[0];
  const from = first.date > startDay ? first : { date: startDay, trend: trendOn(trend, startDay) as number };
  const span = diffDays(from.date, trend[trend.length - 1].date);
  if (span < 7) return null;
  return ((end - from.trend) / span) * 7;
}

/** Goal as a signed kg/week number: losing is negative. */
export function goalRate(p: Pick<Profile, "goal" | "targetRateKg">): number {
  if (p.goal === "lose") return -Math.abs(p.targetRateKg);
  if (p.goal === "gain") return Math.abs(p.targetRateKg);
  return 0;
}

export type Targets = { calories: number; protein: number; carbs: number; fat: number };

const round25 = (n: number) => Math.round(n / 25) * 25;
export const MIN_CALORIES = 1200;

/** Protein from body weight, fat ≈ 25% of calories, carbs get the rest. */
export function macroTargets(calories: number, weightKg: number, proteinPerKg: number): Targets {
  const protein = Math.round(weightKg * proteinPerKg);
  const fat = Math.round((calories * 0.25) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));
  return { calories, protein, carbs, fat };
}

/** First targets: expenditure plus the daily surplus/deficit the goal rate implies. */
export function initialCalories(tdee: number, p: Pick<Profile, "goal" | "targetRateKg">): number {
  return Math.max(MIN_CALORIES, round25(tdee + (goalRate(p) * KCAL_PER_KG) / 7));
}

export type CheckInResult = { calories: number; delta: number; headline: string; detail: string };

/**
 * Weekly check-in rule. Compare how fast the trend is actually moving with
 * the plan, and nudge calories by 150–250 kcal only when they disagree by
 * more than 0.1 kg/week.
 */
export function checkInCalories(args: {
  currentCalories: number;
  actual: number | null; // kg/week
  goal: number; // kg/week
}): CheckInResult {
  const { currentCalories, actual, goal } = args;
  if (actual == null) {
    return {
      calories: currentCalories,
      delta: 0,
      headline: "Holding your targets",
      detail: "There are not enough weigh-ins yet to measure your rate of change, so nothing changes this week.",
    };
  }
  const diff = actual - goal; // positive: weight is running higher than the plan
  const fmtRate = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)} kg/week`;
  const rates = `Trend: ${fmtRate(actual)}. Plan: ${fmtRate(goal)}.`;
  if (Math.abs(diff) <= 0.1) {
    return { calories: currentCalories, delta: 0, headline: "On track, targets stay the same", detail: rates };
  }
  const size = Math.min(250, Math.max(150, round25(Math.abs(diff) * (KCAL_PER_KG / 7))));
  const delta = diff > 0 ? -size : size;
  const calories = Math.max(MIN_CALORIES, currentCalories + delta);
  return {
    calories,
    delta: calories - currentCalories,
    headline: `Energy ${delta < 0 ? "comes down" : "goes up"} by ${(Math.round(kcalToKj(size) / 10) * 10).toLocaleString("en-AU")} kJ`,
    detail:
      rates +
      (delta < 0
        ? " Your trend is running above the plan, so a slightly lower target brings it back in line."
        : " Your trend is running below the plan, so a slightly higher target brings it back in line."),
  };
}

/** Days in the last week that look only partly logged: under 60% of that week's typical day. */
export function partlyLoggedDays(intake: Map<string, number>, today: string): { date: string; kcal: number; typical: number }[] {
  const days: { date: string; kcal: number }[] = [];
  for (let i = 7; i >= 1; i--) {
    const date = addDays(today, -i);
    days.push({ date, kcal: intake.get(date) ?? 0 });
  }
  const logged = days.filter((d) => d.kcal > 0).map((d) => d.kcal).sort((a, b) => a - b);
  if (logged.length < 3) return [];
  const typical = logged[Math.floor(logged.length / 2)];
  return days.filter((d) => d.kcal > 0 && d.kcal < typical * 0.6).map((d) => ({ ...d, typical }));
}

/** Next check-in day strictly after `lastCheckIn` (or today if never checked in). */
export function nextCheckIn(lastCheckIn: string | null, checkInDay: number, today: string): string {
  if (!lastCheckIn) return today;
  let d = addDays(lastCheckIn, 1);
  for (let i = 0; i < 7; i++) {
    const wd = new Date(d + "T00:00:00Z").getUTCDay();
    if (wd === checkInDay) break;
    d = addDays(d, 1);
  }
  return d;
}
