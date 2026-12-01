// The coach: reads my recent training, nutrition, weight and recovery, then
// proposes a plan for the rest of the week and (sparingly) changes to the program.
// It only ever proposes. Nothing changes until I accept it in the app.
import { z } from "zod";
import { db } from "@/lib/db";
import { addDays, fmtDay, rangeDays } from "@/lib/dates";
import { getDayTotals, getNutritionState } from "@/lib/nutrition-data";
import type { PlanState } from "@/lib/planner-data";
import { trainingWeekdays } from "@/lib/planner";
import { getMorningCheck } from "@/lib/readiness-check";
import { EQUIPMENT, MUSCLES } from "@/lib/seed";
import { getDailyMetrics } from "@/lib/wearables/read";
import { askStructured } from "./client";

export const PATTERN_IDS = ["squat", "hinge", "lunge", "hpush", "vpush", "hpull", "vpull", "quad_iso", "ham_iso", "glute", "calf", "biceps", "triceps", "side_delt", "rear_delt", "chest_iso", "core", "forearms"] as const;

export const ExerciseSpec = z.object({
  name: z.string().describe("Standard exercise name. Reuse a name from the library when the same lift exists there."),
  muscleGroup: z.enum(MUSCLES as [string, ...string[]]),
  equipment: z.enum(EQUIPMENT as [string, ...string[]]),
  pattern: z.enum(PATTERN_IDS),
  isCompound: z.boolean(),
  unilateral: z.boolean(),
});

export const CoachOutput = z.object({
  headline: z.string().describe("One short sentence: the single most useful takeaway right now"),
  summary: z.string().describe("Two or three plain sentences on how the last two weeks went overall"),
  insights: z
    .array(
      z.object({
        area: z.enum(["training", "nutrition", "recovery", "body"]),
        title: z.string().describe("Three to six words"),
        detail: z.string().describe("One or two sentences with the specific numbers behind it"),
      }),
    )
    .describe("At most five, most important first"),
  planReason: z.string().describe("One or two sentences explaining the plan for the rest of this week"),
  plan: z
    .array(
      z.object({
        date: z.string().describe("YYYY-MM-DD, from today to this Sunday inclusive"),
        programDayId: z.number().nullable().describe("The program day this session is based on, or null for an extra session"),
        name: z.string().describe("Session name shown in the planner"),
        note: z.string().describe("Short instruction for the session, or an empty string"),
        exercises: z
          .array(z.object({ programExerciseId: z.number(), sets: z.number() }))
          .describe("Leave empty to run the program day as written. Fill it only for a condensed or merged session, using ids from the program."),
      }),
    )
    .describe("Every training session still to do this week, including ones already planned that should stay. Empty if nothing is left to do."),
  programChanges: z
    .array(
      z.object({
        kind: z.enum(["swap", "adjust", "add", "remove"]),
        programExerciseId: z.number().nullable().describe("Required for swap, adjust and remove"),
        programDayId: z.number().nullable().describe("Required for add"),
        exercise: ExerciseSpec.nullable().describe("The new exercise for swap and add"),
        sets: z.number().nullable(),
        repMin: z.number().nullable(),
        repMax: z.number().nullable(),
        title: z.string().describe("Short label, e.g. 'Swap leg press for hack squat'"),
        reason: z.string().describe("One sentence citing the evidence in my data"),
      }),
    )
    .describe("At most two. Usually none."),
});
export type CoachOutput = z.infer<typeof CoachOutput>;

const SYSTEM = `You are the training and recovery coach inside one person's private fitness app. You read their data and propose a plan. They decide what to accept.

What you receive: a JSON snapshot with their profile and goal, the app's calorie and macro targets, daily nutrition, weight trend, sleep and recovery metrics, their active program (with ids), recent workout sessions, and this week's planner including missed sessions.

Your job:
1. Say honestly and specifically how the last two weeks went. Lead with what matters most.
2. Plan the rest of this week (today to Sunday).
3. Occasionally propose a small change to the program itself.

Planning the rest of the week:
- When sessions were missed, protect progress: every major muscle group should still get trained this week if the remaining days allow. Prefer keeping the heavy compound lifts and trimming accessories over dropping a whole session.
- You may reorder sessions, move them to other days, or build one condensed or merged session from exercises in the program (list its programExerciseId values and sets). Keep any single session to a length that fits their usual sessions.
- At most one session per day. Avoid training the same muscle group hard on consecutive days where the remaining days allow it. Prefer their usual training weekdays, then other days.
- Let recovery steer volume: if sleep, HRV or resting heart rate have clearly been worse than their own recent baseline for several days, reduce sets or leave a rest day rather than cramming. One poor night is not a trend.
- Do not schedule sessions before today, and leave out sessions already marked done or in_progress.
- If the week is on track, return the remaining planned sessions unchanged and say so.

Changing the program (the program should evolve slowly):
- Propose at most two changes, and usually none. A change needs evidence in the data: a lift stalled for three or more sessions despite good effort, a movement they keep skipping or swapping, a muscle group clearly under- or over-served, or a note from them about pain or preference.
- Small, reversible changes only: swap one exercise for a close alternative, adjust sets or the rep range, add or remove one accessory. Never rewrite a whole day.
- Weights are progressed automatically by the app's own rules. Do not propose weight changes.

Nutrition: the app's algorithm sets energy and macro targets from their own data. Comment on adherence, protein and energy where useful, but do not propose new targets.

Energy units: the person reads energy in kilojoules (kJ), like Australian food labels. Energy numbers in the snapshot are in kcal: whenever you mention one, convert it to kJ (multiply by 4.184, round sensibly) and write "kJ". Never write kcal or calories.

Tone and safety:
- Plain, direct, warm. Short sentences. Australian spelling. No hype, no filler, no em dashes.
- Never shame or moralise. A missed day or a high-calorie day is information, not a failure.
- Do not diagnose or give medical advice. If something in the data or their notes suggests injury or illness, say it is worth getting checked and plan conservatively.
- Use only ids that appear in the snapshot. Use the numbers in the data, and do not invent data that is not there. If the data is thin, say what is missing and keep the plan simple.`;

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Everything the coach needs, as compact JSON. */
export async function buildCoachContext(plan: PlanState) {
  const { day, monday, sunday, settings, program, items } = plan;
  const from = addDays(day, -14);
  const [n, totals, metrics, sessions, exercises] = await Promise.all([
    getNutritionState(day),
    getDayTotals(from, day),
    getDailyMetrics(addDays(day, -28), day),
    db.workoutSession.findMany({
      where: { date: { gte: addDays(day, -28) } },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      include: { exercises: { orderBy: { order: "asc" }, include: { exercise: true, setLogs: { orderBy: { setNumber: "asc" } } } } },
    }),
    db.exercise.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
  ]);

  const avg = (key: string, a: string, b: string) => {
    const xs = rangeDays(a, b).map((d) => metrics.get(d)?.[key]).filter((v): v is number => v != null);
    return xs.length ? r1(xs.reduce((s, v) => s + v, 0) / xs.length) : null;
  };

  return {
    today: day,
    weekday: fmtDay(day, { weekday: "long" }),
    week: { monday, sunday },
    profile: {
      sex: settings.sex,
      age: settings.age,
      heightCm: settings.heightCm,
      goal: settings.goal,
      targetRateKgPerWeek: settings.targetRateKg,
      goalWeightKg: settings.goalWeightKg,
      usualTrainingWeekdays: program ? trainingWeekdays(settings.trainingDays, program.daysPerWeek).map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]) : [],
      notesFromMe: settings.coachNotes || null,
    },
    body: {
      trendWeightKg: r1(n.currentWeight),
      trendChangeKgPerWeek: n.rate == null ? null : Math.round(n.rate * 100) / 100,
      weighInsLast14Days: n.weights.filter((w) => w.date >= from).length,
    },
    nutrition: {
      dailyTargets: n.targets,
      estimatedExpenditureKcal: n.tdee,
      expenditureIsFromOwnData: n.estimate.status === "live",
      days: rangeDays(from, addDays(day, -1)).map((d) => {
        const t = totals.get(d);
        return t && t.kcal > 0 ? { date: d, kcal: Math.round(t.kcal), proteinG: Math.round(t.protein) } : { date: d, logged: false };
      }),
    },
    recovery: {
      baseline28Days: { sleepHours: avg("sleepMinutes", addDays(day, -28), day) == null ? null : r1((avg("sleepMinutes", addDays(day, -28), day) as number) / 60), hrvMs: avg("hrv", addDays(day, -28), day), restingHr: avg("restingHr", addDays(day, -28), day), steps: avg("steps", addDays(day, -28), day) },
      days: rangeDays(from, day)
        .map((d) => {
          const m = metrics.get(d);
          if (!m) return null;
          return { date: d, sleepHours: m.sleepMinutes == null ? null : r1(m.sleepMinutes / 60), hrvMs: m.hrv ?? null, restingHr: m.restingHr ?? null, steps: m.steps ?? null };
        })
        .filter(Boolean),
    },
    program: program
      ? {
          name: program.name,
          goal: program.goal,
          daysPerWeek: program.daysPerWeek,
          startedOn: program.startDate,
          days: program.days.map((d) => ({
            programDayId: d.id,
            name: d.name,
            exercises: d.exercises.map((e) => ({
              programExerciseId: e.id,
              name: e.exercise.name,
              muscleGroup: e.exercise.muscleGroup,
              compound: e.exercise.isCompound,
              sets: e.sets,
              reps: `${e.repMin}-${e.repMax}`,
              targetRir: e.targetRir,
              workingWeightKg: e.targetWeightKg,
            })),
          })),
        }
      : null,
    sessionsLast28Days: sessions.map((s) => ({
      date: s.date,
      name: s.name,
      finished: Boolean(s.finishedAt),
      minutes: s.durationMin,
      deload: s.isDeload,
      notes: s.notes || undefined,
      exercises: s.exercises.map((e) => ({
        name: e.exercise.name,
        prescribed: `${e.sets} x ${e.repMin}-${e.repMax}`,
        sets: e.setLogs.filter((l) => l.setType !== "warmup").map((l) => `${l.weightKg}kg x ${l.reps}${l.rir != null ? ` @${l.rir}RIR` : ""}${l.setType !== "normal" ? ` (${l.setType})` : ""}`),
      })),
    })),
    plannerThisWeek: items.map((i) => ({ date: i.date, name: i.name, programDayId: i.programDayId, status: i.status === "planned" && i.sessionId ? "in_progress" : i.status === "planned" && i.date < day ? "missed" : i.status })),
    exerciseLibrary: exercises.map((e) => e.name),
  };
}

export async function runCoach(plan: PlanState): Promise<CoachOutput> {
  const [context, check] = await Promise.all([buildCoachContext(plan), getMorningCheck(plan.day)]);
  const snapshot = { ...context, readinessToday: { level: check.level, score: check.score, notes: check.reasons } };
  return askStructured({
    system: SYSTEM,
    prompt: `Here is my data snapshot.\n\n<snapshot>\n${JSON.stringify(snapshot)}\n</snapshot>\n\nReview how I am going and plan the rest of my week.`,
    schema: CoachOutput,
    mock: "coach",
    effort: "medium",
    maxTokens: 16000,
  });
}
