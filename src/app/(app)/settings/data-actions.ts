"use server";

import { revalidatePath } from "next/cache";
import { BACKUP_TABLES, SERIAL_TABLES, type BackupTable } from "@/lib/backup";
import { isDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { guessExercise, workingWeight, type ImportSession } from "@/lib/workout-import";

type Delegate = { deleteMany: () => Promise<unknown>; createMany: (args: { data: unknown[]; skipDuplicates?: boolean }) => Promise<unknown> };
const table = (t: string) => {
  if (!BACKUP_TABLES.includes(t as BackupTable)) throw new Error(`Unknown table ${t}`);
  return (db as unknown as Record<string, Delegate>)[t];
};

// Restore runs as: begin (wipe) → chunks (rows, table by table) → finish.
// The browser drives it so a large backup never has to fit in one request.

export async function importBegin() {
  for (const t of [...BACKUP_TABLES].reverse()) await table(t).deleteMany();
}

export async function importChunk(t: string, rows: unknown[]) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  await table(t).createMany({ data: rows, skipDuplicates: true });
}

export async function importFinish() {
  for (const name of Object.values(SERIAL_TABLES)) {
    await db.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"${name}"', 'id'), COALESCE((SELECT MAX(id) FROM "${name}"), 0) + 1, false)`);
  }
  await db.userSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  revalidatePath("/", "layout");
}

// ───────────── Workout history from another app ─────────────

export type HistoryResult = { sessions: number; sets: number; exercises: number; already: number; weightsSet: number };

/**
 * Save workouts read from a history export. Safe to run twice: a workout
 * already here (same date and name) is left alone. Exercises keep the names
 * from the export, sessions are tied to my program's days where the names
 * match, and program exercises with no weight yet start from what I last lifted.
 */
export async function importWorkoutHistory(sessions: ImportSession[]): Promise<HistoryResult> {
  if (!Array.isArray(sessions) || sessions.length === 0 || sessions.length > 2000) throw new Error("Nothing to import.");
  const settings = await db.userSettings.findUniqueOrThrow({ where: { id: 1 } });

  // Exercises: reuse by name, create the rest with a first guess at what they train.
  const byName = new Map((await db.exercise.findMany()).map((e) => [e.name.toLowerCase(), e]));
  let newExercises = 0;
  for (const name of new Set(sessions.flatMap((s) => s.exercises.map((e) => e.name.trim().slice(0, 80))))) {
    if (!name || byName.has(name.toLowerCase())) continue;
    byName.set(name.toLowerCase(), await db.exercise.create({ data: { name, ...guessExercise(name) } }));
    newExercises++;
  }

  const program = await db.program.findFirst({ where: { isActive: true }, include: { days: { include: { exercises: true } } } });
  const dayByName = new Map((program?.days ?? []).map((d) => [d.name.trim().toLowerCase(), d.id]));
  const existing = new Set((await db.workoutSession.findMany({ select: { date: true, name: true } })).map((s) => `${s.date}|${s.name.toLowerCase()}`));

  const result: HistoryResult = { sessions: 0, sets: 0, exercises: newExercises, already: 0, weightsSet: 0 };
  for (const s of sessions) {
    if (!isDay(s.date) || s.exercises.length === 0) continue;
    const name = String(s.name).trim().slice(0, 60) || "Workout";
    if (existing.has(`${s.date}|${name.toLowerCase()}`)) {
      result.already++;
      continue;
    }
    const startedAt = new Date(`${s.date}T01:00:00Z`); // around midday local time
    const minutes = s.durationMin != null && s.durationMin > 0 && s.durationMin < 600 ? Math.round(s.durationMin) : null;
    await db.workoutSession.create({
      data: {
        date: s.date,
        name,
        programDayId: dayByName.get(name.toLowerCase()) ?? null,
        startedAt,
        finishedAt: new Date(startedAt.getTime() + (minutes ?? 60) * 60000),
        durationMin: minutes,
        notes: "Imported from my earlier app",
        exercises: {
          create: s.exercises.slice(0, 40).map((e, order) => {
            const sets = e.sets.slice(0, 30);
            const working = sets.filter((x) => x.setType !== "warmup");
            const reps = (working.length ? working : sets).map((x) => x.reps);
            result.sets += sets.length;
            return {
              order,
              exerciseId: byName.get(e.name.trim().slice(0, 80).toLowerCase())!.id,
              sets: Math.max(1, working.length),
              repMin: Math.min(...reps),
              repMax: Math.max(...reps),
              restSeconds: settings.restSeconds,
              targetWeightKg: workingWeight(sets),
              setLogs: {
                create: sets.map((x, i) => ({
                  setNumber: i + 1,
                  weightKg: Number.isFinite(x.weightKg) && x.weightKg >= 0 ? x.weightKg : 0,
                  reps: Math.max(0, Math.floor(x.reps)),
                  rir: x.rir != null ? Math.min(10, Math.max(0, Math.round(x.rir))) : null,
                  setType: ["normal", "warmup", "drop", "partial", "myo", "failure"].includes(x.setType) ? x.setType : "normal",
                })),
              },
            };
          }),
        },
      },
    });
    existing.add(`${s.date}|${name.toLowerCase()}`);
    result.sessions++;
  }

  // Workouts imported before the program existed: tie them to its days now.
  for (const day of program?.days ?? []) {
    await db.workoutSession.updateMany({
      where: { programDayId: null, notes: { startsWith: "Imported" }, name: { equals: day.name.trim(), mode: "insensitive" } },
      data: { programDayId: day.id },
    });
  }

  // Give my program a starting weight for each exercise that has none: what I used most recently.
  const latest = new Map<number, number>();
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const e of s.exercises) {
      const w = workingWeight(e.sets);
      const id = byName.get(e.name.trim().slice(0, 80).toLowerCase())?.id;
      if (w != null && id != null) latest.set(id, w);
    }
  }
  for (const pe of (program?.days ?? []).flatMap((d) => d.exercises)) {
    const w = latest.get(pe.exerciseId);
    if (pe.targetWeightKg == null && w != null) {
      await db.programExercise.update({ where: { id: pe.id }, data: { targetWeightKg: w } });
      result.weightsSet++;
    }
  }

  revalidatePath("/", "layout");
  return result;
}
