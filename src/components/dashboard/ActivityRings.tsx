import { Footprints } from "lucide-react";
import { fmt } from "@/components/ui";

export type ActivityRing = { label: string; value: number; max: number; color: string; display: string };

/** Concentric activity rings. Each ring fills towards my own usual, never an invented goal. */
function Rings({ rings, size = 116, stroke = 11, gap = 3 }: { rings: ActivityRing[]; size?: number; stroke?: number; gap?: number }) {
  return (
    <svg width={size} height={size} className="shrink-0 -rotate-90" role="img" aria-label={rings.map((r) => `${r.label} ${r.display}`).join(", ")}>
      {rings.map((ring, i) => {
        const r = (size - stroke) / 2 - i * (stroke + gap);
        const c = 2 * Math.PI * r;
        const pct = ring.max > 0 ? Math.min(1, Math.max(0, ring.value / ring.max)) : 0;
        return (
          <g key={ring.label}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ring.color} strokeOpacity={0.16} strokeWidth={stroke} />
            {pct > 0 && (
              <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ring.color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ filter: `drop-shadow(0 0 4px ${ring.color}66)` }} />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Steps as activity rings, from device step data. Without step data it stays
 * the plain "needs step data" state: nothing is estimated.
 */
export function ActivityCard({
  steps,
  stepsLabel,
  usual,
  recentAvg,
  kcal,
  activeKcal,
  activeUsual,
}: {
  steps: number | null;
  stepsLabel: string;
  usual: number | null;
  recentAvg: number | null;
  /** Expenditure adjustment from steps, already worked out elsewhere. */
  kcal: number | null;
  activeKcal: number | null;
  activeUsual: number | null;
}) {
  const head = (
    <h3 className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-accent-soft">
      <Footprints size={15} aria-hidden /> Activity
    </h3>
  );
  if (steps == null && recentAvg == null) {
    return (
      <section className="card flex h-full flex-col p-4 sm:p-5">
        {head}
        <div className="grid flex-1 place-items-center rounded-2xl bg-white/3 px-4 py-7 text-center text-[13px] text-faint">Needs step data from a device</div>
      </section>
    );
  }
  const rings: ActivityRing[] = [];
  if (steps != null) rings.push({ label: stepsLabel, value: steps, max: usual ?? 0, color: "#ff9f0a", display: fmt(steps) });
  if (recentAvg != null) rings.push({ label: "3-day average", value: recentAvg, max: usual ?? 0, color: "#30d158", display: fmt(recentAvg) });
  if (activeKcal != null) rings.push({ label: "Active energy", value: activeKcal, max: activeUsual ?? 0, color: "#64d2ff", display: `${fmt(activeKcal)} kcal` });
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;

  return (
    <section className="card flex h-full flex-col p-4 sm:p-5">
      {head}
      <div className="flex flex-1 items-center gap-4">
        <Rings rings={rings} />
        <dl className="min-w-0 flex-1 space-y-2">
          {rings.map((r) => (
            <div key={r.label} className="flex items-baseline justify-between gap-2">
              <dt className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted">
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} />
                <span className="truncate">{r.label}</span>
              </dt>
              <dd className="num shrink-0 text-[15px] font-semibold">{r.display}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="mt-3 truncate border-t border-line pt-3 text-[12px] text-faint">
        {usual != null ? `Rings fill at your usual ${fmt(usual)} steps` : "Rings fill once there is a week of steps"}
        {kcal != null ? ` · ${signed(kcal)} kcal vs usual` : ""}
      </p>
    </section>
  );
}
