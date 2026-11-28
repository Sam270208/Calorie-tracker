import { Trophy } from "lucide-react";
import { Card } from "@/components/ui";
import { db } from "@/lib/db";
import { addDays, fmtShort, today, weekStart } from "@/lib/dates";
import { MUSCLES } from "@/lib/seed";
import { e1rm } from "@/lib/training";
import { TrainingCharts, type StrengthSeries, type VolumeWeek } from "./TrainingCharts";

/**
 * Training analytics for the Progress page: weekly volume per muscle group,
 * estimated-1RM trend per exercise, and the all-time PR table.
 */
export async function TrainingInsights({ weeks = 12 }: { weeks?: number }) {
  const thisWeek = weekStart(today());
  const from = addDays(thisWeek, -7 * (weeks - 1));
  const sets = await db.setLog.findMany({
    where: { setType: { not: "warmup" } },
    select: {
      weightKg: true,
      reps: true,
      setType: true,
      sessionExercise: { select: { exerciseId: true, sessionId: true, session: { select: { date: true } }, exercise: { select: { name: true, muscleGroup: true } } } },
    },
  });

  // Weekly volume
  const volume: VolumeWeek[] = Array.from({ length: weeks }, (_, i) => ({ week: addDays(from, i * 7), muscles: {} }));
  const weekIndex = new Map(volume.map((w, i) => [w.week, i]));
  // Strength trend + PRs
  const bySession = new Map<string, { exerciseId: number; name: string; date: string; best: number }>();
  const prs = new Map<number, { name: string; weight: number; weightReps: number; weightDate: string; e1rm: number; e1rmDate: string; reps: number; repsWeight: number }>();

  for (const s of sets) {
    const { exerciseId, sessionId, session, exercise } = s.sessionExercise;
    const wi = weekIndex.get(weekStart(session.date));
    if (wi != null) {
      const m = (volume[wi].muscles[exercise.muscleGroup] ??= { sets: 0, tonnage: 0 });
      m.sets += 1;
      m.tonnage += s.weightKg * s.reps;
    }
    if (s.setType === "partial" || s.reps <= 0) continue;
    const est = e1rm(s.weightKg, s.reps);
    if (s.weightKg > 0) {
      const key = `${exerciseId}|${sessionId}`;
      const cur = bySession.get(key);
      if (!cur || est > cur.best) bySession.set(key, { exerciseId, name: exercise.name, date: session.date, best: est });
    }
    const pr = prs.get(exerciseId) ?? { name: exercise.name, weight: -1, weightReps: 0, weightDate: "", e1rm: -1, e1rmDate: "", reps: 0, repsWeight: 0 };
    if (s.weightKg > pr.weight || (s.weightKg === pr.weight && s.reps > pr.weightReps)) Object.assign(pr, { weight: s.weightKg, weightReps: s.reps, weightDate: session.date });
    if (est > pr.e1rm) Object.assign(pr, { e1rm: est, e1rmDate: session.date });
    if (s.reps > pr.reps || (s.reps === pr.reps && s.weightKg > pr.repsWeight)) Object.assign(pr, { reps: s.reps, repsWeight: s.weightKg });
    prs.set(exerciseId, pr);
  }

  const strengthMap = new Map<number, StrengthSeries>();
  for (const v of bySession.values()) {
    if (!strengthMap.has(v.exerciseId)) strengthMap.set(v.exerciseId, { exerciseId: v.exerciseId, name: v.name, points: [] });
    const pts = strengthMap.get(v.exerciseId)!.points;
    const same = pts.find((p) => p.x === v.date);
    if (same) same.y = Math.max(same.y, v.best);
    else pts.push({ x: v.date, y: Math.round(v.best * 10) / 10 });
  }
  const strength = [...strengthMap.values()]
    .map((s) => ({ ...s, points: s.points.sort((a, b) => a.x.localeCompare(b.x)) }))
    .sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));
  const prRows = [...prs.values()].sort((a, b) => b.e1rm - a.e1rm);

  return (
    <div className="space-y-4">
      <TrainingCharts volume={volume} muscles={MUSCLES} strength={strength} />
      <Card title="Personal records">
        {prRows.length === 0 ? (
          <p className="py-6 text-center text-sm text-faint">Your records appear here once you log workouts.</p>
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[30rem] text-left text-sm">
              <thead className="text-xs text-faint">
                <tr>
                  <th className="pb-2 font-medium">Exercise</th>
                  <th className="pb-2 font-medium">Heaviest</th>
                  <th className="pb-2 font-medium">Best e1RM</th>
                  <th className="pb-2 font-medium">Most reps</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {prRows.map((r) => (
                  <tr key={r.name} className="border-t border-line">
                    <td className="py-2.5 pr-3 font-medium">
                      <Trophy size={14} className="mr-1.5 inline text-accent" aria-hidden />
                      {r.name}
                    </td>
                    <td className="py-2.5 pr-3">
                      {r.weight} kg × {r.weightReps}
                      <span className="ml-1.5 text-xs text-faint">{fmtShort(r.weightDate)}</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      {r.e1rm.toFixed(1)} kg<span className="ml-1.5 text-xs text-faint">{fmtShort(r.e1rmDate)}</span>
                    </td>
                    <td className="py-2.5">
                      {r.reps} @ {r.repsWeight} kg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
