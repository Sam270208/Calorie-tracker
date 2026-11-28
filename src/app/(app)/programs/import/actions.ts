"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AIError, hasAI, parseDataUrl } from "@/lib/ai/client";
import { importProgram, type ImportedProgram } from "@/lib/ai/program-import";
import { db } from "@/lib/db";
import { today } from "@/lib/dates";
import { EQUIPMENT, MUSCLES } from "@/lib/seed";

type Result = { ok: true; program: ImportedProgram } | { ok: false; error: string };
const clamp = (n: unknown, lo: number, hi: number, fallback: number) => (Number.isFinite(Number(n)) ? Math.min(hi, Math.max(lo, Math.round(Number(n)))) : fallback);

/** Step 1: read my current plan from screenshots and/or a description. Nothing is saved yet. */
export async function readPlan(input: { images: string[]; note?: string }): Promise<Result> {
  try {
    if (!hasAI()) throw new AIError("Claude is not connected yet. Add ANTHROPIC_API_KEY to the Vercel project to turn this on.");
    if (input.images.length === 0 && !input.note?.trim()) throw new AIError("Add at least one screenshot, or type your plan out.");
    const images = input.images.slice(0, 6).map(parseDataUrl);
    const library = (await db.exercise.findMany({ select: { name: true }, orderBy: { name: "asc" } })).map((e) => e.name);
    const program = await importProgram({ images, note: input.note?.slice(0, 4000), library });
    if (!program.found || program.days.length === 0) throw new AIError("I could not find a workout plan in that. Try clearer screenshots, or type the plan out.");
    return { ok: true, program };
  } catch (e) {
    if (e instanceof AIError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong while reading that. Please try again." };
  }
}

/** Step 2: save the plan I checked as my program and make it the active one. */
export async function saveImportedProgram(program: ImportedProgram) {
  const settings = await db.userSettings.findUniqueOrThrow({ where: { id: 1 } });
  const days = program.days.slice(0, 7).filter((d) => d.exercises.length > 0);
  if (days.length === 0) throw new Error("Nothing to save");

  // Reuse exercises I already have (matched by name); create the rest.
  const existing = await db.exercise.findMany();
  const byName = new Map(existing.map((e) => [e.name.toLowerCase(), e]));
  for (const spec of days.flatMap((d) => d.exercises.map((e) => e.exercise))) {
    const name = spec.name.trim().slice(0, 80);
    if (!name || byName.has(name.toLowerCase())) continue;
    const created = await db.exercise.create({
      data: {
        name,
        muscleGroup: MUSCLES.includes(spec.muscleGroup) ? spec.muscleGroup : "core",
        equipment: EQUIPMENT.includes(spec.equipment) ? spec.equipment : "other",
        pattern: spec.pattern,
        isCompound: Boolean(spec.isCompound),
        unilateral: Boolean(spec.unilateral),
      },
    });
    byName.set(name.toLowerCase(), created);
  }

  const created = await db.$transaction(async (tx) => {
    await tx.program.updateMany({ where: { isActive: true }, data: { isActive: false } });
    return tx.program.create({
      data: {
        name: program.name.trim().slice(0, 80) || "My program",
        split: "custom",
        goal: program.goal === "strength" ? "strength" : "hypertrophy",
        daysPerWeek: clamp(days.length, 1, 7, 3),
        periodisation: "static",
        deloadEveryWeeks: settings.deloadEveryWeeks,
        isActive: true,
        startDate: today(),
        days: {
          create: days.map((d, dayIndex) => ({
            dayIndex,
            name: d.name.trim().slice(0, 60) || `Day ${dayIndex + 1}`,
            exercises: {
              create: d.exercises
                .filter((e) => byName.has(e.exercise.name.trim().toLowerCase()))
                .slice(0, 16)
                .map((e, order) => {
                  const repMin = clamp(e.repMin, 1, 30, 8);
                  return {
                    order,
                    exerciseId: byName.get(e.exercise.name.trim().toLowerCase())!.id,
                    sets: clamp(e.sets, 1, 10, 3),
                    repMin,
                    repMax: Math.max(repMin, clamp(e.repMax, 1, 50, 12)),
                    targetRir: clamp(e.targetRir, 0, 5, 2),
                    restSeconds: clamp(e.restSeconds, 15, 600, 120),
                    targetWeightKg: e.weightKg != null && Number.isFinite(e.weightKg) && e.weightKg > 0 ? Math.round(e.weightKg * 2) / 2 : null,
                    notes: String(e.notes ?? "").slice(0, 300),
                  };
                }),
            },
          })),
        },
      },
    });
  });
  // The new program gets a fresh week in the planner.
  await db.plannedWorkout.deleteMany({ where: { status: "planned", sessionId: null, date: { gte: today() } } });
  revalidatePath("/", "layout");
  redirect(`/programs/${created.id}`);
}
