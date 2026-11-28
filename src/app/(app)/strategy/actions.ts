"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { addDays, today } from "@/lib/dates";
import { checkInCalories, macroTargets } from "@/lib/nutrition";
import { getNutritionState } from "@/lib/nutrition-data";

/** Check-in step 1: remember which of the last 7 days to leave out of the estimate. */
export async function saveExclusions(fd: FormData) {
  const now = today();
  const excluded = new Set(fd.getAll("exclude").map(String));
  for (let i = 1; i <= 7; i++) {
    const date = addDays(now, -i);
    const flag = excluded.has(date);
    await db.dayStatus.upsert({ where: { date }, create: { date, excluded: flag }, update: { excluded: flag } });
  }
  redirect("/strategy/check-in?step=2");
}

/** Check-in step 2: accept the proposed targets (or keep the current ones). */
export async function acceptTargets(fd: FormData) {
  const keep = fd.get("choice") === "keep";
  const state = await getNutritionState();
  const proposal = checkInCalories({ currentCalories: state.targets.calories, actual: state.rate, goal: state.goalRate });
  const calories = keep ? state.targets.calories : proposal.calories;
  const t = macroTargets(calories, state.currentWeight, state.settings.proteinPerKg);
  await db.weeklyTarget.create({
    data: {
      weekStart: today(),
      ...t,
      tdee: state.estimate.status === "live" ? state.tdee : null,
      note: keep ? "Kept previous targets" : proposal.headline,
      status: "accepted",
    },
  });
  revalidatePath("/", "layout");
  redirect("/strategy");
}
