// Reads a workout history export (one row per set) into sessions I can save.
// Pure functions, no database: easy to read and to test.

export type ImportSet = { weightKg: number; reps: number; rir: number | null; setType: string };
export type ImportExercise = { name: string; sets: ImportSet[] };
export type ImportSession = { date: string; name: string; durationMin: number | null; exercises: ImportExercise[] };
export type ParsedHistory = { sessions: ImportSession[]; sets: number; skipped: string[] };

/** A small CSV reader: quoted fields, commas and line breaks inside quotes, doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

const SET_TYPES: [RegExp, string][] = [
  [/warm/i, "warmup"],
  [/fail/i, "failure"],
  [/drop/i, "drop"],
  [/myo/i, "myo"],
  [/partial/i, "partial"],
];

/** Turn the export into sessions: one per date and workout name, exercises in the order they were done. */
export function parseWorkoutHistory(text: string): ParsedHistory {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error("That file is empty.");
  const col = (test: RegExp) => header.findIndex((h) => test.test(h.trim()));
  const c = {
    date: col(/^date$/i),
    duration: col(/^workout duration/i),
    workout: col(/^workout$/i),
    exercise: col(/^exercise$/i),
    type: col(/^set type/i),
    weight: col(/^weight/i),
    reps: col(/^reps$/i),
    rir: col(/^rir$/i),
  };
  if (c.date < 0 || c.exercise < 0 || c.reps < 0 || c.weight < 0) {
    throw new Error("This does not look like a workout history export. It needs Date, Exercise, Weight and Reps columns.");
  }
  const toKg = /\(lb/i.test(header[c.weight]) ? 0.45359237 : 1;
  const num = (v: string | undefined) => (v != null && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

  const sessions = new Map<string, ImportSession>();
  const skipped: string[] = [];
  let sets = 0;
  for (const r of rows) {
    const date = (r[c.date] ?? "").trim();
    const exercise = (r[c.exercise] ?? "").trim().slice(0, 80);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !exercise) continue;
    const reps = num(r[c.reps]);
    if (reps == null || reps < 1) {
      skipped.push(`${exercise} on ${date}: no reps recorded (timed sets are not imported)`);
      continue;
    }
    if (reps > 60) {
      skipped.push(`${exercise} on ${date}: ${reps} reps looks like a typo`);
      continue;
    }
    const name = (c.workout >= 0 ? (r[c.workout] ?? "").trim() : "").slice(0, 60) || "Workout";
    const key = `${date}|${name}`;
    if (!sessions.has(key)) {
      const seconds = c.duration >= 0 ? num(r[c.duration]) : null;
      sessions.set(key, { date, name, durationMin: seconds != null && seconds > 0 ? Math.round(seconds / 60) : null, exercises: [] });
    }
    const session = sessions.get(key)!;
    let ex = session.exercises.find((e) => e.name === exercise);
    if (!ex) session.exercises.push((ex = { name: exercise, sets: [] }));
    const rir = c.rir >= 0 ? num(r[c.rir]) : null;
    const type = c.type >= 0 ? (r[c.type] ?? "") : "";
    ex.sets.push({
      weightKg: Math.round((num(r[c.weight]) ?? 0) * toKg * 100) / 100,
      reps: Math.floor(reps), // a part rep (7.33) does not count as a rep
      rir: rir != null ? Math.min(10, Math.max(0, Math.round(rir))) : null,
      setType: SET_TYPES.find(([re]) => re.test(type))?.[1] ?? "normal",
    });
    sets++;
  }
  return { sessions: [...sessions.values()].sort((a, b) => a.date.localeCompare(b.date)), sets, skipped };
}

export type ExerciseGuess = { muscleGroup: string; equipment: string; pattern: string; isCompound: boolean; unilateral: boolean };

// First match wins, so the specific names come before the general ones.
const KINDS: [RegExp, string, string, boolean][] = [
  [/calf/, "calves", "calf", false],
  [/hamstring curl|leg curl|nordic/, "hamstrings", "ham_iso", false],
  [/romanian|deadlift|good morning|back extension|swing/, "hamstrings", "hinge", true],
  [/hip thrust|glute/, "glutes", "glute", true],
  [/leg extension/, "quads", "quad_iso", false],
  [/lunge|split squat|step.?up/, "quads", "lunge", true],
  [/squat|leg press|box jump/, "quads", "squat", true],
  [/lateral raise/, "shoulders", "side_delt", false],
  [/rear delt|reverse fly|reverse pec|face pull/, "shoulders", "rear_delt", false],
  [/overhead press|shoulder press|high incline|military|arnold/, "shoulders", "vpush", true],
  [/pushdown|triceps|skull|kickback/, "triceps", "triceps", false],
  [/wrist|forearm|carry/, "forearms", "forearms", false],
  [/curl/, "biceps", "biceps", false],
  [/fly|pec deck|crossover/, "chest", "chest_iso", false],
  [/bench|chest press|incline|push.?up|dip/, "chest", "hpush", true],
  [/pulldown|pull.?up|chin.?up|pullover/, "back", "vpull", true],
  [/row|shrug/, "back", "hpull", true],
  [/plank|crunch|leg raise|rollout|pallof|sit.?up|ab /, "core", "core", false],
];

/** A sensible first guess at what an exercise trains, from its name. I can correct it in the app. */
export function guessExercise(name: string): ExerciseGuess {
  const n = name.toLowerCase();
  const kind = KINDS.find(([re]) => re.test(n));
  const equipment = /barbell|ez.?bar/.test(n)
    ? "barbell"
    : /dumbbell/.test(n)
      ? "dumbbell"
      : /cable/.test(n)
        ? "cable"
        : /kettlebell/.test(n)
          ? "kettlebell"
          : /band/.test(n)
            ? "band"
            : /machine|smith|pec deck|leg press|leg extension|pin-loaded|plate-loaded|hamstring curl|leg curl|hack/.test(n)
              ? "machine"
              : /plank|push.?up|pull.?up|chin.?up|dip|jump|bodyweight/.test(n)
                ? "bodyweight"
                : "other";
  return {
    muscleGroup: kind?.[1] ?? "core",
    pattern: kind?.[2] ?? "",
    isCompound: kind?.[3] ?? false,
    equipment,
    unilateral: /single.?arm|single.?leg|one.?arm|unilateral|split squat|lunge/.test(n),
  };
}

/** The weight most worth starting from: the middle of the working sets, to the nearest half kilo. */
export function workingWeight(sets: ImportSet[]): number | null {
  const ws = sets.filter((s) => s.setType !== "warmup" && s.weightKg > 0).map((s) => s.weightKg).sort((a, b) => a - b);
  return ws.length ? Math.round(ws[Math.floor(ws.length / 2)] * 2) / 2 : null;
}
