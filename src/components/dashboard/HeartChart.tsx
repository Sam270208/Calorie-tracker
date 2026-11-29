"use client";

import { useEffect, useRef, useState } from "react";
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
export function HeartChart({ points: all, height = 132 }: { points: HeartPoint[]; height?: number }) {
  const [at, setAt] = useState<string | null>(null);
  // This card is hidden on phones (the carousel stands in for it there), and a
  // chart cannot size itself inside a hidden box. Draw it only once it has width.
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const check = () => setShown(el.offsetWidth > 0);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Start the chart at the first day that has a reading. Plotting a month of
  // empty days squeezed two days of real data into a squiggle at the right edge.
  const first = all.findIndex((p) => p.hrv != null || p.rhr != null);
  const points = first === -1 ? [] : all.slice(first);
  const days = points.filter((p) => p.hrv != null || p.rhr != null).length;
  const has = (k: "hrv" | "rhr") => points.filter((p) => p[k] != null).length >= 2;
  const picked = (at && points.find((p) => p.date === at)) || null;
  const last = (k: "hrv" | "rhr") => [...points].reverse().find((p) => p[k] != null)?.[k] ?? null;
  const hrv = picked ? picked.hrv : last("hrv");
  const rhr = picked ? picked.rhr : last("rhr");
  // With only a few days, mark each reading so single points are visible.
  const dot = (color: string) => (days <= 10 ? { r: 3, fill: color, strokeWidth: 0 } : false);

  if (days === 0) {
    return <div className="grid place-items-center rounded-2xl bg-white/3 text-[13px] text-muted" style={{ height: height + 40 }}>No data yet</div>;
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
      {days < 2 ? (
        <div className="grid place-items-center rounded-2xl bg-white/4 px-4 text-center text-[13px] text-muted" style={{ height }}>
          One day of readings so far. The chart draws from the second day your device syncs.
        </div>
      ) : (
      <div ref={box} className="scrub -mx-1" style={{ height }} role="img" aria-label={`HRV and resting heart rate over ${days} days. Drag across to read each day.`}>
        {shown && (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 6, right: 4, bottom: 0, left: 4 }}>
            <XAxis dataKey="date" tickFormatter={short} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={48} interval="preserveStartEnd" />
            <YAxis yAxisId="hrv" hide domain={["dataMin - 6", "dataMax + 6"]} />
            <YAxis yAxisId="rhr" hide orientation="right" domain={["dataMin - 6", "dataMax + 14"]} />
            <Tooltip content={() => null} cursor={{ stroke: "rgb(255 255 255 / 0.35)", strokeWidth: 1 }} isAnimationActive={false} />
            {has("hrv") && <Line yAxisId="hrv" type="monotone" dataKey="hrv" stroke={HRV} strokeWidth={2.25} dot={dot(HRV)} connectNulls isAnimationActive={false} activeDot={{ r: 4.5, fill: HRV, stroke: "#07080a", strokeWidth: 2 }} />}
            {has("rhr") && <Line yAxisId="rhr" type="monotone" dataKey="rhr" stroke={RHR} strokeWidth={2} dot={dot("#ebebf5")} connectNulls isAnimationActive={false} activeDot={{ r: 4, fill: "#ebebf5", stroke: "#07080a", strokeWidth: 2 }} />}
            <ScrubSync onChange={setAt} />
          </LineChart>
        </ResponsiveContainer>
        )}
      </div>
      )}
      <p className="mt-1.5 text-[12px] text-faint">{days >= 30 ? "Last 30 days" : `${days} ${days === 1 ? "day" : "days"} of readings so far`}</p>
    </div>
  );
}
