import { cache } from "react";
import { db } from "@/lib/db";

type Ex = [name: string, muscle: string, equipment: string, pattern: string, compound: boolean, unilateral?: boolean, notes?: string];

// Starter exercise library. Everything here can be edited or deleted in the app.
export const STARTER_EXERCISES: Ex[] = [
  // Legs
  ["Back Squat", "quads", "barbell", "squat", true, false, "Brace, sit between the hips, knees track over toes."],
  ["Front Squat", "quads", "barbell", "squat", true],
  ["Goblet Squat", "quads", "dumbbell", "squat", true],
  ["Leg Press", "quads", "machine", "squat", true],
  ["Hack Squat", "quads", "machine", "squat", true],
  ["Bodyweight Squat", "quads", "bodyweight", "squat", true],
  ["Bulgarian Split Squat", "quads", "dumbbell", "lunge", true, true],
  ["Walking Lunge", "quads", "dumbbell", "lunge", true, true],
  ["Reverse Lunge", "quads", "bodyweight", "lunge", true, true],
  ["Leg Extension", "quads", "machine", "quad_iso", false],
  ["Deadlift", "hamstrings", "barbell", "hinge", true, false, "Bar over mid-foot, lats tight, push the floor away."],
  ["Romanian Deadlift", "hamstrings", "barbell", "hinge", true],
  ["Dumbbell Romanian Deadlift", "hamstrings", "dumbbell", "hinge", true],
  ["Kettlebell Swing", "hamstrings", "kettlebell", "hinge", true],
  ["Back Extension", "hamstrings", "bodyweight", "hinge", false],
  ["Lying Leg Curl", "hamstrings", "machine", "ham_iso", false],
  ["Seated Leg Curl", "hamstrings", "machine", "ham_iso", false],
  ["Nordic Curl", "hamstrings", "bodyweight", "ham_iso", false],
  ["Hip Thrust", "glutes", "barbell", "glute", true],
  ["Glute Bridge", "glutes", "bodyweight", "glute", false],
  ["Cable Pull-Through", "glutes", "cable", "glute", false],
  ["Standing Calf Raise", "calves", "machine", "calf", false],
  ["Seated Calf Raise", "calves", "machine", "calf", false],
  ["Single-Leg Calf Raise", "calves", "bodyweight", "calf", false, true],
  // Push
  ["Bench Press", "chest", "barbell", "hpush", true, false, "Shoulder blades back and down, feet planted."],
  ["Incline Bench Press", "chest", "barbell", "hpush", true],
  ["Dumbbell Bench Press", "chest", "dumbbell", "hpush", true],
  ["Incline Dumbbell Press", "chest", "dumbbell", "hpush", true],
  ["Machine Chest Press", "chest", "machine", "hpush", true],
  ["Push-Up", "chest", "bodyweight", "hpush", true],
  ["Dip", "chest", "bodyweight", "hpush", true],
  ["Cable Fly", "chest", "cable", "chest_iso", false],
  ["Pec Deck", "chest", "machine", "chest_iso", false],
  ["Dumbbell Fly", "chest", "dumbbell", "chest_iso", false],
  ["Overhead Press", "shoulders", "barbell", "vpush", true, false, "Squeeze glutes, press in a straight line, head through."],
  ["Dumbbell Shoulder Press", "shoulders", "dumbbell", "vpush", true],
  ["Machine Shoulder Press", "shoulders", "machine", "vpush", true],
  ["Pike Push-Up", "shoulders", "bodyweight", "vpush", true],
  ["Dumbbell Lateral Raise", "shoulders", "dumbbell", "side_delt", false],
  ["Cable Lateral Raise", "shoulders", "cable", "side_delt", false, true],
  ["Machine Lateral Raise", "shoulders", "machine", "side_delt", false],
  ["Reverse Pec Deck", "shoulders", "machine", "rear_delt", false],
  ["Face Pull", "shoulders", "cable", "rear_delt", false],
  ["Dumbbell Reverse Fly", "shoulders", "dumbbell", "rear_delt", false],
  ["Triceps Pushdown", "triceps", "cable", "triceps", false],
  ["Overhead Cable Triceps Extension", "triceps", "cable", "triceps", false],
  ["Skull Crusher", "triceps", "barbell", "triceps", false],
  ["Dumbbell Overhead Triceps Extension", "triceps", "dumbbell", "triceps", false],
  ["Close-Grip Push-Up", "triceps", "bodyweight", "triceps", false],
  // Pull
  ["Pull-Up", "back", "bodyweight", "vpull", true, false, "Start from a dead hang, drive elbows to hips."],
  ["Chin-Up", "back", "bodyweight", "vpull", true],
  ["Lat Pulldown", "back", "cable", "vpull", true],
  ["Machine Pulldown", "back", "machine", "vpull", true],
  ["Barbell Row", "back", "barbell", "hpull", true],
  ["Dumbbell Row", "back", "dumbbell", "hpull", true, true],
  ["Seated Cable Row", "back", "cable", "hpull", true],
  ["Chest-Supported Row", "back", "machine", "hpull", true],
  ["T-Bar Row", "back", "barbell", "hpull", true],
  ["Inverted Row", "back", "bodyweight", "hpull", true],
  ["Barbell Curl", "biceps", "barbell", "biceps", false],
  ["Dumbbell Curl", "biceps", "dumbbell", "biceps", false],
  ["Hammer Curl", "biceps", "dumbbell", "biceps", false],
  ["Incline Dumbbell Curl", "biceps", "dumbbell", "biceps", false],
  ["Cable Curl", "biceps", "cable", "biceps", false],
  ["Preacher Curl", "biceps", "machine", "biceps", false],
  ["Wrist Curl", "forearms", "dumbbell", "forearms", false],
  ["Farmer's Carry", "forearms", "dumbbell", "forearms", false],
  // Core
  ["Plank", "core", "bodyweight", "core", false],
  ["Hanging Leg Raise", "core", "bodyweight", "core", false],
  ["Cable Crunch", "core", "cable", "core", false],
  ["Ab Wheel Rollout", "core", "other", "core", false],
  ["Pallof Press", "core", "cable", "core", false, true],
];

export const EQUIPMENT = ["barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "band", "other"];
export const MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quads", "hamstrings", "glutes", "calves", "core"];
export const LOWER_BODY = new Set(["quads", "hamstrings", "glutes", "calves"]);

export const PROVIDERS = [
  { id: "apple_health", name: "Apple Health export", status: "disconnected" },
  { id: "hume", name: "Hume Band", status: "disconnected" },
  { id: "luna", name: "Luna Ring", status: "waiting" },
  { id: "spike", name: "Spike API", status: "disconnected" },
  { id: "manual", name: "Manual entry", status: "connected" },
];

const starterExercises = () =>
  STARTER_EXERCISES.map(([name, muscleGroup, equipment, pattern, isCompound, unilateral, notes]) => ({
    name,
    muscleGroup,
    equipment,
    pattern,
    isCompound,
    unilateral: unilateral ?? false,
    notes: notes ?? "",
  }));

async function seed() {
  // Every step is safe to repeat and safe to run from two requests at once.
  const settings = await db.userSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  if (!settings.onboarded) {
    // Fresh install (or a first run that was interrupted): fill in the starters.
    if ((await db.exercise.count()) === 0) {
      await db.exercise.createMany({ data: starterExercises(), skipDuplicates: true });
    }
    if ((await db.gymProfile.count()) === 0) {
      await db.gymProfile.create({ data: { name: "Full gym", equipment: EQUIPMENT, isDefault: true } });
    }
  }
  await db.wearableProvider.createMany({ data: PROVIDERS, skipDuplicates: true });
}

let seeding: Promise<void> | null = null;

/** Idempotent first-run setup: settings row, starter exercises, provider rows, a default gym. */
export function ensureSeed(): Promise<void> {
  // One shared promise per server instance, so the layout and the page never race.
  seeding ??= seed().catch((e) => {
    seeding = null;
    throw e;
  });
  return seeding;
}

// Wrapped in cache() so a page that needs settings in several places reads them once.
export const getSettings = cache(async () => {
  await ensureSeed();
  return db.userSettings.findUniqueOrThrow({ where: { id: 1 } });
});
