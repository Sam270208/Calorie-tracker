// Loads everything the nutrition screens need and runs the pure maths on it.
import { db } from "./db";
import { addDays, today as todayFn, toDay } from "./dates";
import {
  actualRate,
  estimateTdee,
  formulaTdee,
  goalRate,
  initialCalories,
  macroTargets,
  nextCheckIn,
  trendOn,
  trendWeights,
  type Targets,
} from "./nutrition";
import { getSettings } from "./seed";

export type DayTotals = { kcal: number; protein: number; carbs: number; fat: number };
const ZERO: DayTotals = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

/** Per-day food totals between two days (inclusive). */
export async function getDayTotals(from: string, to: string): Promise<Map<string, DayTotals>> {
  const rows = await db.foodLogEntry.groupBy({
    by: ["date"],
    where: { date: { gte: from, lte: to } },
    _sum: { kcal: true, protein: true, carbs: true, fat: true },
  });
  return new Map(
    rows.map((r) => [r.date, { kcal: r._sum.kcal ?? 0, protein: r._sum.protein ?? 0, carbs: r._sum.carbs ?? 0, fat: r._sum.fat ?? 0 }]),
  );
}

export async function getNutritionState(day = todayFn()) {
  const settings = await getSettings();
  const [weights, totals, statuses, target, lastKnown] = await Promise.all([
    db.weightLog.findMany({ orderBy: { date: "asc" } }),
    getDayTotals(addDays(day, -35), day),
    db.dayStatus.findMany({ where: { excluded: true, date: { gte: addDays(day, -35) } } }),
    db.weeklyTarget.findFirst({ where: { status: "accepted", weekStart: { lte: day } }, orderBy: [{ weekStart: "desc" }, { id: "desc" }] }),
    db.weeklyTarget.findFirst({ where: { tdee: { not: null } }, orderBy: { id: "desc" } }),
  ]);

  const trend = trendWeights(weights);
  const currentWeight = trendOn(trend, day) ?? settings.weightKg;
  const intake = new Map([...totals].map(([d, t]) => [d, t.kcal]));
  const excluded = new Set(statuses.map((s) => s.date));
  const estimate = estimateTdee({ intake, excluded, trend, today: day });

  // While "holding", fall back to the last estimate saved at a check-in, and
  // before any data exists to the Mifflin-St Jeor starting point.
  const formula = formulaTdee(settings, currentWeight);
  const tdee = estimate.status === "live" ? estimate.tdee : (lastKnown?.tdee ?? formula);
  const tdeeSource: "live" | "last" | "formula" = estimate.status === "live" ? "live" : lastKnown?.tdee ? "last" : "formula";

  const targets: Targets = target
    ? { calories: target.calories, protein: target.protein, carbs: target.carbs, fat: target.fat }
    : macroTargets(initialCalories(tdee, settings), currentWeight, settings.proteinPerKg);

  const lastCheckIn = target ? toDay(target.createdAt) : null;
  const checkInDate = nextCheckIn(lastCheckIn, settings.checkInDay, day);

  return {
    day,
    settings,
    weights,
    trend,
    currentWeight,
    hasWeighIns: weights.length > 0,
    totals,
    intake,
    excluded,
    estimate,
    tdee,
    tdeeSource,
    formula,
    targets,
    target,
    todayTotals: totals.get(day) ?? ZERO,
    rate: actualRate(trend, day),
    goalRate: goalRate(settings),
    checkInDate,
    checkInDue: settings.onboarded && checkInDate <= day,
  };
}

export type NutritionState = Awaited<ReturnType<typeof getNutritionState>>;
