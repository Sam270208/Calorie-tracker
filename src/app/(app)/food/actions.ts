"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { isDay } from "@/lib/dates";

const MEALS = ["breakfast", "lunch", "dinner", "snacks"];
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const done = () => {
  revalidatePath("/food");
  revalidatePath("/");
};
const assertDay = (d: string) => {
  if (!isDay(d)) throw new Error("Bad date");
};
const assertMeal = (m: string) => {
  if (!MEALS.includes(m)) throw new Error("Bad meal");
};

type FoodLike = { id: number; name: string; kcal: number; protein: number; carbs: number; fat: number };
const snapshot = (food: FoodLike, grams: number) => ({
  foodId: food.id,
  name: food.name,
  grams,
  kcal: (food.kcal * grams) / 100,
  protein: (food.protein * grams) / 100,
  carbs: (food.carbs * grams) / 100,
  fat: (food.fat * grams) / 100,
});

export async function saveFood(input: {
  id?: number;
  name: string;
  basis: "100g" | "serving"; // how the numbers were entered
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  servingGrams?: number | null;
  servingLabel?: string;
}) {
  const name = input.name.trim();
  if (!name) throw new Error("Name is required");
  const servingGrams = input.servingGrams && input.servingGrams > 0 ? num(input.servingGrams) : null;
  if (input.basis === "serving" && !servingGrams) throw new Error("Serving size in grams is required");
  // Stored per 100 g regardless of how it was typed in.
  const k = input.basis === "serving" ? 100 / (servingGrams as number) : 1;
  const data = {
    name,
    kcal: Math.max(0, num(input.kcal) * k),
    protein: Math.max(0, num(input.protein) * k),
    carbs: Math.max(0, num(input.carbs) * k),
    fat: Math.max(0, num(input.fat) * k),
    servingGrams,
    servingLabel: input.servingLabel?.trim() || null,
  };
  const food = input.id ? await db.food.update({ where: { id: input.id }, data }) : await db.food.create({ data });
  done();
  revalidatePath("/food/foods");
  return food;
}

export async function deleteFood(id: number) {
  await db.food.delete({ where: { id } }); // log entries keep their snapshot
  done();
  revalidatePath("/food/foods");
}

export async function logItems(date: string, meal: string, items: { foodId: number; grams: number }[]) {
  assertDay(date);
  assertMeal(meal);
  const clean = items.filter((i) => num(i.grams) > 0);
  if (clean.length === 0) return;
  const foods = await db.food.findMany({ where: { id: { in: clean.map((i) => i.foodId) } } });
  const byId = new Map(foods.map((f) => [f.id, f]));
  await db.foodLogEntry.createMany({
    data: clean.filter((i) => byId.has(i.foodId)).map((i) => ({ date, meal, ...snapshot(byId.get(i.foodId)!, num(i.grams)) })),
  });
  done();
}

export async function logRecipe(date: string, meal: string, recipeId: number) {
  const recipe = await db.recipe.findUniqueOrThrow({ where: { id: recipeId }, include: { items: true } });
  await logItems(date, meal, recipe.items.map((i) => ({ foodId: i.foodId, grams: i.grams })));
}

export async function updateEntry(id: number, grams: number) {
  const entry = await db.foodLogEntry.findUniqueOrThrow({ where: { id } });
  const g = num(grams);
  if (g <= 0) {
    await db.foodLogEntry.delete({ where: { id } });
  } else {
    const k = entry.grams > 0 ? g / entry.grams : 1;
    await db.foodLogEntry.update({
      where: { id },
      data: { grams: g, kcal: entry.kcal * k, protein: entry.protein * k, carbs: entry.carbs * k, fat: entry.fat * k },
    });
  }
  done();
}

export async function deleteEntry(id: number) {
  await db.foodLogEntry.delete({ where: { id } });
  done();
}

/** Copy entries from one day (optionally one meal) onto another day. */
export async function copyEntries(fromDate: string, toDate: string, meal?: string, toMeal?: string) {
  assertDay(fromDate);
  assertDay(toDate);
  if (meal) assertMeal(meal);
  if (toMeal) assertMeal(toMeal);
  const rows = await db.foodLogEntry.findMany({ where: { date: fromDate, ...(meal ? { meal } : {}) }, orderBy: { id: "asc" } });
  if (rows.length === 0) return 0;
  await db.foodLogEntry.createMany({
    data: rows.map((r) => ({
      date: toDate,
      meal: toMeal ?? r.meal,
      foodId: r.foodId,
      name: r.name,
      grams: r.grams,
      kcal: r.kcal,
      protein: r.protein,
      carbs: r.carbs,
      fat: r.fat,
    })),
  });
  done();
  return rows.length;
}

export async function saveMealAsRecipe(date: string, meal: string, name: string) {
  assertDay(date);
  assertMeal(meal);
  const rows = await db.foodLogEntry.findMany({ where: { date, meal, foodId: { not: null } }, orderBy: { id: "asc" } });
  if (rows.length === 0) throw new Error("Nothing in this meal to save");
  await db.recipe.create({
    data: { name: name.trim() || `${meal} ${date}`, items: { create: rows.map((r) => ({ foodId: r.foodId!, grams: r.grams })) } },
  });
  done();
  revalidatePath("/food/foods");
}

export async function deleteRecipe(id: number) {
  await db.recipe.delete({ where: { id } });
  done();
  revalidatePath("/food/foods");
}

export async function logWeight(date: string, weightKg: number | null) {
  assertDay(date);
  const w = num(weightKg);
  if (!weightKg || w <= 0) {
    await db.weightLog.deleteMany({ where: { date } });
  } else {
    if (w < 20 || w > 400) throw new Error("That weight looks off");
    await db.weightLog.upsert({ where: { date }, create: { date, weightKg: w, source: "manual" }, update: { weightKg: w, source: "manual" } });
  }
  done();
  revalidatePath("/progress");
  revalidatePath("/strategy");
}
