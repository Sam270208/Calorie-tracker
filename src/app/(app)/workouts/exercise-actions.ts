"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { EQUIPMENT, MUSCLES } from "@/lib/seed";

/** Add a new exercise straight from the picker (there is no separate library page). */
export async function createExercise(input: { name: string; muscleGroup: string; equipment: string }) {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new Error("Name is required");
  const existing = await db.exercise.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
  const row =
    existing ??
    (await db.exercise.create({
      data: {
        name,
        muscleGroup: MUSCLES.includes(input.muscleGroup) ? input.muscleGroup : "core",
        equipment: EQUIPMENT.includes(input.equipment) ? input.equipment : "other",
      },
    }));
  revalidatePath("/", "layout");
  return { id: row.id, name: row.name, muscleGroup: row.muscleGroup, equipment: row.equipment, pattern: row.pattern };
}
