"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { isDay } from "@/lib/dates";
import { MEASUREMENT_TYPES } from "@/lib/measurements";


export async function saveMeasurements(fd: FormData) {
  const date = String(fd.get("date"));
  if (!isDay(date)) throw new Error("Bad date");
  for (const type of MEASUREMENT_TYPES) {
    const v = parseFloat(String(fd.get(type) ?? "").replace(",", "."));
    if (!Number.isFinite(v) || v <= 0) continue;
    await db.bodyMeasurement.upsert({ where: { date_type: { date, type } }, create: { date, type, valueCm: v }, update: { valueCm: v } });
  }
  revalidatePath("/progress");
}

export async function deleteMeasurement(id: number) {
  await db.bodyMeasurement.delete({ where: { id } });
  revalidatePath("/progress");
}

export async function addPhoto(input: { date: string; image: string; note: string }) {
  if (!isDay(input.date)) throw new Error("Bad date");
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(input.image) || input.image.length > 3_500_000) throw new Error("Image is not supported or too large");
  await db.progressPhoto.create({ data: { date: input.date, image: input.image, note: input.note.trim().slice(0, 200) } });
  revalidatePath("/progress");
}

export async function deletePhoto(id: number) {
  await db.progressPhoto.delete({ where: { id } });
  revalidatePath("/progress");
}
