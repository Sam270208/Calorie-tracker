"use client";

// Dependency-free SVG charts. Enough for trends; not a charting library.
import { useId, useState } from "react";

export type Series = {
  name: string;
  color: string;
  points: { x: string; y: number | null }[]; // x = "YYYY-MM-DD" or any label
  dots?: boolean; // draw points only (raw data) instead of a line
  dashed?: boolean;
};

const W = 640;

function niceRange(min: number, max: number) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.1;
  return [min - pad, max + pad] as const;
}

const short = (x: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x);
  if (!m) return x;
  return `${Number(m[3])} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1]}`;
};

export function LineChart({
  series,
  height = 220,
  unit = "",
  digits = 1,
  zeroBased = false,
}: {
  series: Series[];
  height?: number;
  unit?: string;
  digits?: number;
  zeroBased?: boolean;
}) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const xs = Array.from(new Set(series.flatMap((s) => s.points.map((p) => p.x)))).sort();
  const ys = series.flatMap((s) => s.points.map((p) => p.y).filter((y): y is number => y != null));
  if (xs.length === 0 || ys.length === 0) {
    return <div className="grid h-32 place-items-center text-sm text-faint">No data yet</div>;
  }
  const [lo, hi] = niceRange(zeroBased ? 0 : Math.min(...ys), Math.max(...ys));
  const padL = 44,
    padR = 12,
    padT = 10,
    padB = 24;
  const px = (i: number) => padL + (xs.length === 1 ? (W - padL - padR) / 2 : (i / (xs.length - 1)) * (W - padL - padR));
  const py = (y: number) => padT + (1 - (y - lo) / (hi - lo)) * (height - padT - padB);
  const xi = new Map(xs.map((x, i) => [x, i]));
  const ticks = [0, 0.5, 1].map((t) => lo + t * (hi - lo));
  const xTicks = xs.length <= 2 ? xs.map((_, i) => i) : [0, Math.floor((xs.length - 1) / 2), xs.length - 1];

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="w-full touch-pan-y select-none"
        role="img"
        aria-label={series.map((s) => s.name).join(", ") + " chart"}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * W;
          const i = Math.round(((x - padL) / (W - padL - padR)) * (xs.length - 1));
          setHover(Math.max(0, Math.min(xs.length - 1, i)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={py(t)} y2={py(t)} stroke="rgb(255 255 255 / 0.07)" />
            <text x={padL - 6} y={py(t) + 4} textAnchor="end" fontSize="11" fill="#6f7ba3">
              {t.toFixed(Math.abs(hi - lo) < 10 ? digits : 0)}
            </text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} x={px(i)} y={height - 6} textAnchor={i === 0 ? "start" : i === xs.length - 1 ? "end" : "middle"} fontSize="11" fill="#6f7ba3">
            {short(xs[i])}
          </text>
        ))}
        {series.map((s, si) => {
          const pts = s.points.filter((p) => p.y != null).map((p) => ({ x: px(xi.get(p.x)!), y: py(p.y!) }));
          if (s.dots) {
            return pts.map((p, i) => <circle key={`${si}-${i}`} cx={p.x} cy={p.y} r={2.6} fill={s.color} opacity={0.75} />);
          }
          const d = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
          return (
            <g key={si}>
              <path d={d} fill="none" stroke={s.color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? "5 5" : undefined} />
              {pts.length === 1 && <circle cx={pts[0].x} cy={pts[0].y} r={3.5} fill={s.color} />}
            </g>
          );
        })}
        {hover != null && <line x1={px(hover)} x2={px(hover)} y1={padT} y2={height - padB} stroke="rgb(255 255 255 / 0.25)" />}
      </svg>
      <div className="mt-1 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" id={id}>
        {hover != null && <span className="text-fg">{short(xs[hover])}</span>}
        {series.map((s) => {
          const v = hover != null ? s.points.find((p) => p.x === xs[hover])?.y : undefined;
          return (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.name}
              {v != null && (
                <span className="tabular-nums text-fg">
                  {v.toFixed(digits)}
                  {unit}
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function BarChart({
  data,
  height = 180,
  color = "var(--color-accent)",
  unit = "",
  refLine,
}: {
  data: { x: string; y: number }[];
  height?: number;
  color?: string;
  unit?: string;
  refLine?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (data.length === 0) return <div className="grid h-32 place-items-center text-sm text-faint">No data yet</div>;
  const max = Math.max(...data.map((d) => d.y), refLine ?? 0, 1) * 1.1;
  const padL = 44,
    padR = 8,
    padT = 10,
    padB = 24;
  const bw = (W - padL - padR) / data.length;
  const py = (y: number) => padT + (1 - y / max) * (height - padT - padB);
  const labelEvery = Math.ceil(data.length / 6);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full select-none" role="img" aria-label="Bar chart" onPointerLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={py(max * t * 0.9)} y2={py(max * t * 0.9)} stroke="rgb(255 255 255 / 0.07)" />
            <text x={padL - 6} y={py(max * t * 0.9) + 4} textAnchor="end" fontSize="11" fill="#6f7ba3">
              {Math.round(max * t * 0.9)}
            </text>
          </g>
        ))}
        {data.map((d, i) => (
          <g key={i} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
            <rect x={padL + i * bw} y={padT} width={bw} height={height - padT - padB} fill="transparent" />
            <rect
              x={padL + i * bw + bw * 0.15}
              y={py(d.y)}
              width={bw * 0.7}
              height={Math.max(0, height - padB - py(d.y))}
              rx={Math.min(5, bw * 0.2)}
              fill={color}
              opacity={hover == null || hover === i ? 0.9 : 0.45}
            />
            {i % labelEvery === 0 && (
              <text x={padL + i * bw + bw / 2} y={height - 6} textAnchor="middle" fontSize="11" fill="#6f7ba3">
                {short(d.x)}
              </text>
            )}
          </g>
        ))}
        {refLine != null && <line x1={padL} x2={W - padR} y1={py(refLine)} y2={py(refLine)} stroke="rgb(255 255 255 / 0.45)" strokeDasharray="4 5" />}
      </svg>
      <div className="mt-1 min-h-5 text-xs text-muted">
        {hover != null && (
          <>
            <span className="text-fg">{short(data[hover].x)}</span>{" "}
            <span className="tabular-nums">
              {Math.round(data[hover].y).toLocaleString("en-AU")}
              {unit}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
