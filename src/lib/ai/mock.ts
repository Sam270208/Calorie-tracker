// Canned answers for local development (AI_MOCK=1). Never used in production.
import { db } from "@/lib/db";
import { addDays, rangeDays, today, weekStart } from "@/lib/dates";

export async function mockAnswer(kind: "meal" | "coach" | "program"): Promise<unknown> {
  if (kind === "meal") {
    return {
      isFood: true,
      title: "Chicken burrito bowl",
      items: [
        { name: "Grilled chicken thigh", grams: 150, energyPer100g: 180, energyUnit: "kcal", proteinPer100g: 25, carbsPer100g: 0, fatPer100g: 8.7, alcoholPer100g: 0, confidence: "high" },
        { name: "White rice, cooked", grams: 180, energyPer100g: 545, energyUnit: "kJ", proteinPer100g: 2.7, carbsPer100g: 28, fatPer100g: 0.3, alcoholPer100g: 0, confidence: "medium" },
        { name: "Black beans", grams: 80, energyPer100g: 130, energyUnit: "kcal", proteinPer100g: 8.6, carbsPer100g: 23.3, fatPer100g: 0.5, alcoholPer100g: 0, confidence: "medium" },
        { name: "Guacamole", grams: 40, energyPer100g: 160, energyUnit: "kcal", proteinPer100g: 2, carbsPer100g: 8.5, fatPer100g: 14.7, alcoholPer100g: 0, confidence: "low" },
      ],
      assumptions: "Portions judged against a standard 27 cm bowl. Assumed the chicken was cooked with about a teaspoon of oil.",
    };
  }
  if (kind === "program") {
    const ex = (name: string, muscleGroup: string, equipment: string, pattern: string, isCompound: boolean) => ({ name, muscleGroup, equipment, pattern, isCompound, unilateral: false });
    const row = (exercise: ReturnType<typeof ex>, sets: number, repMin: number, repMax: number, weightKg: number | null = null) => ({ exercise, sets, repMin, repMax, targetRir: exercise.isCompound ? 2 : 1, restSeconds: exercise.isCompound ? 150 : 90, weightKg, notes: "" });
    return {
      found: true,
      name: "My current plan",
      goal: "hypertrophy",
      days: [
        { name: "Push", exercises: [row(ex("Bench Press", "chest", "barbell", "hpush", true), 4, 6, 8, 80), row(ex("Dumbbell Shoulder Press", "shoulders", "dumbbell", "vpush", true), 3, 8, 10, 24), row(ex("Cable Fly", "chest", "cable", "chest_iso", false), 3, 12, 15), row(ex("Triceps Pushdown", "triceps", "cable", "triceps", false), 3, 10, 12)] },
        { name: "Pull", exercises: [row(ex("Pull-Up", "back", "bodyweight", "vpull", true), 4, 6, 10), row(ex("Seated Cable Row", "back", "cable", "hpull", true), 3, 8, 12, 60), row(ex("Face Pull", "shoulders", "cable", "rear_delt", false), 3, 12, 15), row(ex("Incline Dumbbell Curl", "biceps", "dumbbell", "biceps", false), 3, 10, 12, 12)] },
        { name: "Legs", exercises: [row(ex("Back Squat", "quads", "barbell", "squat", true), 4, 5, 8, 100), row(ex("Romanian Deadlift", "hamstrings", "barbell", "hinge", true), 3, 8, 10, 90), row(ex("Leg Extension", "quads", "machine", "quad_iso", false), 3, 12, 15), row(ex("Standing Calf Raise", "calves", "machine", "calf", false), 4, 10, 15)] },
      ],
      notes: "Rest times were not shown, so standard values were used.",
    };
  }
  // coach
  const day = today();
  const sunday = addDays(weekStart(day), 6);
  const program = await db.program.findFirst({ where: { isActive: true }, include: { days: { orderBy: { dayIndex: "asc" }, include: { exercises: { orderBy: { order: "asc" } } } } } });
  const pending = await db.plannedWorkout.findMany({ where: { date: { gte: weekStart(day), lte: sunday }, status: "planned" }, orderBy: { date: "asc" } });
  const days = rangeDays(day, sunday);
  const first = program?.days[0];
  return {
    headline: "Solid fortnight. One missed session to fold back in.",
    summary: "Weight is trending down at about 0.3 kg a week, a little slower than the 0.5 kg plan. Training has been consistent apart from one missed day. Sleep has averaged just over 7 hours.",
    insights: [
      { area: "training", title: "Bench press is moving", detail: "Top set went from 60 kg to 61.5 kg for 10 reps across your last two upper sessions." },
      { area: "nutrition", title: "Protein slightly under", detail: "You averaged about 118 g against a 131 g target on logged days." },
      { area: "recovery", title: "Sleep is steady", detail: "7 h 16 m last night against a 28-day average of 7 h 12 m. HRV is in its normal range." },
    ],
    planReason: "Keeps every muscle group trained this week by moving the missed session to the next free day and trimming accessories from the last one.",
    plan: pending.slice(0, days.length).map((p, i) => ({
      date: days[Math.min(i, days.length - 1)],
      programDayId: p.programDayId,
      name: i === pending.length - 1 && first ? `${p.name} (condensed)` : p.name,
      note: i === pending.length - 1 ? "Main lifts only, 2 sets each." : "",
      exercises: i === pending.length - 1 && p.programDayId ? (program?.days.find((d) => d.id === p.programDayId)?.exercises.slice(0, 3).map((e) => ({ programExerciseId: e.id, sets: 2 })) ?? []) : [],
    })),
    programChanges: first?.exercises[first.exercises.length - 1]
      ? [
          {
            kind: "adjust",
            programExerciseId: first.exercises[first.exercises.length - 1].id,
            programDayId: null,
            exercise: null,
            sets: 4,
            repMin: null,
            repMax: null,
            title: "Add a set to your last accessory",
            reason: "You hit the top of the rep range on every set two sessions running.",
          },
        ]
      : [],
  };
}
