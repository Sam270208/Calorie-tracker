"use client";

import { useEffect, useState } from "react";
import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis, useActiveTooltipLabel, useIsTooltipActive } from "recharts";
import { cx } from "@/components/ui";
import { fmtKj } from "@/lib/energy";

export type TrendPoint = { date: string; weight: number | null; trend: number | null; burn: number | null };

const AXIS = "rgb(235 235 245 / 0.44)";
const WEIGHT = "#64d2ff";
const BURN = "#ff9f0a";
const GOAL = "#bf5af2";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

/** Lives inside the chart and reports which day the finger or cursor is on. */
export function ScrubSync({ onChange }: { onChange: (label: string | null) => void }) {
  const label = useActiveTooltipLabel();
  const active = useIsTooltipActive();
  useEffect(() => {
    onChange(active && label != null ? String(label) : null);
  }, [active, label, onChange]);
  return null;
}

/**
 * Trend weight as the main line, raw weigh-ins as dots, and expenditure
 * overlaid on its own scale once there is enough data to estimate it.
 * Drag across the chart and the figures above it follow the day under your finger.
 */
export function TrendChart({ points, height = 170, goalKg }: { points: TrendPoint[]; height?: number; goalKg?: number | null }) {
  const [at, setAt] = useState<string | null>(null);
  const hasBurn = points.filter((p) => p.burn != null).length >= 3;
  const withTrend = points.filter((p) => p.trend != null);
  const picked = (at && points.find((p) => p.date === at)) || null;
  const latest = withTrend[withTrend.length - 1] ?? null;
  const shown = picked ?? latest;
  const lastBurn = [...points].reverse().find((p) => p.burn != null)?.burn ?? null;
  const burnShown = picked ? picked.burn : lastBurn;

  // The goal is drawn as a line only when it is close enough to share the chart
  // without flattening the trend. Further away, the strip under the chart carries it.
  const kgs = points.flatMap((p) => [p.trend, p.weight]).filter((v): v is number => v != null);
  const lo = Math.min(...kgs);
  const hi = Math.max(...kgs);
  const reach = Math.max(1, hi - lo) * 1.2;
  const goalLine = goalKg != null && kgs.length > 0 && goalKg >= lo - reach && goalKg <= hi + reach ? goalKg : null;

  if (withTrend.length < 2) {
    return <div className="mt-2 grid h-[76px] place-items-center rounded-2xl bg-white/4 px-4 text-center text-[13px] text-muted">No data yet. The trend draws after two weigh-ins.</div>;
  }

  return (
    <div>
      {/* Readout: follows the scrubbed day, otherwise shows the latest. */}
      <div className="mb-2 flex min-h-[46px] items-end justify-between gap-3" aria-live="off">
        <div className="min-w-0">
          <div className={cx("text-[12px] font-medium", picked ? "text-accent-soft" : "text-faint")}>{picked ? short(picked.date) : "Latest"}</div>
          <div className="num text-[30px] font-semibold leading-none">
            {shown?.trend != null ? shown.trend.toFixed(1) : "–"}
            <span className="font-sans text-[13px] font-medium tracking-normal text-muted">{` kg trend`}</span>
          </div>
        </div>
        <dl className="num grid grid-cols-[auto_auto] items-baseline gap-x-2.5 gap-y-0.5 pb-0.5 text-right text-[13px]">
          <dt className="font-sans text-[12px] text-faint">Weighed</dt>
          <dd className="font-semibold">{picked ? (picked.weight != null ? `${picked.weight.toFixed(1)} kg` : "–") : latest?.weight != null ? `${latest.weight.toFixed(1)} kg` : "–"}</dd>
          {hasBurn && (
            <>
              <dt className="font-sans text-[12px]" style={{ color: BURN }}>
                Burned
              </dt>
              <dd className="font-semibold">{burnShown != null ? `${fmtKj(burnShown)} kJ` : "–"}</dd>
            </>
          )}
        </dl>
      </div>

      <div className="scrub -mx-1" style={{ height }} role="img" aria-label="Trend weight over the last 60 days. Drag across to read each day.">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 6, right: 4, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={WEIGHT} stopOpacity={0.28} />
                <stop offset="1" stopColor={WEIGHT} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="date" tickFormatter={short} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={48} interval="preserveStartEnd" />
            <YAxis yAxisId="kg" hide domain={["dataMin - 0.6", "dataMax + 0.6"]} />
            {/* A wide scale, so small day-to-day changes in expenditure are not exaggerated. */}
            <YAxis yAxisId="kcal" hide orientation="right" domain={[(min: number) => Math.floor(min * 0.72), (max: number) => Math.ceil(max * 1.04)]} />
            <Tooltip content={() => null} cursor={{ stroke: "rgb(255 255 255 / 0.35)", strokeWidth: 1 }} isAnimationActive={false} />
            {goalLine != null && <ReferenceLine yAxisId="kg" y={goalLine} stroke={GOAL} strokeWidth={1.5} strokeDasharray="2 5" ifOverflow="extendDomain" />}
            <Area yAxisId="kg" type="monotone" dataKey="trend" stroke={WEIGHT} strokeWidth={2.5} fill="url(#trend-fill)" connectNulls isAnimationActive={false} activeDot={{ r: 5, fill: WEIGHT, stroke: "#07080a", strokeWidth: 2 }} dot={false} />
            <Scatter yAxisId="kg" dataKey="weight" fill="rgb(235 235 245 / 0.42)" isAnimationActive={false} shape={<Dot />} />
            {hasBurn && <Line yAxisId="kcal" type="monotone" dataKey="burn" stroke={BURN} strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} activeDot={{ r: 4, fill: BURN, stroke: "#07080a", strokeWidth: 2 }} />}
            <ScrubSync onChange={setAt} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-faint">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: WEIGHT }} /> Trend
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-white/40" /> Weigh-ins
        </span>
        {hasBurn && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: BURN }} /> Expenditure
          </span>
        )}
        {goalLine != null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0 w-4 border-t-2 border-dotted" style={{ borderColor: GOAL }} /> Goal
          </span>
        )}
        <span className="ml-auto">Drag to read a day</span>
      </div>
    </div>
  );
}

function Dot(props: { cx?: number; cy?: number }) {
  if (props.cx == null || props.cy == null) return null;
  return <circle cx={props.cx} cy={props.cy} r={2} fill="rgb(235 235 245 / 0.42)" />;
}
