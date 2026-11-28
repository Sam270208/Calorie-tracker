// Reads logged sets and turns them into muscle levels for the body map.
import { db } from "./db";
import { addDays, today } from "./dates";
import { muscleLoad, toLevels, type MuscleLoad } from "./muscles";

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
