// Pure training logic: program generation, periodisation, deloads,
// rule-based auto-progression, PRs, warm-ups and the plate calculator.
// Nothing in here touches the database, so it is easy to reason about and test.

import { diffDays } from "@/lib/dates";

// ───────────── Shared vocab ─────────────

export const LOWER_MUSCLES = new Set(["quads", "hamstrings", "glutes", "calves"]);

/** Movement slots the generator fills. Exercises carry one of these in `pattern`. */
export const PATTERNS: { id: string; label: string }[] = [
  { id: "squat", label: "Squat" },
  { id: "hinge", label: "Hinge" },
  { id: "lunge", label: "Lunge / single leg" },
  { id: "hpush", label: "Horizontal push" },
  { id: "vpush", label: "Vertical push" },
  { id: "hpull", label: "Horizontal pull" },
  { id: "vpull", label: "Vertical pull" },
  { id: "quad_iso", label: "Quad isolation" },
  { id: "ham_iso", label: "Hamstring isolation" },
  { id: "glute", label: "Glutes" },
  { id: "calf", label: "Calves" },
  { id: "chest_iso", label: "Chest isolation" },
  { id: "side_delt", label: "Side delts" },
  { id: "rear_delt", label: "Rear delts" },
  { id: "biceps", label: "Biceps" },
  { id: "triceps", label: "Triceps" },
  { id: "forearms", label: "Forearms / grip" },
  { id: "core", label: "Core" },
];

export const SET_TYPES = ["normal", "warmup", "drop", "partial", "myo", "failure"] as const;
export type SetType = (typeof SET_TYPES)[number];
export const SET_TYPE_LABEL: Record<string, string> = {
  normal: "Normal",
  warmup: "Warm-up",
  drop: "Drop set",
  partial: "Partials",
  myo: "Myo-reps",
  failure: "To failure",
};

export const PERIODISATIONS = [
  { id: "static", label: "Static", hint: "Same rep range every week." },
  { id: "linear", label: "Linear", hint: "Reps drop and weight climbs each week of a block." },
  { id: "reverse_linear", label: "Reverse linear", hint: "Reps climb and weight eases each week of a block." },
  { id: "undulating", label: "Undulating", hint: "Rotates moderate, heavy and light sessions." },
] as const;

export const SPLITS: Record<string, { label: string; days: number[] }> = {
  full_body: { label: "Full Body", days: [2, 3, 4, 5] },
  upper_lower: { label: "Upper / Lower", days: [2, 4] },
  ppl: { label: "Push / Pull / Legs", days: [3, 5, 6] },
  pphs: { label: "Push / Pull / Hinge / Squat", days: [4] },
  ppla: { label: "Push / Pull / Legs / Accessories", days: [4] },
};

export const splitsForDays = (days: number) => Object.entries(SPLITS).filter(([, s]) => s.days.includes(days)).map(([id]) => id);

const round = (n: number, step: number) => Math.round(n / step) * step;
const tidy = (n: number) => Math.round(n * 100) / 100;

// ───────────── Program generator ─────────────

export type ExerciseLite = {
  id: number;
  name: string;
  muscleGroup: string;
  equipment: string;
  pattern: string;
  isCompound: boolean;
};

export type GenInput = {
  goal: "strength" | "hypertrophy";
  experience: "beginner" | "intermediate" | "advanced";
  daysPerWeek: number;
  split: string;
  sessionMinutes: number;
  equipment: string[]; // equipment types available at the chosen gym
  emphasise: string[]; // muscle groups to give extra work
  avoid: string[]; // muscle groups to leave out
};

export type GenExercise = { exerciseId: number; sets: number; repMin: number; repMax: number; targetRir: number; restSeconds: number };
export type GenDay = { name: string; exercises: GenExercise[] };

// Day templates: ordered slots, most important first (later ones are trimmed for short sessions).
const T: Record<string, string[]> = {
  fullA: ["squat", "hpush", "hpull", "ham_iso", "vpush", "biceps", "core", "calf"],
  fullB: ["hinge", "vpush", "vpull", "lunge", "chest_iso", "side_delt", "triceps", "core"],
  fullC: ["squat", "hpush", "vpull", "glute", "hpull", "triceps", "biceps", "calf"],
  upperA: ["hpush", "hpull", "vpush", "vpull", "side_delt", "triceps", "biceps", "rear_delt"],
  upperB: ["vpush", "vpull", "hpush", "hpull", "chest_iso", "biceps", "triceps", "rear_delt"],
  lowerA: ["squat", "hinge", "lunge", "ham_iso", "calf", "core", "quad_iso", "glute"],
  lowerB: ["hinge", "squat", "quad_iso", "glute", "calf", "core", "ham_iso", "lunge"],
  push: ["hpush", "vpush", "hpush", "side_delt", "triceps", "chest_iso", "triceps", "side_delt"],
  pull: ["vpull", "hpull", "vpull", "rear_delt", "biceps", "hpull", "biceps", "forearms"],
  legs: ["squat", "hinge", "lunge", "quad_iso", "ham_iso", "calf", "core", "glute"],
  hinge: ["hinge", "glute", "ham_iso", "hinge", "calf", "core", "forearms", "glute"],
  squat: ["squat", "lunge", "quad_iso", "squat", "calf", "core", "glute", "quad_iso"],
  accessories: ["side_delt", "biceps", "triceps", "rear_delt", "calf", "core", "chest_iso", "forearms"],
};

function dayPlan(split: string, days: number): [name: string, template: string][] {
  switch (split) {
    case "upper_lower":
      return days === 2
        ? [["Upper", "upperA"], ["Lower", "lowerA"]]
        : [["Upper A", "upperA"], ["Lower A", "lowerA"], ["Upper B", "upperB"], ["Lower B", "lowerB"]];
    case "ppl":
      if (days === 6) return [["Push A", "push"], ["Pull A", "pull"], ["Legs A", "legs"], ["Push B", "push"], ["Pull B", "pull"], ["Legs B", "legs"]];
      if (days === 5) return [["Push", "push"], ["Pull", "pull"], ["Legs", "legs"], ["Upper", "upperB"], ["Lower", "lowerB"]];
      return [["Push", "push"], ["Pull", "pull"], ["Legs", "legs"]];
    case "pphs":
      return [["Push", "push"], ["Pull", "pull"], ["Hinge", "hinge"], ["Squat", "squat"]];
    case "ppla":
      return [["Push", "push"], ["Pull", "pull"], ["Legs", "legs"], ["Accessories", "accessories"]];
    default: {
      const cycle: [string, string][] = [["Full Body A", "fullA"], ["Full Body B", "fullB"], ["Full Body C", "fullC"]];
      return Array.from({ length: days }, (_, i) => {
        const [name, t] = cycle[i % 3];
        return [i >= 3 ? `${name} (2)` : name, t] as [string, string];
      });
    }
  }
}

const EQUIP_ORDER = ["barbell", "dumbbell", "machine", "cable", "kettlebell", "bodyweight", "band", "other"];

/**
 * Build a program from the answers to the Smart Generation questions.
 * Deterministic: same answers and library give the same program.
 */
export function generateProgram(input: GenInput, library: ExerciseLite[]): { name: string; days: GenDay[] } {
  const equipment = new Set(input.equipment);
  const usable = library.filter((e) => equipment.has(e.equipment) && !input.avoid.includes(e.muscleGroup) && e.pattern);
  const rank = (e: ExerciseLite) => {
    const i = EQUIP_ORDER.indexOf(e.equipment);
    // Strength work leans on free weights; muscle growth is happy with anything stable.
    return (i === -1 ? 99 : i) + (input.goal === "hypertrophy" && !e.isCompound && e.equipment === "barbell" ? 3 : 0);
  };
  const bySlot = new Map<string, ExerciseLite[]>();
  for (const e of usable) {
    if (!bySlot.has(e.pattern)) bySlot.set(e.pattern, []);
    bySlot.get(e.pattern)!.push(e);
  }
  for (const list of bySlot.values()) list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));

  const maxExercises = input.sessionMinutes <= 30 ? 4 : input.sessionMinutes <= 45 ? 5 : input.sessionMinutes <= 60 ? 6 : input.sessionMinutes <= 75 ? 7 : 8;
  const compoundSets = input.experience === "advanced" ? 4 : 3;
  const accessorySets = input.experience === "beginner" ? 2 : 3;
  const usedInProgram = new Map<number, number>(); // exerciseId → times used, to spread variety

  const days = dayPlan(input.split, input.daysPerWeek).map(([name, template]) => {
    const usedToday = new Set<number>();
    const exercises: GenExercise[] = [];
    // Slots for emphasised muscles jump the queue so they survive trimming.
    const slots = [...T[template]].sort((a, b) => {
      const em = (s: string) => ((bySlot.get(s) ?? []).some((e) => input.emphasise.includes(e.muscleGroup)) ? 0 : 1);
      return em(a) - em(b);
    });
    // Keep the original template order for the final workout.
    const order = new Map<string, number>();
    T[template].forEach((s, i) => !order.has(s) && order.set(s, i));
    const picked: { slot: string; ex: ExerciseLite }[] = [];
    for (const slot of slots) {
      if (picked.length >= maxExercises) break;
      const candidates = (bySlot.get(slot) ?? []).filter((e) => !usedToday.has(e.id));
      if (candidates.length === 0) continue;
      const ex = [...candidates].sort((a, b) => (usedInProgram.get(a.id) ?? 0) - (usedInProgram.get(b.id) ?? 0))[0];
      usedToday.add(ex.id);
      usedInProgram.set(ex.id, (usedInProgram.get(ex.id) ?? 0) + 1);
      picked.push({ slot, ex });
    }
    picked.sort((a, b) => Number(b.ex.isCompound) - Number(a.ex.isCompound) || (order.get(a.slot) ?? 0) - (order.get(b.slot) ?? 0));
    for (const { ex } of picked) {
      const bonus = input.emphasise.includes(ex.muscleGroup) ? 1 : 0;
      if (input.goal === "strength") {
        exercises.push(
          ex.isCompound
            ? { exerciseId: ex.id, sets: compoundSets + bonus, repMin: 3, repMax: 6, targetRir: 2, restSeconds: 180 }
            : { exerciseId: ex.id, sets: accessorySets + bonus, repMin: 8, repMax: 12, targetRir: 2, restSeconds: 90 },
        );
      } else {
        exercises.push(
          ex.isCompound
            ? { exerciseId: ex.id, sets: compoundSets + bonus, repMin: 6, repMax: 10, targetRir: 2, restSeconds: 150 }
            : { exerciseId: ex.id, sets: accessorySets + bonus, repMin: 10, repMax: 15, targetRir: 1, restSeconds: 75 },
        );
      }
    }
    return { name, exercises };
  });

  const goalLabel = input.goal === "strength" ? "Strength" : "Muscle";
  return { name: `${SPLITS[input.split]?.label ?? "Custom"} · ${goalLabel} · ${input.daysPerWeek} days`, days };
}

// ───────────── Periodisation + deload ─────────────

export type SessionPlan = {
  week: number; // 1-based week of the program
  isDeload: boolean;
  repShift: number; // added to both ends of the rep range for this session
  label: string;
};

const WEIGHT_PER_REP = 0.025; // roughly 2.5% load per rep of range shift

/**
 * What today's session should look like for a program.
 * `sessionsDone` = how many sessions of this program were logged before, used by undulating.
 */
export function sessionPlan(
  program: { periodisation: string; deloadEveryWeeks: number; startDate: string | null },
  date: string,
  sessionsDone: number,
): SessionPlan {
  const week = program.startDate ? Math.max(0, Math.floor(diffDays(program.startDate, date) / 7)) + 1 : 1;
  const block = program.deloadEveryWeeks > 0 ? program.deloadEveryWeeks : 4;
  const isDeload = program.deloadEveryWeeks > 0 && week % program.deloadEveryWeeks === 0;
  const weekInBlock = (week - 1) % block; // 0-based
  let repShift = 0;
  let label = `Week ${week}`;
  if (isDeload) {
    label += " · Deload";
  } else if (program.periodisation === "linear") {
    repShift = -Math.min(weekInBlock, 3);
    label += repShift ? ` · heavier (${repShift} reps)` : "";
  } else if (program.periodisation === "reverse_linear") {
    repShift = Math.min(weekInBlock, 3);
    label += repShift ? ` · lighter (+${repShift} reps)` : "";
  } else if (program.periodisation === "undulating") {
    repShift = [0, -2, 2][sessionsDone % 3];
    label += ` · ${["moderate", "heavy", "light"][sessionsDone % 3]} day`;
  }
  return { week, isDeload, repShift, label };
}

export type Prescription = { sets: number; repMin: number; repMax: number; targetRir: number; targetWeightKg: number | null };

/** Turn the program's base prescription into today's, applying periodisation or the deload. */
export function applyPlan(base: Prescription, plan: SessionPlan): Prescription {
  if (plan.isDeload) {
    return {
      ...base,
      sets: Math.max(1, Math.ceil(base.sets * 0.6)),
      targetRir: base.targetRir + 2,
      targetWeightKg: base.targetWeightKg == null ? null : round(base.targetWeightKg * 0.9, 0.5),
    };
  }
  const shift = Math.max(plan.repShift, 1 - base.repMin); // never below 1 rep
  return {
    ...base,
    repMin: base.repMin + shift,
    repMax: base.repMax + shift,
    targetWeightKg: base.targetWeightKg == null ? null : round(base.targetWeightKg * (1 - WEIGHT_PER_REP * shift), 0.5),
  };
}

/** Convert a weight used on a shifted (periodised) day back to the program's base rep range. */
export function toBaseWeight(sessionWeight: number, repShift: number): number {
  return round(sessionWeight / (1 - WEIGHT_PER_REP * repShift), 0.5);
}

// ───────────── Auto-progression (rule based) ─────────────

export type LoggedSet = { setNumber: number; weightKg: number; reps: number; rir: number | null; setType: string; side: string };

export type ProgressionSettings = { incUpperKg: number; incLowerKg: number; incPercent: number };

export type ProgressionResult = {
  action: "increase" | "decrease" | "hold" | "none";
  nextWeightKg: number | null;
  note: string;
};

/** The step used for both increases and decreases: the smaller of the fixed kg jump and the % jump. */
export function increment(weightKg: number, muscleGroup: string, s: ProgressionSettings): number {
  const fixed = LOWER_MUSCLES.has(muscleGroup) ? s.incLowerKg : s.incUpperKg;
  const pct = (weightKg * s.incPercent) / 100;
  return Math.max(0.5, round(Math.min(fixed, pct), 0.5));
}

/**
 * Decide next session's weight from what was logged.
 * - every working set reached the top of the rep range at (or easier than) the target RIR → add weight
 * - any working set fell short of the bottom of the range → take weight off
 * - otherwise keep the weight and chase reps
 * Warm-ups, drop sets, partials and myo-reps are ignored: only normal and failure sets count.
 */
export function progress(
  sets: LoggedSet[],
  rx: { sets: number; repMin: number; repMax: number; targetRir: number },
  muscleGroup: string,
  settings: ProgressionSettings,
): ProgressionResult {
  const working = sets.filter((s) => s.setType === "normal" || s.setType === "failure");
  if (working.length === 0) return { action: "none", nextWeightKg: null, note: "" };
  const weight = Math.max(...working.map((s) => s.weightKg));
  const atWeight = working.filter((s) => s.weightKg === weight);
  const setsDone = new Set(atWeight.map((s) => s.setNumber)).size;
  if (weight <= 0) {
    const best = Math.max(...working.map((s) => s.reps));
    return { action: "hold", nextWeightKg: 0, note: best >= rx.repMax ? "Top of the range at bodyweight. Add load when you're ready." : "Aim for more reps next time." };
  }
  const step = increment(weight, muscleGroup, settings);
  const rirOk = (s: LoggedSet) => (s.setType === "failure" ? rx.targetRir <= 0 : s.rir == null || s.rir >= rx.targetRir);
  if (working.some((s) => s.reps < rx.repMin)) {
    const next = Math.max(0, tidy(weight - step));
    return { action: "decrease", nextWeightKg: next, note: `Below ${rx.repMin} reps on a set, so ${next} kg next time (-${step} kg).` };
  }
  if (setsDone >= rx.sets && atWeight.every((s) => s.reps >= rx.repMax && rirOk(s))) {
    const next = tidy(weight + step);
    return { action: "increase", nextWeightKg: next, note: `Hit ${rx.repMax} reps on every set, so ${next} kg next time (+${step} kg).` };
  }
  return { action: "hold", nextWeightKg: weight, note: `Stay at ${weight} kg and aim for more reps.` };
}

// ───────────── e1RM + PRs ─────────────

/** Epley estimated one-rep max. */
export const e1rm = (weightKg: number, reps: number) => (reps <= 0 ? 0 : reps === 1 ? weightKg : weightKg * (1 + reps / 30));

export type SetRec = { exerciseId: number; weightKg: number; reps: number };
export type PR = { exerciseId: number; kind: "weight" | "reps" | "e1rm"; label: string };

/**
 * Compare a session's sets against everything logged before it.
 * An exercise with no history gets no PR badges (a first session is a baseline, not a record).
 */
export function findPRs(history: SetRec[], session: SetRec[]): PR[] {
  const out: PR[] = [];
  const ids = new Set(session.map((s) => s.exerciseId));
  for (const id of ids) {
    const past = history.filter((s) => s.exerciseId === id && s.reps > 0);
    const now = session.filter((s) => s.exerciseId === id && s.reps > 0);
    if (past.length === 0 || now.length === 0) continue;
    const maxW = Math.max(...past.map((s) => s.weightKg));
    const topNow = Math.max(...now.map((s) => s.weightKg));
    if (topNow > maxW) out.push({ exerciseId: id, kind: "weight", label: `Heaviest weight: ${topNow} kg` });
    let bestReps: { w: number; r: number } | null = null;
    for (const s of now) {
      const prior = past.filter((p) => p.weightKg === s.weightKg);
      if (prior.length && s.reps > Math.max(...prior.map((p) => p.reps)) && (!bestReps || s.weightKg > bestReps.w)) {
        bestReps = { w: s.weightKg, r: Math.max(s.reps, ...now.filter((n) => n.weightKg === s.weightKg).map((n) => n.reps)) };
      }
    }
    if (bestReps) out.push({ exerciseId: id, kind: "reps", label: `Most reps at ${bestReps.w} kg: ${bestReps.r}` });
    const pastE = Math.max(...past.map((s) => e1rm(s.weightKg, s.reps)));
    const nowE = Math.max(...now.map((s) => e1rm(s.weightKg, s.reps)));
    if (nowE > pastE + 0.05 && nowE > 0) out.push({ exerciseId: id, kind: "e1rm", label: `Best estimated 1RM: ${nowE.toFixed(1)} kg` });
  }
  return out;
}

// ───────────── Warm-up + plates ─────────────

/** Ramp-up sets for a working weight on a loaded bar. */
export function warmupSets(workingKg: number, barKg: number): { weightKg: number; reps: number }[] {
  if (workingKg <= barKg) return [];
  const out: { weightKg: number; reps: number }[] = [];
  if (workingKg >= barKg * 2) out.push({ weightKg: barKg, reps: 10 });
  for (const [pct, reps] of [
    [0.4, 8],
    [0.6, 5],
    [0.8, 3],
  ] as const) {
    const w = Math.max(barKg, round(workingKg * pct, 2.5));
    if (w < workingKg && !out.some((s) => s.weightKg === w)) out.push({ weightKg: w, reps });
  }
  return out;
}

/** Which plates go on each side of the bar. Assumes as many pairs of each plate as needed. */
export function plateLoad(targetKg: number, barKg: number, plates: number[]): { perSide: number[]; totalKg: number; shortKg: number } {
  const sizes = [...new Set(plates.filter((p) => p > 0))].sort((a, b) => b - a);
  let left = Math.max(0, (targetKg - barKg) / 2);
  const perSide: number[] = [];
  for (const p of sizes) {
    while (left >= p - 1e-9) {
      perSide.push(p);
      left -= p;
    }
  }
  const totalKg = tidy(barKg + 2 * perSide.reduce((a, b) => a + b, 0));
  return { perSide, totalKg, shortKg: tidy(Math.max(0, targetKg - totalKg)) };
}
