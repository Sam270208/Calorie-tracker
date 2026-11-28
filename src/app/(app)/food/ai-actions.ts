"use server";

import { revalidatePath } from "next/cache";
import { AIError, hasAI, parseDataUrl } from "@/lib/ai/client";
import { estimateMeal, mealForTime, type MealEstimate } from "@/lib/ai/meal";
import { db } from "@/lib/db";
import { isDay, nowTime } from "@/lib/dates";

const MEALS = ["breakfast", "lunch", "dinner", "snacks"];
type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Step 1: send the photo and/or note to Claude and get an editable estimate back. */
export async function analyseMeal(input: { image?: string; note?: string }): Promise<Result<{ estimate: MealEstimate; meal: string; time: string }>> {
  try {
    if (!hasAI()) throw new AIError("Claude is not connected yet. Add ANTHROPIC_API_KEY to the Vercel project to turn this on.");
    if (!input.image && !input.note?.trim()) throw new AIError("Add a photo or describe what you ate.");
    const estimate = await estimateMeal({ image: input.image ? parseDataUrl(input.image) : undefined, note: input.note?.slice(0, 500) });
    if (!estimate.isFood || estimate.items.length === 0) throw new AIError("I could not find any food in that. Try another photo, or describe the meal in words.");
    const time = nowTime();
    return { ok: true, data: { estimate, meal: mealForTime(time), time } };
  } catch (e) {
    if (e instanceof AIError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong while analysing that. Please try again." };
  }
}

/** Step 2: log the (possibly edited) estimate. The meal and time were worked out for me. */
export async function logEstimate(input: {
  date: string;
  meal: string;
  time: string;
  source: "photo" | "text";
  items: { name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number }[];
}) {
  if (!isDay(input.date) || !MEALS.includes(input.meal)) throw new Error("Bad input");
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
  const rows = input.items
    .filter((i) => i.name.trim() && n(i.kcal) + n(i.grams) > 0)
    .slice(0, 12)
    .map((i) => ({
      date: input.date,
      meal: input.meal,
      name: i.name.trim().slice(0, 120),
      grams: n(i.grams),
      kcal: n(i.kcal),
      protein: n(i.protein),
      carbs: n(i.carbs),
      fat: n(i.fat),
      source: input.source,
      eatenAt: /^\d{2}:\d{2}$/.test(input.time) ? input.time : null,
    }));
  if (rows.length === 0) return 0;
  await db.foodLogEntry.createMany({ data: rows });
  revalidatePath("/food");
  revalidatePath("/");
  return rows.length;
}
