import { Flame, Scale } from "lucide-react";
import { Ring, cx } from "@/components/ui";
import { fmtKj } from "@/lib/energy";

export type WeekDay = { date: string; letter: string; isToday: boolean; future: boolean };

/** One glass tile with a Mon to Sun bar chart. A day without a value shows a stub, never a guess. */
function BarTile({
  title,
  icon,
  tint,
  count,
  days,
  values,
  min,
  max,
  line,
  latest,
}: {
  title: string;
  icon: React.ReactNode;
  tint: string;
  count: number;
  days: WeekDay[];
  values: (number | null)[];
  min: number;
  max: number;
  /** Optional reference value drawn as a dashed line (e.g. the energy target). */
  line?: number;
  latest: string;
}) {
  const span = Math.max(1e-6, max - min);
  const at = (v: number) => Math.min(100, Math.max(0, ((v - min) / span) * 100));
  return (
    <section className="tile-tint min-w-0 p-3.5" style={{ "--tint": tint } as React.CSSProperties}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-1.5 text-[12px] font-semibold" style={{ color: `rgb(${tint})` }}>
          {icon}
          <span className="truncate">{title}</span>
        </h3>
        <span className="num shrink-0 text-[12px] font-semibold text-muted">{count}/7</span>
      </div>
      <div className="num mt-1 truncate text-[17px] font-semibold leading-tight">{latest}</div>
      <div className="relative mt-2.5 flex h-14 items-end gap-1.5" role="img" aria-label={`${title}: ${count} of 7 days this week`}>
        {line != null && line > min && line < max && <div aria-hidden className="absolute inset-x-0 border-t border-dashed border-white/35" style={{ bottom: `${at(line)}%` }} />}
        {days.map((d, i) => {
          const v = values[i];
          return (
            <div key={d.date} className="flex h-full min-w-0 flex-1 items-end">
              <div
                className={cx("w-full rounded-[4px]", v == null && "bg-white/10")}
                style={v == null ? { height: 3 } : { height: `${Math.max(8, at(v))}%`, background: `rgb(${tint} / ${d.isToday ? 1 : 0.62})` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {days.map((d) => (
          <span key={d.date} className={cx("min-w-0 flex-1 text-center text-[10px] font-semibold", d.isToday ? "text-fg" : "text-faint")}>
            {d.letter}
          </span>
        ))}
      </div>
    </section>
  );
}

/** This week's weigh-ins and food logged as two small bar charts. */
export function WeekBars({ days, weights, kcals, target }: { days: WeekDay[]; weights: (number | null)[]; kcals: (number | null)[]; target: number }) {
  const w = weights.filter((v): v is number => v != null);
  const k = kcals.filter((v): v is number => v != null);
  const lastW = w[w.length - 1];
  const avgK = k.length ? k.reduce((a, b) => a + b, 0) / k.length : null;
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4">
      <BarTile
        title="Weigh-ins"
        icon={<Scale size={13} aria-hidden />}
        tint="100 210 255"
        count={w.length}
        days={days}
        values={weights}
        min={w.length ? Math.min(...w) - 0.8 : 0}
        max={w.length ? Math.max(...w) + 0.2 : 1}
        latest={lastW != null ? `${lastW.toFixed(1)} kg` : "No data yet"}
      />
      <BarTile
        title="Food logged"
        icon={<Flame size={13} aria-hidden />}
        tint="255 159 10"
        count={k.length}
        days={days}
        values={kcals}
        min={0}
        max={Math.max(target * 1.1, ...k, 1)}
        line={target}
        latest={avgK != null ? `${fmtKj(avgK)} kJ avg` : "No data yet"}
      />
    </div>
  );
}

export type Goal = { label: string; value: number; max: number; text: string; color: [string, string]; sub?: string };

/** Progress circles for the week's targets, in the same ring language as Readiness. */
export function GoalRings({ goals }: { goals: Goal[] }) {
  return (
    <ul className="card grid gap-1 px-2 py-4 sm:px-4" style={{ gridTemplateColumns: `repeat(${goals.length}, minmax(0, 1fr))` }}>
      {goals.map((g) => (
        <li key={g.label} className="flex min-w-0 flex-col items-center text-center">
          <Ring value={g.value} max={g.max} size={62} stroke={6} from={g.color[0]} to={g.color[1]}>
            <span className="num text-[14px] font-semibold leading-none">{g.text}</span>
          </Ring>
          <span className="mt-2 w-full truncate text-[12px] font-medium text-muted">{g.label}</span>
          {g.sub && <span className="num w-full truncate text-[11px] text-faint">{g.sub}</span>}
        </li>
      ))}
    </ul>
  );
}
