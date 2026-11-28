"use client";

import { useState } from "react";
import { BarChart, LineChart } from "@/components/charts";
import { Segmented } from "@/components/client";
import { BarChart3, TrendingUp } from "lucide-react";
import { Figure, Select } from "@/components/ui";
import { CatLabel } from "@/components/workouts/bits";

export type VolumeWeek = { week: string; muscles: Record<string, { sets: number; tonnage: number }> };
export type StrengthSeries = { exerciseId: number; name: string; points: { x: string; y: number }[] };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function TrainingCharts({ volume, muscles, strength }: { volume: VolumeWeek[]; muscles: string[]; strength: StrengthSeries[] }) {
  const [muscle, setMuscle] = useState("all");
  const [metric, setMetric] = useState<"sets" | "tonnage">("sets");
  const [exerciseId, setExerciseId] = useState(strength[0]?.exerciseId ?? 0);
  const data = volume.map((w) => ({
    x: w.week,
    y: Object.entries(w.muscles)
      .filter(([m]) => muscle === "all" || m === muscle)
      .reduce((n, [, v]) => n + v[metric], 0),
  }));
  const series = strength.find((s) => s.exerciseId === exerciseId);
  const latest = series?.points[series.points.length - 1];
  const first = series?.points[0];
  const change = latest && first && series!.points.length > 1 ? latest.y - first.y : null;
  const thisWeek = data[data.length - 1]?.y ?? 0;
  const pill = "!h-10 !w-auto max-w-full !rounded-full !pl-4 text-[14px] font-medium";

  return (
    <>
      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <CatLabel icon={<BarChart3 size={15} aria-hidden />}>Weekly volume</CatLabel>
          <Segmented label="Volume metric" value={metric} onChange={setMetric} options={[{ value: "sets", label: "Sets" }, { value: "tonnage", label: "Tonnage" }]} />
        </div>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <Figure value={Math.round(thisWeek).toLocaleString("en-AU")} unit={metric === "sets" ? "sets" : "kg"} />
            <div className="mt-1.5 text-[12px] text-faint">This week</div>
          </div>
          <Select value={muscle} onChange={(e) => setMuscle(e.target.value)} aria-label="Muscle group" className={pill}>
            <option value="all">All muscle groups</option>
            {muscles.map((m) => (
              <option key={m} value={m}>
                {cap(m)}
              </option>
            ))}
          </Select>
        </div>
        {data.some((d) => d.y > 0) ? (
          <BarChart data={data} color="#30d158" unit={metric === "sets" ? " sets" : " kg"} />
        ) : (
          <div className="grid h-28 place-items-center rounded-2xl bg-white/3 text-[13px] text-faint">No sets logged in this period</div>
        )}
        <p className="text-[12px] text-faint">Working sets by each exercise&apos;s primary muscle. Weeks start on Monday.</p>
      </section>

      <section className="card p-5">
        <div className="mb-4">
          <CatLabel icon={<TrendingUp size={15} aria-hidden />}>Estimated 1RM</CatLabel>
        </div>
        {strength.length === 0 ? (
          <div className="grid h-28 place-items-center rounded-2xl bg-white/3 text-[13px] text-faint">Log a few weighted sets to see a trend</div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <Figure value={latest ? latest.y.toFixed(1) : "–"} unit={latest ? "kg" : undefined} />
                <div className="num mt-1.5 text-[12px] text-faint">{change != null ? `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change).toFixed(1)} kg since first logged` : "Latest session"}</div>
              </div>
              <Select value={exerciseId} onChange={(e) => setExerciseId(Number(e.target.value))} aria-label="Exercise" className={pill}>
                {strength.map((s) => (
                  <option key={s.exerciseId} value={s.exerciseId}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <LineChart series={[{ name: "Best e1RM of the session", color: "#30d158", points: series?.points ?? [] }]} unit=" kg" />
          </>
        )}
      </section>
    </>
  );
}
