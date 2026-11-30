import { ChevronDown } from "lucide-react";
import { MuscleMapCard } from "@/components/workouts/MuscleMapCard";
import { SectionTitle, cx } from "@/components/ui";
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

  const cols = "grid grid-cols-3 gap-x-3 sm:grid-cols-[1.5fr_1fr_1fr_1fr] sm:items-center";

  const prRow = (r: (typeof prRows)[number]) => (
    <li key={r.name}>
      {/* Phone: the record on one line, the detail under it. */}
      <div className="py-2.5 sm:hidden">
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-[15px] font-semibold">{r.name}</span>
          <span className="num shrink-0 text-[15px] font-semibold">
            {r.e1rm.toFixed(1)}
            <span className="font-sans text-[12px] font-normal text-faint">{` kg e1RM`}</span>
          </span>
        </div>
        <div className="num mt-0.5 truncate text-[12px] text-faint">
          Heaviest {r.weight} kg × {r.weightReps} · Most reps {r.reps} at {r.repsWeight} kg
        </div>
      </div>
      <div className={cx(cols, "hidden py-3 sm:grid")}>
        <span className="truncate text-[15px] font-semibold">{r.name}</span>
        <span className="min-w-0">
          <span className="num block text-[15px] font-medium">
            {r.weight} kg × {r.weightReps}
          </span>
          <span className="num block text-[11px] text-faint">{fmtShort(r.weightDate)}</span>
        </span>
        <span className="min-w-0">
          <span className="num block text-[15px] font-medium">{r.e1rm.toFixed(1)} kg</span>
          <span className="num block text-[11px] text-faint">{fmtShort(r.e1rmDate)}</span>
        </span>
        <span className="min-w-0">
          <span className="num block text-[15px] font-medium">{r.reps}</span>
          <span className="num block text-[11px] text-faint">at {r.repsWeight} kg</span>
        </span>
      </div>
    </li>
  );
  const SHOWN = 6;

  return (
    <div>
      <SectionTitle action={<span className="text-[13px] text-faint">Sets, last 28 days</span>}>Muscles trained</SectionTitle>
      <MuscleMapCard days={28} />
      <SectionTitle>Volume and strength</SectionTitle>
      <div className="space-y-3 sm:space-y-4">
        <TrainingCharts volume={volume} muscles={MUSCLES} strength={strength} />
      </div>
      <SectionTitle action={prRows.length > 0 ? <span className="num text-[13px] text-faint">{prRows.length} lifts</span> : undefined}>Personal records</SectionTitle>
      {prRows.length === 0 ? (
        <p className="py-6 text-center text-[14px] text-faint">Your records appear here once you log workouts.</p>
      ) : (
        <>
          <div className={cx(cols, "hidden pb-2 text-[12px] font-medium text-faint sm:grid")}>
            <span>Exercise</span>
            <span>Heaviest</span>
            <span>Best e1RM</span>
            <span>Most reps</span>
          </div>
          <ul className="rows">{prRows.slice(0, SHOWN).map(prRow)}</ul>
          {prRows.length > SHOWN && (
            <details className="group/more border-t border-line">
              <summary className="flex min-h-12 cursor-pointer select-none list-none items-center justify-center gap-1 text-[14px] font-semibold text-accent-soft group-open/more:hidden [&::-webkit-details-marker]:hidden">
                Show {prRows.length - SHOWN} more <ChevronDown size={16} aria-hidden />
              </summary>
              <ul className="rows">{prRows.slice(SHOWN).map(prRow)}</ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
