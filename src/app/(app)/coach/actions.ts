"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AIError, hasAI } from "@/lib/ai/client";
import { runCoach, type CoachOutput } from "@/lib/ai/coach";
import { db } from "@/lib/db";
import { isDay, today } from "@/lib/dates";
import { quickReplan, syncPlan } from "@/lib/planner-data";
import { EQUIPMENT, MUSCLES } from "@/lib/seed";
import { applyPlan, sessionPlan } from "@/lib/training";
import { lastPerformance } from "../workouts/data";

type Result = { ok: true; message?: string } | { ok: false; error: string };
const refresh = () => revalidatePath("/", "layout");
const clamp = (n: unknown, lo: number, hi: number, fallback: number) => (Number.isFinite(Number(n)) ? Math.min(hi, Math.max(lo, Math.round(Number(n)))) : fallback);

// Stored alongside the coach's proposal so the page can show what was taken up.
export type ReportPayload = CoachOutput & { planApplied?: boolean; changesApplied?: number[]; changesSkipped?: number[] };

/** Ask the coach for a fresh review. It saves a proposal; nothing is changed yet. */
export async function runReview(): Promise<Result> {
  try {
    if (!hasAI()) throw new AIError("Claude is not connected yet. Add ANTHROPIC_API_KEY to the Vercel project to turn the coach on.");
    const plan = await syncPlan();
    const out = await runCoach(plan);
    await db.coachReport.create({ data: { kind: "review", headline: out.headline.slice(0, 200), summary: out.summary, payload: out as object, status: "new" } });
    refresh();
    return { ok: true };
  } catch (e) {
    if (e instanceof AIError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "The review did not finish. Please try again." };
  }
}

/** Take up the coach's plan for the rest of the week. */
export async function applyCoachPlan(reportId: number): Promise<Result> {
  const report = await db.coachReport.findUnique({ where: { id: reportId } });
  if (!report) return { ok: false, error: "That review no longer exists." };
  const payload = report.payload as unknown as ReportPayload;
  const state = await syncPlan();
  const dayIds = new Set(state.program?.days.map((d) => d.id) ?? []);
  const exerciseIds = new Set(state.program?.days.flatMap((d) => d.exercises.map((e) => e.id)) ?? []);

  // Only accept what makes sense: dates from today to Sunday, ids from my program, one session a day.
  // A day that already has a workout under way is not replanned.
  const seen = new Set<string>(state.items.filter((i) => i.status === "planned" && i.sessionId).map((i) => i.date));
  const rows = (payload.plan ?? [])
    .filter((p) => isDay(p.date) && p.date >= state.day && p.date <= state.sunday && !seen.has(p.date) && seen.add(p.date))
    .map((p) => ({
      date: p.date,
      programDayId: p.programDayId != null && dayIds.has(p.programDayId) ? p.programDayId : null,
      name: String(p.name || "Workout").slice(0, 80),
      note: String(p.note || "").slice(0, 300),
      exercises: (p.exercises ?? []).filter((e) => exerciseIds.has(e.programExerciseId)).map((e) => ({ programExerciseId: e.programExerciseId, sets: clamp(e.sets, 1, 8, 3) })),
      source: "coach",
    }));

  await db.$transaction([
    // Everything not done yet this week is replaced by the coach's version (missed days included).
    db.plannedWorkout.deleteMany({ where: { date: { gte: state.monday, lte: state.sunday }, status: "planned", sessionId: null } }),
    db.plannedWorkout.createMany({ data: rows }),
    db.coachReport.update({ where: { id: reportId }, data: { payload: { ...payload, planApplied: true } as object, status: "applied" } }),
  ]);
  refresh();
  return { ok: true, message: `Planner updated with ${rows.length} ${rows.length === 1 ? "session" : "sessions"}.` };
}

async function findOrCreateExercise(spec: NonNullable<CoachOutput["programChanges"][number]["exercise"]>) {
  const name = spec.name.trim().slice(0, 80);
  const existing = await db.exercise.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
  if (existing) return existing;
  return db.exercise.create({
    data: {
      name,
      muscleGroup: MUSCLES.includes(spec.muscleGroup) ? spec.muscleGroup : "core",
      equipment: EQUIPMENT.includes(spec.equipment) ? spec.equipment : "other",
      pattern: spec.pattern,
      isCompound: spec.isCompound,
      unilateral: spec.unilateral,
    },
  });
}

/** Apply (or skip) one proposed change to the program. */
export async function decideProgramChange(reportId: number, index: number, accept: boolean): Promise<Result> {
  const report = await db.coachReport.findUnique({ where: { id: reportId } });
  if (!report) return { ok: false, error: "That review no longer exists." };
  const payload = report.payload as unknown as ReportPayload;
  const change = payload.programChanges?.[index];
  if (!change) return { ok: false, error: "That suggestion no longer exists." };
  const mark = async (key: "changesApplied" | "changesSkipped") => {
    await db.coachReport.update({ where: { id: reportId }, data: { payload: { ...payload, [key]: [...new Set([...(payload[key] ?? []), index])] } as object } });
    refresh();
  };
  if (!accept) {
    await mark("changesSkipped");
    return { ok: true };
  }

  try {
    const program = await db.program.findFirst({ where: { isActive: true }, include: { days: { include: { exercises: true } } } });
    if (!program) throw new AIError("There is no active program to change.");
    const all = program.days.flatMap((d) => d.exercises);
    const pe = change.programExerciseId != null ? all.find((e) => e.id === change.programExerciseId) : undefined;
    const numbers = {
      ...(change.sets != null ? { sets: clamp(change.sets, 1, 8, 3) } : {}),
      ...(change.repMin != null ? { repMin: clamp(change.repMin, 1, 30, 8) } : {}),
      ...(change.repMax != null ? { repMax: clamp(change.repMax, 1, 40, 12) } : {}),
    };

    if (change.kind === "adjust") {
      if (!pe) throw new AIError("That exercise is no longer in the program.");
      const next = { repMin: pe.repMin, repMax: pe.repMax, ...numbers };
      if (next.repMax < next.repMin) next.repMax = next.repMin;
      await db.programExercise.update({ where: { id: pe.id }, data: { ...numbers, repMax: next.repMax } });
    } else if (change.kind === "remove") {
      if (!pe) throw new AIError("That exercise is no longer in the program.");
      await db.programExercise.delete({ where: { id: pe.id } });
    } else if (change.kind === "swap") {
      if (!pe || !change.exercise) throw new AIError("That swap can no longer be applied.");
      const ex = await findOrCreateExercise(change.exercise);
      // A different lift starts from its own history, not the old lift's weight.
      await db.programExercise.update({ where: { id: pe.id }, data: { exerciseId: ex.id, targetWeightKg: null, nextNote: "", ...numbers } });
    } else if (change.kind === "add") {
      const day = program.days.find((d) => d.id === change.programDayId);
      if (!day || !change.exercise) throw new AIError("That addition can no longer be applied.");
      const ex = await findOrCreateExercise(change.exercise);
      await db.programExercise.create({
        data: {
          programDayId: day.id,
          order: Math.max(-1, ...day.exercises.map((e) => e.order)) + 1,
          exerciseId: ex.id,
          sets: numbers.sets ?? 3,
          repMin: numbers.repMin ?? (ex.isCompound ? 6 : 10),
          repMax: Math.max(numbers.repMin ?? 0, numbers.repMax ?? (ex.isCompound ? 10 : 15)),
          targetRir: ex.isCompound ? 2 : 1,
          restSeconds: ex.isCompound ? 150 : 90,
        },
      });
    }
    await mark("changesApplied");
    return { ok: true, message: "Program updated." };
  } catch (e) {
    if (e instanceof AIError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Could not apply that change." };
  }
}

export async function dismissReport(id: number) {
  await db.coachReport.update({ where: { id }, data: { status: "dismissed" } });
  refresh();
}

/** Rule-based replan: no Claude needed. */
export async function replanNow(): Promise<Result> {
  const { moved, dropped } = await quickReplan();
  refresh();
  if (!moved && !dropped) return { ok: true, message: "Your week is already in order." };
  return { ok: true, message: `Moved ${moved} ${moved === 1 ? "session" : "sessions"}${dropped ? `, ${dropped} rolled to next week` : ""}.` };
}

export async function movePlanned(id: number, date: string) {
  if (!isDay(date)) return;
  await db.plannedWorkout.update({ where: { id }, data: { date, source: "user" } });
  refresh();
}

export async function skipPlanned(id: number) {
  await db.plannedWorkout.update({ where: { id }, data: { status: "skipped" } });
  refresh();
}

/** "How do you feel today?" from the morning readiness check. null clears it. */
export async function setFeel(level: 1 | 2 | 3 | null) {
  const date = today();
  const where = { provider_date_metric: { provider: "manual", date, metric: "feel" } };
  if (level == null) await db.wearableMetric.deleteMany({ where: { provider: "manual", date, metric: "feel" } });
  else if ([1, 2, 3].includes(level)) await db.wearableMetric.upsert({ where, create: { provider: "manual", date, metric: "feel", value: level, unit: "", source: "manual" }, update: { value: level } });
  refresh();
}

export async function saveCoachPrefs(fd: FormData) {
  const days = fd.getAll("trainingDays").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  await db.userSettings.update({ where: { id: 1 }, data: { trainingDays: days, coachNotes: String(fd.get("coachNotes") ?? "").slice(0, 1000) } });
  // Re-lay the untouched part of this week onto the new days.
  await db.plannedWorkout.deleteMany({ where: { status: "planned", source: "auto", date: { gte: today() } } });
  await quickReplan();
  refresh();
}

/**
 * Start the workout for a planner slot. A plain slot runs the program day as
 * written. A condensed or merged slot (from the coach) uses its own exercise
 * list, still linked to the program so weights keep progressing.
 */
export async function startPlanned(fd: FormData) {
  const plan = await db.plannedWorkout.findUnique({ where: { id: Number(fd.get("planId")) } });
  if (!plan) redirect("/workouts");
  // "Start lighter" from the readiness check: one set fewer per exercise, one more
  // rep in reserve, and the session does not move my working weights either way.
  const lighter = fd.get("lighter") === "1";
  const date = today();
  const custom = (Array.isArray(plan.exercises) ? plan.exercises : []) as { programExerciseId: number; sets: number }[];
  const include = { exercise: true, day: { include: { program: true } } } as const;
  const rows = custom.length
    ? await db.programExercise.findMany({ where: { id: { in: custom.map((c) => c.programExerciseId) } }, include })
    : plan.programDayId
      ? await db.programExercise.findMany({ where: { programDayId: plan.programDayId }, orderBy: { order: "asc" }, include })
      : [];
  const picked = custom.length
    ? custom.flatMap((c) => {
        const pe = rows.find((r) => r.id === c.programExerciseId);
        return pe ? [{ pe, sets: c.sets }] : [];
      })
    : rows.map((pe) => ({ pe, sets: pe.sets }));
  if (picked.length === 0) redirect("/workouts");

  const programRow = picked[0].pe.day.program;
  const programDayId = plan.programDayId ?? picked[0].pe.programDayId;
  let periodisation = { week: 1, isDeload: false, repShift: 0, label: "" };
  {
    const sessionsDone = await db.workoutSession.count({ where: { programDay: { programId: programRow.id } } });
    const program = programRow.startDate ? programRow : await db.program.update({ where: { id: programRow.id }, data: { startDate: date } });
    periodisation = sessionPlan(program, date, sessionsDone);
  }

  const session = await db.workoutSession.create({
    data: {
      date,
      name: plan.name,
      programDayId,
      isDeload: periodisation.isDeload || lighter,
      notes: [plan.note ? `Coach: ${plan.note}` : "", lighter ? "Lighter session after a low readiness check." : ""].filter(Boolean).join(" "),
    },
  });
  for (const [order, { pe, sets }] of picked.entries()) {
    let base = { sets, repMin: pe.repMin, repMax: pe.repMax, targetRir: pe.targetRir, targetWeightKg: pe.targetWeightKg };
    if (base.targetWeightKg == null) {
      const { last } = await lastPerformance(pe.exerciseId, session.id);
      const top = Math.max(0, ...last.filter((s) => s.setType === "normal" || s.setType === "failure").map((s) => s.weightKg));
      base = { ...base, targetWeightKg: top > 0 ? top : null };
    }
    const rx = applyPlan(base, periodisation);
    await db.sessionExercise.create({
      data: {
        sessionId: session.id,
        exerciseId: pe.exerciseId,
        order,
        programExerciseId: pe.id,
        // A condensed session keeps the coach's set count even on a deload week.
        sets: lighter && !periodisation.isDeload ? Math.max(Math.min(2, sets), sets - 1) : custom.length ? sets : rx.sets,
        repMin: rx.repMin,
        repMax: rx.repMax,
        targetRir: rx.targetRir + (lighter && !periodisation.isDeload ? 1 : 0),
        restSeconds: pe.restSeconds,
        targetWeightKg: rx.targetWeightKg,
        supersetGroup: custom.length ? null : pe.supersetGroup,
        notes: pe.notes,
      },
    });
  }
  await db.plannedWorkout.update({ where: { id: plan.id }, data: { sessionId: session.id, date } });
  refresh();
  redirect(`/workouts/${session.id}`);
}
