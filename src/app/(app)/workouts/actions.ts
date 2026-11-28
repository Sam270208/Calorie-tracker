"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { today } from "@/lib/dates";
import { getSettings } from "@/lib/seed";
import { SET_TYPES, applyPlan, progress, sessionPlan, toBaseWeight } from "@/lib/training";
import { lastPerformance, loadLoggerExercise, type LogRow, type LoggerExercise } from "./data";

type SetInput = { setNumber: number; weightKg: number; reps: number; rir: number | null; setType: string; side: string };

function cleanSet(s: SetInput) {
  const weightKg = Number(s.weightKg);
  const reps = Math.round(Number(s.reps));
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg < 0 || reps < 0) throw new Error("Invalid set");
  const rir = s.rir == null || !Number.isFinite(Number(s.rir)) ? null : Math.max(0, Math.min(10, Math.round(Number(s.rir))));
  return {
    setNumber: Math.max(1, Math.round(Number(s.setNumber)) || 1),
    weightKg: Math.round(weightKg * 100) / 100,
    reps,
    rir,
    setType: (SET_TYPES as readonly string[]).includes(s.setType) ? s.setType : "normal",
    side: ["both", "left", "right"].includes(s.side) ? s.side : "both",
  };
}

const row = (s: LogRow): LogRow => ({ id: s.id, setNumber: s.setNumber, weightKg: s.weightKg, reps: s.reps, rir: s.rir, setType: s.setType, side: s.side });

// ── Starting sessions ──

export async function startProgramSession(formData: FormData) {
  const dayId = Number(formData.get("programDayId"));
  const gymId = Number(formData.get("gymProfileId")) || null;
  const day = await db.programDay.findUnique({
    where: { id: dayId },
    include: { program: true, exercises: { orderBy: { order: "asc" }, include: { exercise: true } } },
  });
  if (!day) return;
  const date = today();
  const [gym, sessionsDone, library] = await Promise.all([
    gymId ? db.gymProfile.findUnique({ where: { id: gymId } }) : null,
    db.workoutSession.count({ where: { programDay: { programId: day.programId } } }),
    db.exercise.findMany(),
  ]);
  const program = day.program.startDate ? day.program : await db.program.update({ where: { id: day.programId }, data: { startDate: date } });
  const plan = sessionPlan(program, date, sessionsDone);
  const usedIds = new Set(day.exercises.map((e) => e.exerciseId));

  const session = await db.workoutSession.create({
    data: { date, name: day.name, programDayId: day.id, gymProfileId: gym?.id ?? null, isDeload: plan.isDeload, notes: "" },
  });

  for (const [order, pe] of day.exercises.entries()) {
    // The gym decides what is possible today: swap in the same movement on equipment it has.
    let exercise = pe.exercise;
    let swappedFrom: string | null = null;
    if (gym && gym.equipment.length && !gym.equipment.includes(exercise.equipment)) {
      const alt = library.find((e) => e.pattern && e.pattern === exercise.pattern && gym.equipment.includes(e.equipment) && !usedIds.has(e.id));
      if (alt) {
        swappedFrom = exercise.name;
        exercise = alt;
        usedIds.add(alt.id);
      }
    }
    let base = { sets: pe.sets, repMin: pe.repMin, repMax: pe.repMax, targetRir: pe.targetRir, targetWeightKg: swappedFrom ? null : pe.targetWeightKg };
    if (base.targetWeightKg == null) {
      // No working weight yet: start from the last time this lift was trained, if ever.
      const { last } = await lastPerformance(exercise.id, session.id);
      const top = Math.max(0, ...last.filter((s) => s.setType === "normal" || s.setType === "failure").map((s) => s.weightKg));
      base = { ...base, targetWeightKg: top > 0 ? top : null };
    }
    const rx = applyPlan(base, plan);
    await db.sessionExercise.create({
      data: {
        sessionId: session.id,
        exerciseId: exercise.id,
        order,
        programExerciseId: swappedFrom ? null : pe.id,
        sets: rx.sets,
        repMin: rx.repMin,
        repMax: rx.repMax,
        targetRir: rx.targetRir,
        restSeconds: pe.restSeconds,
        targetWeightKg: rx.targetWeightKg,
        supersetGroup: pe.supersetGroup,
        notes: swappedFrom ? `Swapped in for ${swappedFrom} (not available at ${gym!.name}).` : pe.notes,
      },
    });
  }
  revalidatePath("/", "layout");
  redirect(`/workouts/${session.id}`);
}

export async function startOneOff(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim() || "Workout";
  const gymId = Number(formData.get("gymProfileId")) || null;
  const session = await db.workoutSession.create({ data: { date: today(), name, gymProfileId: gymId } });
  revalidatePath("/", "layout");
  redirect(`/workouts/${session.id}`);
}

// ── Sets ──

export async function logSet(sessionExerciseId: number, input: SetInput): Promise<LogRow> {
  const created = await db.setLog.create({ data: { sessionExerciseId, ...cleanSet(input) } });
  return row(created);
}

export async function updateSet(id: number, input: SetInput): Promise<LogRow> {
  return row(await db.setLog.update({ where: { id }, data: cleanSet(input) }));
}

export async function deleteSet(id: number) {
  await db.setLog.delete({ where: { id } });
}

// ── Exercises inside a session ──

export async function updateSessionExercise(id: number, patch: { notes?: string; restSeconds?: number }) {
  await db.sessionExercise.update({
    where: { id },
    data: {
      ...(patch.notes != null ? { notes: patch.notes.slice(0, 2000) } : {}),
      ...(patch.restSeconds != null ? { restSeconds: Math.max(0, Math.min(900, Math.round(patch.restSeconds))) } : {}),
    },
  });
}

export async function addSessionExercise(sessionId: number, exerciseId: number): Promise<LoggerExercise | null> {
  const settings = await getSettings();
  const max = await db.sessionExercise.aggregate({ where: { sessionId }, _max: { order: true } });
  const { last } = await lastPerformance(exerciseId, sessionId);
  const top = Math.max(0, ...last.filter((s) => s.setType === "normal" || s.setType === "failure").map((s) => s.weightKg));
  const se = await db.sessionExercise.create({
    data: { sessionId, exerciseId, order: (max._max.order ?? -1) + 1, restSeconds: settings.restSeconds, targetWeightKg: top > 0 ? top : null },
  });
  return loadLoggerExercise(se.id);
}

/** Swap the lift for this session only. The program itself is never changed from here. */
export async function swapSessionExercise(sessionExerciseId: number, exerciseId: number): Promise<LoggerExercise | null> {
  const { last } = await lastPerformance(exerciseId, -1);
  const top = Math.max(0, ...last.filter((s) => s.setType === "normal" || s.setType === "failure").map((s) => s.weightKg));
  await db.$transaction([
    db.setLog.deleteMany({ where: { sessionExerciseId } }),
    db.sessionExercise.update({ where: { id: sessionExerciseId }, data: { exerciseId, programExerciseId: null, targetWeightKg: top > 0 ? top : null } }),
  ]);
  return loadLoggerExercise(sessionExerciseId);
}

export async function removeSessionExercise(id: number) {
  await db.sessionExercise.delete({ where: { id } });
}

// ── Session level ──

export async function updateSession(id: number, patch: { notes?: string; name?: string }) {
  await db.workoutSession.update({
    where: { id },
    data: {
      ...(patch.notes != null ? { notes: patch.notes.slice(0, 4000) } : {}),
      ...(patch.name != null && patch.name.trim() ? { name: patch.name.trim().slice(0, 80) } : {}),
    },
  });
}

/**
 * Finish a workout: stamp the duration and run Smart Progression.
 * Progression only ever touches ProgramExercise.targetWeightKg and nextNote. It never
 * adds, removes or swaps program exercises. Deload sessions do not move weights.
 */
export async function finishSession(id: number) {
  const session = await db.workoutSession.findUnique({
    where: { id },
    include: { exercises: { include: { exercise: true, setLogs: true } } },
  });
  if (!session) redirect("/workouts");
  if (!session.finishedAt) {
    const now = new Date();
    const durationMin = Math.max(1, Math.min(600, Math.round((now.getTime() - session.startedAt.getTime()) / 60000)));
    await db.workoutSession.update({ where: { id }, data: { finishedAt: now, durationMin } });

    if (session.programDayId && !session.isDeload) {
      const settings = await getSettings();
      const ids = session.exercises.map((e) => e.programExerciseId).filter((x): x is number => x != null);
      const programExercises = await db.programExercise.findMany({ where: { id: { in: ids } } });
      for (const se of session.exercises) {
        const pe = programExercises.find((p) => p.id === se.programExerciseId);
        if (!pe || pe.exerciseId !== se.exerciseId) continue;
        const result = progress(se.setLogs, se, se.exercise.muscleGroup, settings);
        if (result.action === "none" || result.nextWeightKg == null) continue;
        // Periodised days run on a shifted rep range; store the weight in base-range terms.
        const shift = se.repMin - pe.repMin;
        const base = shift ? toBaseWeight(result.nextWeightKg, shift) : result.nextWeightKg;
        await db.programExercise.update({ where: { id: pe.id }, data: { targetWeightKg: base, nextNote: result.note } });
      }
    }
  }
  revalidatePath("/", "layout");
  redirect(`/workouts/${id}`);
}

export async function deleteSession(formData: FormData) {
  await db.workoutSession.delete({ where: { id: Number(formData.get("id")) } });
  revalidatePath("/", "layout");
  redirect("/workouts");
}
