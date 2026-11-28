import { Dumbbell } from "lucide-react";
import { Badge } from "@/components/ui";
import { getMuscleLevels } from "@/lib/muscle-data";
import { MUSCLE_KEYS, MUSCLE_LABEL } from "@/lib/muscles";
import { MuscleMap } from "./MuscleMap";

const sets = (n: number) => String(Math.round(n * 10) / 10);

/** Body map of what I have trained lately. The more sets a muscle gets, the brighter it glows. */
export async function MuscleMapCard({ days = 7 }: { days?: number }) {
  const { levels, load, totalSets } = await getMuscleLevels(days);
  const ranked = [...MUSCLE_KEYS].sort((a, b) => load[b] - load[a]);
  const most = ranked.filter((k) => load[k] > 0).slice(0, 3);
  const least = [...ranked].reverse().slice(0, 3);
  const empty = totalSets === 0;

  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: "var(--color-protein)" }}>
          <Dumbbell size={15} aria-hidden /> Muscles trained
        </h2>
        <Badge>Last {days} days</Badge>
      </div>

      <div className="grid items-center gap-5 sm:grid-cols-[minmax(0,22rem)_minmax(0,13rem)] sm:justify-center sm:gap-10">
        <div>
          <MuscleMap levels={levels} sets={load} className="mx-auto w-full max-w-[22rem]" />
          <div className="mx-auto mt-3 flex max-w-[14rem] items-center gap-2.5 text-[12px] text-faint">
            <span>Rest</span>
            <span aria-hidden className="h-1.5 flex-1 rounded-full" style={{ background: "linear-gradient(90deg, #23252b, #1e3a52 12%, #287eb2 50%, #64d2ff)" }} />
            <span>Trained</span>
          </div>
        </div>

        {empty ? (
          <p className="text-center text-[14px] text-muted sm:text-left">Log a workout and your muscles light up here.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-1 sm:gap-5">
            {(
              [
                ["Most trained", most],
                ["Least trained", least],
              ] as const
            ).map(([label, keys]) => (
              <div key={label} className="min-w-0">
                <div className="mb-1 text-[12px] font-semibold text-faint">{label}</div>
                <ul>
                  {keys.map((k) => (
                    <li key={k} className="flex h-8 items-center justify-between gap-2 text-[14px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: load[k] > 0 ? "#64d2ff" : "#3a3d45", opacity: load[k] > 0 ? 0.35 + 0.65 * levels[k] : 1 }} />
                        <span className="truncate">{MUSCLE_LABEL[k]}</span>
                      </span>
                      <span className="num text-muted">
                        {sets(load[k])}
                        <span className="ml-1 font-sans text-[12px] text-faint">sets</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
