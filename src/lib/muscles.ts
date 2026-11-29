// Pure muscle maths for the body map: which muscles an exercise works and how
// "trained" each one is. No database access here.

export const MUSCLE_KEYS = ["chest", "shoulders", "biceps", "triceps", "forearms", "core", "back", "quads", "hamstrings", "glutes", "calves"] as const;
export type MuscleKey = (typeof MUSCLE_KEYS)[number];

export const MUSCLE_LABEL: Record<MuscleKey, string> = {
  chest: "Chest",
  shoulders: "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  core: "Core",
  back: "Back",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
};

const isMuscle = (m: string): m is MuscleKey => (MUSCLE_KEYS as readonly string[]).includes(m);

// Helpers a movement pattern recruits besides its prime mover.
const SECONDARY: Record<string, MuscleKey[]> = {
  squat: ["glutes", "hamstrings", "core"],
  lunge: ["glutes", "hamstrings"],
  hinge: ["glutes", "back", "forearms"],
  hpush: ["triceps", "shoulders"],
  vpush: ["triceps"],
  hpull: ["biceps", "forearms"],
  vpull: ["biceps", "forearms"],
  quad_iso: [],
  ham_iso: [],
  glute: ["hamstrings"],
  calf: [],
  biceps: ["forearms"],
  triceps: [],
  side_delt: [],
  rear_delt: ["back"],
  chest_iso: ["shoulders"],
  core: [],
  forearms: [],
};

/** Secondary muscles for an exercise, never repeating its primary muscle. */
export function secondaryMuscles(pattern: string, primary: string): MuscleKey[] {
  return (SECONDARY[pattern] ?? []).filter((m) => m !== primary);
}

export type MuscleLoad = Record<MuscleKey, number>;

const emptyLoad = (): MuscleLoad => Object.fromEntries(MUSCLE_KEYS.map((k) => [k, 0])) as MuscleLoad;

/** Sets per muscle: the primary muscle gets the full set count, each secondary gets half. */
export function muscleLoad(rows: { muscleGroup: string; pattern: string; sets: number }[]): MuscleLoad {
  const load = emptyLoad();
  for (const r of rows) {
    if (r.sets <= 0) continue;
    if (isMuscle(r.muscleGroup)) load[r.muscleGroup] += r.sets;
    for (const m of secondaryMuscles(r.pattern, r.muscleGroup)) load[m] += r.sets * 0.5;
  }
  return load;
}

/** Map sets to a 0..1 level. `fullAt` sets in the window counts as fully trained. */
export function toLevels(load: MuscleLoad, fullAt = 12): MuscleLoad {
  const levels = emptyLoad();
  for (const k of MUSCLE_KEYS) levels[k] = Math.max(0, Math.min(1, load[k] / fullAt));
  return levels;
}

/** On the fading map a muscle's colour halves every this many days without training it. */
export const FADE_HALF_LIFE_DAYS = 3;

/** How much of a set is still "on the map" this many days after it was done (1 on the day, halving every half-life). */
export function fadeFactor(daysAgo: number, halfLife = FADE_HALF_LIFE_DAYS): number {
  return 0.5 ** (Math.max(0, daysAgo) / halfLife);
}
