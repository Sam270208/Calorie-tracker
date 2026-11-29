import { getMuscleFreshness, getMuscleLevels } from "@/lib/muscle-data";
import { FADE_HALF_LIFE_DAYS, MUSCLE_KEYS, MUSCLE_LABEL, type MuscleKey } from "@/lib/muscles";
import { MuscleMap } from "./MuscleMap";

const sets = (n: number) => String(Math.round(n * 10) / 10);
const ago = (days: number | null) => (days == null ? "4+ weeks" : days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`);

/**
 * Body map of what I have trained.
 * `fade`: the live view. Training a muscle makes it bluer, and every day
 * without training it fades a little more.
 * Otherwise: plain set totals over the last `days`.
 */
export async function MuscleMapCard({ days = 7, fade = false }: { days?: number; fade?: boolean }) {
  const fresh = fade ? await getMuscleFreshness() : null;
  const total = fade ? null : await getMuscleLevels(days);
  const levels = (fresh ?? total)!.levels;
  const empty = (fresh ?? total)!.totalSets === 0;
  const ranked = [...MUSCLE_KEYS].sort((a, b) => levels[b] - levels[a]);
  const most = ranked.filter((k) => levels[k] > 0).slice(0, 3);
  const least = [...ranked].reverse().slice(0, 3);
  const value = (k: MuscleKey) =>
    fresh ? (
      <span className="num shrink-0 whitespace-nowrap text-muted">{ago(fresh.lastTrained[k])}</span>
    ) : (
      <span className="num text-muted">
        {sets(total!.load[k])}
        <span className="ml-1 font-sans text-[12px] text-faint">sets</span>
      </span>
    );

  return (
    <section className="card p-4 sm:p-5">
      <div className="grid items-center gap-5 sm:grid-cols-[minmax(0,22rem)_minmax(0,13rem)] sm:justify-center sm:gap-10">
        <div>
          <MuscleMap levels={levels} sets={total?.load} smooth={fade} className="mx-auto w-full max-w-[17rem] sm:max-w-[22rem]" />
          <div className="mx-auto mt-3 flex max-w-[14rem] items-center gap-2.5 text-[12px] text-faint">
            <span>{fade ? "Faded" : "Rest"}</span>
            <span aria-hidden className="h-1.5 flex-1 rounded-full" style={{ background: "linear-gradient(90deg, #23252b, #1e3a52 12%, #287eb2 50%, #64d2ff)" }} />
            <span>{fade ? "Fresh" : "Trained"}</span>
          </div>
        </div>

        {empty ? (
          <p className="text-center text-[14px] text-muted sm:text-left">Log a workout and your muscles light up here.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-1 sm:gap-5">
            {(
              [
                [fade ? "Freshest, last trained" : "Most trained", most],
                [fade ? "Most faded" : "Least trained", least],
              ] as const
            ).map(([label, keys]) => (
              <div key={label} className="min-w-0">
                <div className="mb-1 text-[12px] font-semibold text-faint">{label}</div>
                <ul>
                  {keys.map((k) => (
                    <li key={k} className="flex h-8 items-center justify-between gap-2 text-[14px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: levels[k] > 0 ? "#64d2ff" : "#3a3d45", opacity: levels[k] > 0 ? 0.35 + 0.65 * levels[k] : 1 }} />
                        <span className="truncate">{MUSCLE_LABEL[k]}</span>
                      </span>
                      {value(k)}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
      {fade && !empty && (
        <p className="mt-4 border-t border-line pt-3 text-[12px] leading-snug text-faint">
          Every set adds colour. Without training, a muscle loses half its colour every {FADE_HALF_LIFE_DAYS} days.
        </p>
      )}
    </section>
  );
}
