"use client";

import { useState, useSyncExternalStore } from "react";
import { BedDouble, HeartPulse, Moon, MoonStar, Sunrise, Wind } from "lucide-react";
import { Segmented } from "@/components/client";
import { cx } from "@/components/ui";

export type Night = { date: string; total: number | null; deep: number | null; rem: number | null };

type Range = "day" | "week" | "month";
type View = "stages" | "schedule";

const DEEP = "#7d7aff";
const LIGHT = "#64d2ff";
const REM = "#bf5af2";
const PLAIN = "rgb(125 122 255 / 0.55)";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const dur = (m: number) => `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, "0")}m`;

/** Deep, light and REM minutes for a night, or null when the device did not send stages. */
function stages(n: Night) {
  if (n.total == null || n.deep == null || n.rem == null) return null;
  const light = Math.max(0, n.total - n.deep - n.rem);
  return { deep: n.deep, light, rem: n.rem };
}

// The schedule is a preference kept on this device (no account-wide setting exists for it).
type Schedule = { bed: string; wind: number };
const KEY = "ember_sleep_schedule";
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const readRaw = () => (typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null);
const parse = (raw: string | null): Schedule | null => {
  try {
    const v = raw ? JSON.parse(raw) : null;
    return v && /^\d{2}:\d{2}$/.test(v.bed) && Number.isFinite(v.wind) ? { bed: v.bed, wind: v.wind } : null;
  } catch {
    return null;
  }
};
const shift = (hhmm: string, minutes: number) => {
  const [h, m] = hhmm.split(":").map(Number);
  const t = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.round(t % 60)).padStart(2, "0")}`;
};
const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

/**
 * Sleep and recovery: last night's totals as tiles, the deep / light / REM
 * breakdown by day, week or month, and a bedtime schedule.
 */
export function SleepCard({ nights, hrv, restingHr, lastNight }: { nights: Night[]; hrv: number | null; restingHr: number | null; lastNight: boolean }) {
  const [view, setView] = useState<View>("stages");
  const [range, setRange] = useState<Range>("day");
  const [pick, setPick] = useState<string | null>(null);

  const slept = nights.filter((n) => n.total != null);
  const latest = slept[slept.length - 1] ?? null;
  const span = range === "week" ? nights.slice(-7) : nights.slice(-30);
  const spanSlept = span.filter((n) => n.total != null);
  const avg = spanSlept.length ? spanSlept.reduce((a, n) => a + (n.total as number), 0) / spanSlept.length : null;
  const avgAll = slept.length ? slept.slice(-7).reduce((a, n) => a + (n.total as number), 0) / slept.slice(-7).length : null;
  const picked = (pick && span.find((n) => n.date === pick && n.total != null)) || null;
  const focus = range === "day" ? latest : picked;
  const focusStages = focus ? stages(focus) : null;
  const anyStages = (range === "day" ? (latest ? [latest] : []) : spanSlept).some((n) => stages(n));

  // Average stage split across the range, used when no single night is picked.
  const withStages = spanSlept.map(stages).filter((x): x is NonNullable<typeof x> => x != null);
  const mean = (k: "deep" | "light" | "rem") => withStages.reduce((a, x) => a + x[k], 0) / withStages.length;
  const avgStages = withStages.length ? { deep: mean("deep"), light: mean("light"), rem: mean("rem") } : null;
  const split = range === "day" ? focusStages : (focusStages ?? (picked ? null : avgStages));
  const splitTotal = split ? split.deep + split.light + split.rem : 0;
  const headline = range === "day" ? latest?.total : picked ? picked.total : avg;
  const max = Math.max(1, ...span.map((n) => n.total ?? 0));

  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.min(span.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * span.length)));
    setPick(span[i]?.date ?? null);
  };

  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-sleep">
          <Moon size={15} aria-hidden /> Sleep
        </h3>
        <Segmented
          label="Sleep view"
          value={view}
          onChange={setView}
          options={[
            { value: "stages", label: "Sleep" },
            { value: "schedule", label: "Schedule" },
          ]}
        />
      </div>

      {/* Totals: kept exactly as before, now as tinted tiles. */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ["Sleep", latest?.total != null ? dur(latest.total) : "–", undefined, "125 122 255", <Moon key="i" size={13} aria-hidden />],
            ["HRV", hrv != null ? String(Math.round(hrv)) : "–", hrv != null ? "ms" : undefined, "255 100 130", <HeartPulse key="i" size={13} aria-hidden />],
            ["Resting HR", restingHr != null ? String(Math.round(restingHr)) : "–", restingHr != null ? "bpm" : undefined, "255 100 130", <HeartPulse key="i" size={13} aria-hidden />],
          ] as const
        ).map(([label, value, unit, tint, icon]) => (
          <div key={label} className="tile-tint min-w-0 px-3 py-2.5" style={{ "--tint": tint } as React.CSSProperties}>
            <div className="flex items-center gap-1 truncate text-[11px] font-semibold" style={{ color: `rgb(${tint})` }}>
              {icon}
              <span className="truncate">{label}</span>
            </div>
            <div className="num mt-1 whitespace-nowrap text-[19px] font-semibold leading-none">
              {value}
              {unit && <span className="ml-0.5 font-sans text-[11px] font-medium tracking-normal text-muted">{unit}</span>}
            </div>
          </div>
        ))}
      </div>

      {view === "stages" ? (
        <div className="mt-4">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className={cx("text-[12px] font-medium", picked && range !== "day" ? "text-accent-soft" : "text-faint")}>
                {range === "day" ? (latest ? (lastNight ? "Last night" : short(latest.date)) : "Last night") : picked ? short(picked.date) : range === "week" ? "7-night average" : "30-night average"}
              </div>
              <div className="num text-[26px] font-semibold leading-none">{headline != null ? dur(headline) : "–"}</div>
            </div>
            <Segmented
              label="Range"
              value={range}
              onChange={(r) => {
                setRange(r);
                setPick(null);
              }}
              options={[
                { value: "day", label: "Day" },
                { value: "week", label: "Week" },
                { value: "month", label: "Month" },
              ]}
            />
          </div>

          {slept.length === 0 ? (
            <div className="grid h-24 place-items-center rounded-2xl bg-white/3 text-[13px] text-faint">No data yet</div>
          ) : range === "day" ? (
            // One night as a single bar split into its stages.
            <div className="flex h-5 w-full overflow-hidden rounded-full bg-white/8" role="img" aria-label="Sleep stages last night">
              {split ? (
                <>
                  <div style={{ width: `${(split.deep / splitTotal) * 100}%`, background: DEEP }} />
                  <div style={{ width: `${(split.light / splitTotal) * 100}%`, background: LIGHT }} />
                  <div style={{ width: `${(split.rem / splitTotal) * 100}%`, background: REM }} />
                </>
              ) : (
                <div className="w-full" style={{ background: PLAIN }} />
              )}
            </div>
          ) : (
            // One column a night. Drag across to read a night.
            <div
              className="scrub flex h-[104px] items-end gap-[3px]"
              onPointerDown={scrub}
              onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons > 0 || e.pressure > 0) && scrub(e)}
              onPointerLeave={(e) => e.pointerType === "mouse" && setPick(null)}
              role="img"
              aria-label={`Sleep over the last ${range === "week" ? "7" : "30"} nights. Drag across to read a night.`}
            >
              {span.map((n) => {
                const s = stages(n);
                const h = n.total != null ? Math.max(4, (n.total / max) * 100) : 0;
                const dim = pick != null && pick !== n.date;
                return (
                  <div key={n.date} className="flex h-full min-w-0 flex-1 items-end">
                    {n.total == null ? (
                      <div className="h-1 w-full rounded-full bg-white/8" />
                    ) : (
                      <div className={cx("flex w-full flex-col overflow-hidden rounded-[5px] transition-opacity", dim && "opacity-35")} style={{ height: `${h}%` }}>
                        {s ? (
                          <>
                            <div style={{ flex: s.rem, background: REM }} />
                            <div style={{ flex: s.light, background: LIGHT }} />
                            <div style={{ flex: s.deep, background: DEEP }} />
                          </>
                        ) : (
                          <div className="flex-1" style={{ background: PLAIN }} />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {range !== "day" && slept.length > 0 && (
            <div className="mt-1 flex justify-between text-[11px] text-faint">
              <span>{short(span[0].date)}</span>
              <span>{short(span[span.length - 1].date)}</span>
            </div>
          )}

          {slept.length > 0 &&
            (split ? (
              <dl className="mt-3 grid grid-cols-3 gap-3">
                {(
                  [
                    ["Deep", split.deep, DEEP],
                    ["Light", split.light, LIGHT],
                    ["REM", split.rem, REM],
                  ] as const
                ).map(([name, mins, color]) => (
                  <div key={name} className="min-w-0">
                    <dt className="flex items-center gap-1.5 text-[12px] text-muted">
                      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: color }} /> {name}
                    </dt>
                    <dd className="num mt-0.5 whitespace-nowrap text-[15px] font-semibold">
                      {dur(mins)}
                      <span className="ml-1 font-sans text-[12px] font-normal text-faint">{Math.round((mins / splitTotal) * 100)}%</span>
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-3 text-[12px] text-faint">{anyStages ? "No stage data for this night." : "No deep, light or REM data yet. It appears once your device sends sleep stages."}</p>
            ))}
        </div>
      ) : (
        <ScheduleView avgSleep={avgAll} />
      )}
    </section>
  );
}

function ScheduleView({ avgSleep }: { avgSleep: number | null }) {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const schedule = parse(raw);
  const save = (next: Schedule | null) => {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
    listeners.forEach((l) => l());
  };
  const wake = schedule && avgSleep != null ? shift(schedule.bed, Math.round(avgSleep)) : null;

  return (
    <div className="mt-4">
      {schedule ? (
        <ol className="grid grid-cols-3 gap-2">
          {(
            [
              ["Wind down", shift(schedule.bed, -schedule.wind), <Wind key="i" size={12} aria-hidden className="shrink-0" />, "100 210 255"],
              ["Bedtime", schedule.bed, <BedDouble key="i" size={12} aria-hidden className="shrink-0" />, "125 122 255"],
              ["Wake", wake, <Sunrise key="i" size={12} aria-hidden className="shrink-0" />, "255 159 10"],
            ] as const
          ).map(([name, at, icon, tint]) => (
            <li key={name} className="tile-tint min-w-0 px-2.5 py-2.5" style={{ "--tint": tint } as React.CSSProperties}>
              <div className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: `rgb(${tint})` }}>
                {icon}
                <span className="whitespace-nowrap">{name}</span>
              </div>
              <div className="num mt-1 whitespace-nowrap text-[17px] font-semibold leading-none">{at ? clock(at) : "–"}</div>
            </li>
          ))}
        </ol>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl bg-white/4 px-4 py-4">
          <MoonStar size={20} aria-hidden className="shrink-0 text-sleep" />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold">No bedtime set yet</p>
            <p className="text-[13px] text-muted">Pick one below to see when to start winding down.</p>
          </div>
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-muted">Bedtime</span>
          <input
            type="time"
            value={schedule?.bed ?? ""}
            onChange={(e) => (e.target.value ? save({ bed: e.target.value, wind: schedule?.wind ?? 45 }) : save(null))}
            className="num h-11 w-full rounded-xl bg-raised px-3.5 text-fg [color-scheme:dark] focus:outline-none focus:ring-1 focus:ring-accent/70"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-muted">Wind down</span>
          <select
            value={schedule?.wind ?? 45}
            disabled={!schedule}
            onChange={(e) => schedule && save({ ...schedule, wind: Number(e.target.value) })}
            className="select-chevron h-11 w-full appearance-none rounded-xl bg-raised px-3.5 pr-9 text-fg focus:outline-none focus:ring-1 focus:ring-accent/70 disabled:opacity-40"
          >
            {[15, 30, 45, 60, 90].map((m) => (
              <option key={m} value={m}>
                {m} min before
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-2.5 text-[12px] leading-snug text-faint">
        {schedule && wake && avgSleep != null ? `Wake time assumes your recent average of ${dur(avgSleep)}. ` : schedule ? "Wake time appears once there is sleep data. " : ""}
        Saved on this device only.
      </p>
    </div>
  );
}
