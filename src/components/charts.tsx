"use client";

// Dependency-free SVG charts. Enough for trends; not a charting library.
import { useEffect, useId, useRef, useState } from "react";

export type Series = {
  name: string;
  color: string;
  points: { x: string; y: number | null }[]; // x = "YYYY-MM-DD" or any label
  dots?: boolean; // draw points only (raw data) instead of a line
  dashed?: boolean;
};

/** Draw at the container's real pixel width so text and strokes stay the same size on any screen. */
function useWidth(fallback = 640) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.max(240, Math.round(el.clientWidth)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}
const AXIS = "rgb(235 235 245 / 0.44)";
const GRID = "rgb(255 255 255 / 0.06)";

function niceRange(min: number, max: number) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.12;
  return [min - pad, max + pad] as const;
}

const short = (x: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x);
  if (!m) return x;
  return `${Number(m[3])} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1]}`;
};

/** Smooth path through points (monotone-ish, via midpoint quadratic curves). */
function smooth(pts: { x: number; y: number }[]) {
  if (pts.length < 3) return pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${last.x.toFixed(1)},${last.y.toFixed(1)}`;
}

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
  const [wrap, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const xs = Array.from(new Set(series.flatMap((s) => s.points.map((p) => p.x)))).sort();
  const ys = series.flatMap((s) => s.points.map((p) => p.y).filter((y): y is number => y != null));
  if (xs.length === 0 || ys.length === 0) {
    return (
      <div ref={wrap} className="grid h-28 place-items-center rounded-2xl bg-white/3 text-[13px] text-faint">
        No data yet
      </div>
    );
  }
  const [lo, hi] = niceRange(zeroBased ? 0 : Math.min(...ys), Math.max(...ys));
  const padL = 6,
    padR = 44,
    padT = 12,
    padB = 24;
  const px = (i: number) => padL + (xs.length === 1 ? (W - padL - padR) / 2 : (i / (xs.length - 1)) * (W - padL - padR));
  const py = (y: number) => padT + (1 - (y - lo) / (hi - lo)) * (height - padT - padB);
  const xi = new Map(xs.map((x, i) => [x, i]));
  const ticks = [0.08, 0.5, 0.92].map((t) => lo + t * (hi - lo));
  const xTicks = xs.length <= 2 ? xs.map((_, i) => i) : [0, Math.floor((xs.length - 1) / 2), xs.length - 1];
  const lines = series.filter((s) => !s.dots);
  const fillSeries = lines.length === 1 ? lines[0] : null; // an area fill only reads well with one line

  return (
    <div ref={wrap}>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        width="100%"
        height={height}
        className="block touch-pan-y select-none"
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
        <defs>
          {fillSeries && (
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={fillSeries.color} stopOpacity={0.22} />
              <stop offset="1" stopColor={fillSeries.color} stopOpacity={0} />
            </linearGradient>
          )}
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={py(t)} y2={py(t)} stroke={GRID} />
            <text x={W - padR + 8} y={py(t) + 4} fontSize="11" fill={AXIS} style={{ fontVariantNumeric: "tabular-nums" }}>
              {t.toFixed(Math.abs(hi - lo) < 10 ? digits : 0)}
            </text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} x={px(i)} y={height - 5} textAnchor={i === 0 ? "start" : i === xs.length - 1 ? "end" : "middle"} fontSize="11" fill={AXIS}>
            {short(xs[i])}
          </text>
        ))}
        {series.map((s, si) => {
          const pts = s.points.filter((p) => p.y != null).map((p) => ({ x: px(xi.get(p.x)!), y: py(p.y!) }));
          if (pts.length === 0) return null;
          if (s.dots) {
            return pts.map((p, i) => <circle key={`${si}-${i}`} cx={p.x} cy={p.y} r={2.4} fill={s.color} opacity={0.7} />);
          }
          const d = smooth(pts);
          const last = pts[pts.length - 1];
          return (
            <g key={si}>
              {s === fillSeries && pts.length > 1 && (
                <path d={`${d} L${last.x.toFixed(1)},${height - padB} L${pts[0].x.toFixed(1)},${height - padB} Z`} fill={`url(#${id}-fill)`} />
              )}
              <path d={d} fill="none" stroke={s.color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? "5 5" : undefined} />
              <circle cx={last.x} cy={last.y} r={7} fill={s.color} opacity={0.18} />
              <circle cx={last.x} cy={last.y} r={3.4} fill={s.color} stroke="#111216" strokeWidth={1.5} />
            </g>
          );
        })}
        {hover != null && <line x1={px(hover)} x2={px(hover)} y1={padT} y2={height - padB} stroke="rgb(255 255 255 / 0.28)" strokeDasharray="2 4" />}
      </svg>
      <div className="mt-2 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {hover != null && <span className="font-medium text-fg">{short(xs[hover])}</span>}
        {series.map((s) => {
          const v = hover != null ? s.points.find((p) => p.x === xs[hover])?.y : undefined;
          return (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.name}
              {v != null && (
                <span className="num font-medium text-fg">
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
  const [wrap, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  if (data.length === 0)
    return (
      <div ref={wrap} className="grid h-28 place-items-center rounded-2xl bg-white/3 text-[13px] text-faint">
        No data yet
      </div>
    );
  const max = Math.max(...data.map((d) => d.y), refLine ?? 0, 1) * 1.12;
  const padL = 6,
    padR = 44,
    padT = 10,
    padB = 24;
  const bw = (W - padL - padR) / data.length;
  const py = (y: number) => padT + (1 - y / max) * (height - padT - padB);
  const labelEvery = Math.ceil(data.length / 5);
  return (
    <div ref={wrap}>
      <svg viewBox={`0 0 ${W} ${height}`} width="100%" height={height} className="block select-none" role="img" aria-label="Bar chart" onPointerLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((t) => {
          const v = max * t * 0.89;
          return (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={py(v)} y2={py(v)} stroke={GRID} />
              <text x={W - padR + 8} y={py(v) + 4} fontSize="11" fill={AXIS} style={{ fontVariantNumeric: "tabular-nums" }}>
                {Math.round(v).toLocaleString("en-AU")}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => (
          <g key={i} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
            <rect x={padL + i * bw} y={padT} width={bw} height={height - padT - padB} fill="transparent" />
            <rect
              x={padL + i * bw + bw * 0.2}
              y={py(d.y)}
              width={bw * 0.6}
              height={Math.max(0, height - padB - py(d.y))}
              rx={Math.min(4, bw * 0.3)}
              fill={color}
              opacity={hover == null ? 0.85 : hover === i ? 1 : 0.35}
              style={{ transition: "opacity 120ms" }}
            />
            {i % labelEvery === 0 && (
              <text x={padL + i * bw + bw / 2} y={height - 5} textAnchor="middle" fontSize="11" fill={AXIS}>
                {short(d.x)}
              </text>
            )}
          </g>
        ))}
        {refLine != null && <line x1={padL} x2={W - padR} y1={py(refLine)} y2={py(refLine)} stroke="rgb(255 255 255 / 0.5)" strokeDasharray="3 5" />}
      </svg>
      <div className="mt-2 min-h-5 text-xs text-muted">
        {hover != null && (
          <>
            <span className="font-medium text-fg">{short(data[hover].x)}</span>{" "}
            <span className="num">
              {Math.round(data[hover].y).toLocaleString("en-AU")}
              {unit}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
