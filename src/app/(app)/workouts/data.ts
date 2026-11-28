// Read helpers shared by the workout pages and actions (not server actions themselves).
import { db } from "@/lib/db";

export type LogRow = { id: number; setNumber: number; weightKg: number; reps: number; rir: number | null; setType: string; side: string };

export type LoggerExercise = {
  id: number; // SessionExercise id
  exerciseId: number;
  name: string;
  muscleGroup: string;
  equipment: string;
  pattern: string;
  unilateral: boolean;
  cues: string; // form cues from the library
  notes: string; // notes for this session
  sets: number;
  repMin: number;
  repMax: number;
  targetRir: number;
  restSeconds: number;
  targetWeightKg: number | null;
  supersetGroup: number | null;
  logs: LogRow[];
  last: { weightKg: number; reps: number; setType: string; side: string }[];
  lastDate: string | null;
};

/** Sets from the most recent earlier session that included this exercise. */
export async function lastPerformance(exerciseId: number, beforeSessionId: number) {
  const prev = await db.sessionExercise.findFirst({
    where: { exerciseId, sessionId: { not: beforeSessionId }, session: { finishedAt: { not: null } }, setLogs: { some: {} } },
    orderBy: [{ session: { date: "desc" } }, { sessionId: "desc" }],
    include: { session: { select: { date: true } }, setLogs: { orderBy: [{ setNumber: "asc" }, { id: "asc" }] } },
  });
  return {
    lastDate: prev?.session.date ?? null,
    last: (prev?.setLogs ?? []).filter((s) => s.setType !== "warmup").map((s) => ({ weightKg: s.weightKg, reps: s.reps, setType: s.setType, side: s.side })),
  };
}

export async function loadLoggerExercise(sessionExerciseId: number): Promise<LoggerExercise | null> {
  const se = await db.sessionExercise.findUnique({
    where: { id: sessionExerciseId },
    include: { exercise: true, setLogs: { orderBy: [{ setNumber: "asc" }, { id: "asc" }] } },
  });
  if (!se) return null;
  const { last, lastDate } = await lastPerformance(se.exerciseId, se.sessionId);
  return {
    id: se.id,
    exerciseId: se.exerciseId,
    name: se.exercise.name,
    muscleGroup: se.exercise.muscleGroup,
    equipment: se.exercise.equipment,
    pattern: se.exercise.pattern,
    unilateral: se.exercise.unilateral,
    cues: se.exercise.notes,
    notes: se.notes,
    sets: se.sets,
    repMin: se.repMin,
    repMax: se.repMax,
    targetRir: se.targetRir,
    restSeconds: se.restSeconds,
    targetWeightKg: se.targetWeightKg,
    supersetGroup: se.supersetGroup,
    logs: se.setLogs.map((s) => ({ id: s.id, setNumber: s.setNumber, weightKg: s.weightKg, reps: s.reps, rir: s.rir, setType: s.setType, side: s.side })),
    last,
    lastDate,
  };
}

/** The program day to suggest next: the one after the most recently trained day, wrapping around. */
export async function nextProgramDayId(program: { id: number; days: { id: number }[] }): Promise<number | null> {
  if (program.days.length === 0) return null;
  const last = await db.workoutSession.findFirst({
    where: { programDay: { programId: program.id } },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    select: { programDayId: true },
  });
  const i = program.days.findIndex((d) => d.id === last?.programDayId);
  return program.days[(i + 1) % program.days.length].id;
}
