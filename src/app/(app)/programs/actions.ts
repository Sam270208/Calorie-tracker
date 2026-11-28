"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { today } from "@/lib/dates";
import { EQUIPMENT, getSettings } from "@/lib/seed";
import { generateProgram, splitsForDays, type GenInput } from "@/lib/training";

const int = (v: unknown, fallback: number, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

async function gymEquipment(gymId: number | null): Promise<string[]> {
  if (!gymId) return EQUIPMENT;
  const gym = await db.gymProfile.findUnique({ where: { id: gymId } });
  return gym?.equipment.length ? gym.equipment : EQUIPMENT;
}

export async function generateProgramAction(formData: FormData) {
  const settings = await getSettings();
  const daysPerWeek = int(formData.get("daysPerWeek"), 3, 2, 6);
  const allowed = splitsForDays(daysPerWeek);
  const split = allowed.includes(String(formData.get("split"))) ? String(formData.get("split")) : allowed[0];
  const gymId = Number(formData.get("gymProfileId")) || null;
  const deload = String(formData.get("deload") ?? "default");
  const input: GenInput = {
    goal: formData.get("goal") === "strength" ? "strength" : "hypertrophy",
    experience: (["beginner", "intermediate", "advanced"] as const).find((e) => e === formData.get("experience")) ?? "intermediate",
    daysPerWeek,
    split,
    sessionMinutes: int(formData.get("sessionMinutes"), 60, 20, 180),
    equipment: await gymEquipment(gymId),
    emphasise: formData.getAll("emphasise").map(String),
    avoid: formData.getAll("avoid").map(String),
  };
  const library = await db.exercise.findMany();
  const plan = generateProgram(input, library);
  const program = await db.program.create({
    data: {
      name: plan.name,
      split,
      goal: input.goal,
      daysPerWeek,
      periodisation: String(formData.get("periodisation") ?? "static"),
      deloadEveryWeeks: deload === "none" ? 0 : deload === "default" ? settings.deloadEveryWeeks : int(deload, 6, 2, 12),
      gymProfileId: gymId,
      days: {
        create: plan.days.map((d, i) => ({
          dayIndex: i,
          name: d.name,
          exercises: { create: d.exercises.map((e, order) => ({ ...e, order })) },
        })),
      },
    },
  });
  revalidatePath("/programs");
  redirect(`/programs/${program.id}`);
}

export async function createBlankProgram(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim() || "My program";
  const program = await db.program.create({
    data: { name, split: "custom", daysPerWeek: 1, days: { create: [{ dayIndex: 0, name: "Day 1" }] } },
  });
  revalidatePath("/programs");
  redirect(`/programs/${program.id}`);
}

export async function setActiveProgram(formData: FormData) {
  const id = Number(formData.get("id"));
  const program = await db.program.findUnique({ where: { id } });
  if (!program) return;
  await db.$transaction([
    db.program.updateMany({ where: { isActive: true }, data: { isActive: false } }),
    db.program.update({ where: { id }, data: { isActive: true, startDate: program.startDate ?? today() } }),
  ]);
  revalidatePath("/", "layout");
}

export async function deactivateProgram(formData: FormData) {
  await db.program.update({ where: { id: Number(formData.get("id")) }, data: { isActive: false } });
  revalidatePath("/", "layout");
}

export async function deleteProgram(formData: FormData) {
  await db.program.delete({ where: { id: Number(formData.get("id")) } });
  revalidatePath("/", "layout");
  redirect("/programs");
}

export type EditorExercise = {
  id?: number;
  exerciseId: number;
  sets: number;
  repMin: number;
  repMax: number;
  targetRir: number;
  restSeconds: number;
  supersetGroup: number | null;
  targetWeightKg: number | null;
  notes: string;
};
export type EditorProgram = {
  name: string;
  goal: string;
  periodisation: string;
  deloadEveryWeeks: number;
  gymProfileId: number | null;
  startDate: string | null;
  days: { id?: number; name: string; exercises: EditorExercise[] }[];
};

/** Save the whole program from the editor. Existing rows keep their ids so history stays linked. */
export async function saveProgram(id: number, p: EditorProgram) {
  const existing = await db.program.findUnique({ where: { id }, include: { days: { include: { exercises: true } } } });
  if (!existing) return { ok: false };
  const keepDays = new Set(p.days.map((d) => d.id).filter(Boolean));
  const keepEx = new Set(p.days.flatMap((d) => d.exercises.map((e) => e.id)).filter(Boolean));

  await db.$transaction(async (tx) => {
    await tx.program.update({
      where: { id },
      data: {
        name: p.name.trim() || "My program",
        goal: p.goal === "strength" ? "strength" : "hypertrophy",
        periodisation: p.periodisation,
        deloadEveryWeeks: int(p.deloadEveryWeeks, 0, 0, 12),
        gymProfileId: p.gymProfileId,
        startDate: p.startDate && /^\d{4}-\d{2}-\d{2}$/.test(p.startDate) ? p.startDate : existing.startDate,
        daysPerWeek: Math.max(1, p.days.length),
      },
    });
    await tx.programExercise.deleteMany({ where: { day: { programId: id }, id: { notIn: [...keepEx] as number[] } } });
    await tx.programDay.deleteMany({ where: { programId: id, id: { notIn: [...keepDays] as number[] } } });
    for (const [dayIndex, d] of p.days.entries()) {
      const name = d.name.trim() || `Day ${dayIndex + 1}`;
      const day =
        d.id && existing.days.some((x) => x.id === d.id)
          ? await tx.programDay.update({ where: { id: d.id }, data: { name, dayIndex } })
          : await tx.programDay.create({ data: { programId: id, name, dayIndex } });
      for (const [order, e] of d.exercises.entries()) {
        const data = {
          programDayId: day.id,
          order,
          exerciseId: e.exerciseId,
          sets: int(e.sets, 3, 1, 12),
          repMin: int(e.repMin, 8, 1, 100),
          repMax: Math.max(int(e.repMin, 8, 1, 100), int(e.repMax, 12, 1, 100)),
          targetRir: int(e.targetRir, 2, 0, 6),
          restSeconds: int(e.restSeconds, 120, 0, 900),
          supersetGroup: e.supersetGroup ? int(e.supersetGroup, 1, 1, 9) : null,
          targetWeightKg: e.targetWeightKg != null && Number.isFinite(Number(e.targetWeightKg)) ? Math.max(0, Number(e.targetWeightKg)) : null,
          notes: e.notes ?? "",
        };
        if (e.id && keepEx.has(e.id)) await tx.programExercise.update({ where: { id: e.id }, data });
        else await tx.programExercise.create({ data });
      }
    }
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

// ── Gym profiles ──

export async function saveGym(formData: FormData) {
  const id = Number(formData.get("id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;
  const equipment = formData.getAll("equipment").map(String).filter((e) => EQUIPMENT.includes(e));
  if (id) await db.gymProfile.update({ where: { id }, data: { name, equipment } });
  else await db.gymProfile.create({ data: { name, equipment } });
  revalidatePath("/programs/gyms");
}

export async function setDefaultGym(formData: FormData) {
  const id = Number(formData.get("id"));
  await db.$transaction([
    db.gymProfile.updateMany({ data: { isDefault: false } }),
    db.gymProfile.update({ where: { id }, data: { isDefault: true } }),
  ]);
  revalidatePath("/programs/gyms");
}

export async function deleteGym(formData: FormData) {
  await db.gymProfile.delete({ where: { id: Number(formData.get("id")) } });
  revalidatePath("/programs/gyms");
}
