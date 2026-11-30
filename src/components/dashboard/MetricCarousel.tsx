"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { Footprints, HeartPulse, Moon, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui";

export type Metric = {
  id: "hrv" | "rhr" | "sleep" | "steps";
  label: string;
  value: string;
  unit?: string;
  /** "r g b" */
  tint: string;
  /** Readings oldest first, null where a day has none. */
  series: (number | null)[];
  caption: string;
  href: string;
  /** Beats per minute: the icon pulses at this rate (resting heart rate only). */
  bpm?: number | null;
};

const ICON: Record<Metric["id"], LucideIcon> = { hrv: HeartPulse, rhr: HeartPulse, sleep: Moon, steps: Footprints };

/** Small line through the days that have a reading. Needs two to draw. */
function Spark({ series, tint }: { series: (number | null)[]; tint: string }) {
  const pts = series.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v != null);
  if (pts.length < 2) {
    return <div className="grid h-14 place-items-center rounded-xl bg-black/20 text-[12px] text-muted">{pts.length === 1 ? "One day so far" : "No data yet"}</div>;
  }
  const W = 240;
  const H = 56;
  const lo = Math.min(...pts.map((p) => p.v));
  const hi = Math.max(...pts.map((p) => p.v));
  const span = hi - lo || 1;
  const x0 = pts[0].i;
  const xs = pts[pts.length - 1].i - x0 || 1;
  const xy = pts.map((p) => [((p.i - x0) / xs) * (W - 8) + 4, H - 6 - ((p.v - lo) / span) * (H - 14)] as const);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-14 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={`${d} L${lx.toFixed(1)},${H} L${xy[0][0].toFixed(1)},${H} Z`} fill={`rgb(${tint} / 0.14)`} />
      <path d={d} fill="none" stroke={`rgb(${tint})`} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lx} cy={ly} r={3} fill={`rgb(${tint})`} />
    </svg>
  );
}

function Card({ metric, index, scrollX, step, flat }: { metric: Metric; index: number; scrollX: MotionValue<number>; step: number; flat: boolean }) {
  // How far this card is from the centre of the row, in cards: 0 = centred.
  const offset = useTransform(scrollX, (x) => (step > 0 ? x / step - index : 0));
  const rotateY = useTransform(offset, [-1, 0, 1], [16, 0, -16], { clamp: true });
  const scale = useTransform(offset, [-1, 0, 1], [0.92, 1, 0.92], { clamp: true });
  const opacity = useTransform(offset, [-1, 0, 1], [0.6, 1, 0.6], { clamp: true });
  const Icon = ICON[metric.id];
  return (
    <motion.li data-card className="w-[calc(100%-0.625rem)] shrink-0 snap-center" style={flat ? undefined : { rotateY, scale, opacity, transformPerspective: 900 }}>
      <Link href={metric.href} className="tile-tint block p-3.5" style={{ "--tint": metric.tint } as React.CSSProperties}>
        <div className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: `rgb(${metric.tint})` }}>
          <Icon size={14} aria-hidden className={metric.bpm ? "beat" : undefined} style={metric.bpm ? ({ "--beat": `${(60 / metric.bpm).toFixed(2)}s` } as React.CSSProperties) : undefined} />
          {metric.label}
        </div>
        <div className="num mb-2 mt-1.5 whitespace-nowrap text-[28px] font-semibold leading-none">
          {metric.value}
          {metric.unit && <span className="font-sans text-[13px] font-medium tracking-normal text-muted">{` ${metric.unit}`}</span>}
        </div>
        <Spark series={metric.series} tint={metric.tint} />
        <div className="mt-2 truncate text-[12px] text-muted">{metric.caption}</div>
      </Link>
    </motion.li>
  );
}

/**
 * Health metrics as a row to swipe through on a phone. The swipe is the
 * browser's own (so it scrolls and flicks like everything else); the cards
 * either side turn and shrink a little as they leave the centre. Each card is
 * sized so the next one shows 14px of its edge: no more than its own padding,
 * which means an edge of card and never a sliced line of text.
 */
export function MetricCarousel({ metrics, className }: { metrics: Metric[]; className?: string }) {
  const ref = useRef<HTMLUListElement>(null);
  const reduce = useReducedMotion();
  const { scrollX } = useScroll({ container: ref });
  const [step, setStep] = useState(0);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const cards = el.querySelectorAll<HTMLElement>("[data-card]");
      if (cards.length > 1) setStep(cards[1].offsetLeft - cards[0].offsetLeft);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => scrollX.on("change", (x) => step > 0 && setActive(Math.round(x / step))), [scrollX, step]);

  return (
    <div className={className}>
      <ul ref={ref} aria-label="Health metrics" className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {metrics.map((m, i) => (
          <Card key={m.id} metric={m} index={i} scrollX={scrollX} step={step} flat={Boolean(reduce)} />
        ))}
      </ul>
      <div className="mt-2.5 flex justify-center gap-1.5" aria-hidden>
        {metrics.map((m, i) => (
          <span key={m.id} className={cx("h-1.5 rounded-full transition-all duration-200", i === active ? "w-4 bg-fg/80" : "w-1.5 bg-white/20")} />
        ))}
      </div>
    </div>
  );
}
