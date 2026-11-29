"use client";

import { useState } from "react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cx } from "@/components/ui";
import { ScrubSync } from "./TrendChart";

export type HeartPoint = { date: string; hrv: number | null; rhr: number | null };

const AXIS = "rgb(235 235 245 / 0.44)";
const HRV = "#ff6482";
const RHR = "rgb(235 235 245 / 0.62)";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

/** Resting heart rate and HRV over the last month, each on its own scale. Drag to read a day. */
export function HeartChart({ points, height = 132 }: { points: HeartPoint[]; height?: number }) {
  const [at, setAt] = useState<string | null>(null);
  const has = (k: "hrv" | "rhr") => points.filter((p) => p[k] != null).length >= 2;
  const picked = (at && points.find((p) => p.date === at)) || null;
  const last = (k: "hrv" | "rhr") => [...points].reverse().find((p) => p[k] != null)?.[k] ?? null;
  const hrv = picked ? picked.hrv : last("hrv");
  const rhr = picked ? picked.rhr : last("rhr");

  if (!has("hrv") && !has("rhr")) {
    return <div className="grid place-items-center rounded-2xl bg-white/3 text-[13px] text-faint" style={{ height: height + 40 }}>No data yet</div>;
  }

  return (
    <div>
      <div className="mb-1.5 flex items-end justify-between gap-3">
        <div className="flex gap-5">
          <div>
            <div className="text-[12px] font-medium" style={{ color: HRV }}>
              HRV
            </div>
            <div className="num text-[22px] font-semibold leading-tight">
              {hrv != null ? Math.round(hrv) : "–"}
              <span className="ml-1 font-sans text-[12px] font-medium tracking-normal text-muted">ms</span>
            </div>
          </div>
          <div>
            <div className="text-[12px] font-medium text-muted">Resting HR</div>
            <div className="num text-[22px] font-semibold leading-tight">
              {rhr != null ? Math.round(rhr) : "–"}
              <span className="ml-1 font-sans text-[12px] font-medium tracking-normal text-muted">bpm</span>
            </div>
          </div>
        </div>
        <div className={cx("pb-1 text-[12px] font-medium", picked ? "text-accent-soft" : "text-faint")}>{picked ? short(picked.date) : "Latest"}</div>
      </div>
      <div className="scrub -mx-1" style={{ height }} role="img" aria-label="HRV and resting heart rate over the last 30 days. Drag across to read each day.">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 6, right: 4, bottom: 0, left: 4 }}>
            <XAxis dataKey="date" tickFormatter={short} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={48} interval="preserveStartEnd" />
            <YAxis yAxisId="hrv" hide domain={["dataMin - 6", "dataMax + 6"]} />
            <YAxis yAxisId="rhr" hide orientation="right" domain={["dataMin - 6", "dataMax + 14"]} />
            <Tooltip content={() => null} cursor={{ stroke: "rgb(255 255 255 / 0.35)", strokeWidth: 1 }} isAnimationActive={false} />
            {has("hrv") && <Line yAxisId="hrv" type="monotone" dataKey="hrv" stroke={HRV} strokeWidth={2.25} dot={false} connectNulls isAnimationActive={false} activeDot={{ r: 4.5, fill: HRV, stroke: "#07080a", strokeWidth: 2 }} />}
            {has("rhr") && <Line yAxisId="rhr" type="monotone" dataKey="rhr" stroke={RHR} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} activeDot={{ r: 4, fill: "#ebebf5", stroke: "#07080a", strokeWidth: 2 }} />}
            <ScrubSync onChange={setAt} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
