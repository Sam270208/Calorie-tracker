"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { today } from "@/lib/dates";
import { initialCalories, macroTargets } from "@/lib/nutrition";
import { getNutritionState } from "@/lib/nutrition-data";

const num = (fd: FormData, key: string, fallback: number) => {
  const n = parseFloat(String(fd.get(key) ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
};
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export async function saveProfile(fd: FormData) {
  const before = await db.userSettings.findUniqueOrThrow({ where: { id: 1 } });
  const goal = ["lose", "gain", "maintain"].includes(String(fd.get("goal"))) ? String(fd.get("goal")) : "maintain";
  // Optional: blank clears it.
  const rawGoalWeight = num(fd, "goalWeightKg", NaN);
  const goalWeightKg = Number.isFinite(rawGoalWeight) && rawGoalWeight > 0 ? clamp(rawGoalWeight, 30, 300) : null;
  const data = {
    name: String(fd.get("name") ?? "").trim(),
    sex: fd.get("sex") === "female" ? "female" : "male",
    age: Math.round(clamp(num(fd, "age", before.age), 13, 100)),
    heightCm: clamp(num(fd, "heightCm", before.heightCm), 100, 250),
    weightKg: clamp(num(fd, "weightKg", before.weightKg), 30, 300),
    goal,
    targetRateKg: clamp(num(fd, "targetRateKg", before.targetRateKg), 0, 1.5),
    goalWeightKg,
    activityFactor: clamp(num(fd, "activityFactor", before.activityFactor), 1.2, 2.2),
    checkInDay: Math.round(clamp(num(fd, "checkInDay", before.checkInDay), 0, 6)),
    proteinPerKg: clamp(num(fd, "proteinPerKg", before.proteinPerKg), 0.8, 3.5),
    onboarded: true,
  };
  await db.userSettings.update({ where: { id: 1 }, data });

  // A new goal weight starts its progress from my trend weight today.
  if (goalWeightKg !== before.goalWeightKg) {
    const goalStartKg = goalWeightKg == null ? null : (await getNutritionState()).currentWeight;
    await db.userSettings.update({ where: { id: 1 }, data: { goalStartKg } });
  }

  // First save, or a change of goal: set fresh targets straight away from the
  // current expenditure estimate. Otherwise targets only move at check-ins.
  const goalChanged = before.goal !== data.goal || before.targetRateKg !== data.targetRateKg;
  const hasTarget = (await db.weeklyTarget.count()) > 0;
  if (!hasTarget || goalChanged || fd.get("recalculate") === "on") {
    const state = await getNutritionState();
    const t = macroTargets(initialCalories(state.tdee, data), state.currentWeight, data.proteinPerKg);
    // Saving again without anything that moves the numbers must not add a second identical row.
    const latest = await db.weeklyTarget.findFirst({ where: { status: "accepted" }, orderBy: { id: "desc" } });
    const same = latest && latest.calories === t.calories && latest.protein === t.protein && latest.carbs === t.carbs && latest.fat === t.fat;
    if (!same) await db.weeklyTarget.create({
      data: { weekStart: today(), ...t, tdee: state.estimate.status === "live" ? state.tdee : null, note: hasTarget ? "Goal updated in settings" : "Starting targets", status: "accepted" },
    });
  }
  revalidatePath("/", "layout");
}

export async function saveTraining(fd: FormData) {
  const plates = String(fd.get("plates") ?? "")
    .split(/[\s,;]+/)
    .map((s) => parseFloat(s))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => b - a);
  await db.userSettings.update({
    where: { id: 1 },
    data: {
      incUpperKg: clamp(num(fd, "incUpperKg", 2.5), 0.25, 20),
      incLowerKg: clamp(num(fd, "incLowerKg", 5), 0.25, 20),
      incPercent: clamp(num(fd, "incPercent", 2.5), 0.5, 10),
      deloadEveryWeeks: Math.round(clamp(num(fd, "deloadEveryWeeks", 6), 0, 12)),
      restSeconds: Math.round(clamp(num(fd, "restSeconds", 120), 15, 600)),
      barWeightKg: clamp(num(fd, "barWeightKg", 20), 0, 40),
      ...(plates.length ? { plates } : {}),
    },
  });
  revalidatePath("/", "layout");
}

export async function saveHiddenCards(hidden: string[]) {
  await db.userSettings.update({ where: { id: 1 }, data: { dashboardCards: hidden.filter((h) => typeof h === "string").slice(0, 30) } });
  revalidatePath("/");
  revalidatePath("/settings");
}
