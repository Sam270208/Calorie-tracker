"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";

function read(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    muscleGroup: String(formData.get("muscleGroup") ?? "chest"),
    equipment: String(formData.get("equipment") ?? "other"),
    pattern: String(formData.get("pattern") ?? ""),
    isCompound: formData.get("isCompound") === "on",
    unilateral: formData.get("unilateral") === "on",
    notes: String(formData.get("notes") ?? "").trim(),
  };
}

export async function saveExercise(formData: FormData) {
  const data = read(formData);
  if (!data.name) return;
  const id = Number(formData.get("id") ?? 0);
  // Names are unique; if another exercise already has this name, leave things as they are.
  const clash = await db.exercise.findFirst({ where: { name: { equals: data.name, mode: "insensitive" }, NOT: id ? { id } : undefined } });
  if (clash) return;
  if (id) await db.exercise.update({ where: { id }, data });
  else await db.exercise.create({ data });
  revalidatePath("/exercises");
}

export async function deleteExercise(formData: FormData) {
  const id = Number(formData.get("id"));
  if (!id) return;
  await db.exercise.delete({ where: { id } });
  revalidatePath("/exercises");
}
