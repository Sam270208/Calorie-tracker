"use client";

import { useState } from "react";
import { BarChart, LineChart } from "@/components/charts";
import { Segmented } from "@/components/client";
import { Card, cx, inputCls } from "@/components/ui";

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
  const select = cx(inputCls, "w-auto py-2 text-sm");

  return (
    <>
      <Card
        title="Weekly training volume"
        action={<Segmented label="Volume metric" value={metric} onChange={setMetric} options={[{ value: "sets", label: "Sets" }, { value: "tonnage", label: "Tonnage" }]} />}
      >
        <select value={muscle} onChange={(e) => setMuscle(e.target.value)} aria-label="Muscle group" className={cx(select, "mb-3")}>
          <option value="all">All muscle groups</option>
          {muscles.map((m) => (
            <option key={m} value={m}>
              {cap(m)}
            </option>
          ))}
        </select>
        {data.some((d) => d.y > 0) ? (
          <BarChart data={data} unit={metric === "sets" ? " sets" : " kg"} />
        ) : (
          <div className="grid h-32 place-items-center text-sm text-faint">No sets logged in this period</div>
        )}
        <p className="text-xs text-faint">Working sets per week, by each exercise&apos;s primary muscle. Weeks start on Monday.</p>
      </Card>

      <Card title="Strength progress (estimated 1RM)">
        {strength.length === 0 ? (
          <div className="grid h-32 place-items-center text-sm text-faint">Log a few weighted sets to see a trend</div>
        ) : (
          <>
            <select value={exerciseId} onChange={(e) => setExerciseId(Number(e.target.value))} aria-label="Exercise" className={cx(select, "mb-3 max-w-full")}>
              {strength.map((s) => (
                <option key={s.exerciseId} value={s.exerciseId}>
                  {s.name}
                </option>
              ))}
            </select>
            <LineChart series={[{ name: "Best e1RM of the session", color: "var(--color-accent)", points: series?.points ?? [] }]} unit=" kg" />
          </>
        )}
      </Card>
    </>
  );
}
