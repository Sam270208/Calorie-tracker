// Reads logged sets and turns them into muscle levels for the body map.
import { db } from "./db";
import { addDays, diffDays, today } from "./dates";
import { MUSCLE_KEYS, fadeFactor, muscleLoad, secondaryMuscles, toLevels, type MuscleKey, type MuscleLoad } from "./muscles";

export async function getMuscleLevels(days = 7): Promise<{ levels: MuscleLoad; load: MuscleLoad; totalSets: number }> {
  const from = addDays(today(), -(days - 1));
  const sets = await db.setLog.findMany({
    where: { setType: { in: ["normal", "failure"] }, sessionExercise: { session: { date: { gte: from } } } },
    select: { side: true, sessionExercise: { select: { exercise: { select: { muscleGroup: true, pattern: true } } } } },
  });
  // A left and a right set of a unilateral lift together count as one set.
  const rows = sets.map((s) => ({
    muscleGroup: s.sessionExercise.exercise.muscleGroup,
    pattern: s.sessionExercise.exercise.pattern,
    sets: s.side === "both" ? 1 : 0.5,
  }));
  const load = muscleLoad(rows);
  return { levels: toLevels(load), load, totalSets: rows.reduce((a, r) => a + r.sets, 0) };
}

// On the fading map this many still-fresh sets is full colour: about one hard session for a muscle.
const FADE_FULL_AT = 8;

/**
 * The fading map: every set adds colour to the muscles it works, and that
 * colour fades a little each day afterwards. Train a muscle again and it tops
 * back up; leave it and it drifts towards grey. Sets older than four weeks
 * have faded to nothing, so they are not read.
 */
export async function getMuscleFreshness(): Promise<{ levels: MuscleLoad; lastTrained: Record<MuscleKey, number | null>; totalSets: number }> {
  const day = today();
  const sets = await db.setLog.findMany({
    where: { setType: { in: ["normal", "failure"] }, sessionExercise: { session: { date: { gte: addDays(day, -27), lte: day } } } },
    select: { side: true, sessionExercise: { select: { session: { select: { date: true } }, exercise: { select: { muscleGroup: true, pattern: true } } } } },
  });
  const lastTrained = Object.fromEntries(MUSCLE_KEYS.map((k) => [k, null])) as Record<MuscleKey, number | null>;
  const rows = sets.map((s) => {
    const { muscleGroup, pattern } = s.sessionExercise.exercise;
    const daysAgo = Math.max(0, diffDays(s.sessionExercise.session.date, day));
    for (const m of [muscleGroup, ...secondaryMuscles(pattern, muscleGroup)]) {
      if (m in lastTrained) {
        const k = m as MuscleKey;
        lastTrained[k] = lastTrained[k] == null ? daysAgo : Math.min(lastTrained[k] as number, daysAgo);
      }
    }
    // A left and a right set of a unilateral lift together count as one set.
    return { muscleGroup, pattern, sets: (s.side === "both" ? 1 : 0.5) * fadeFactor(daysAgo) };
  });
  return { levels: toLevels(muscleLoad(rows), FADE_FULL_AT), lastTrained, totalSets: sets.length };
}
