import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Dumbbell, FileUp, Moon, Watch } from "lucide-react";
import { BarChart, LineChart } from "@/components/charts";
import { ManualMetrics } from "@/components/wearables/ManualMetrics";
import { Badge, Figure, PageHeader, Ring } from "@/components/ui";
import { db } from "@/lib/db";
import { TZ, addDays, fmtDay, isDay, rangeDays, relativeDay, today } from "@/lib/dates";
import { METRIC_INFO, fmtSleep, getDailyMetrics } from "@/lib/wearables/read";
import { readiness } from "@/lib/wearables/readiness";
import { listProviders } from "@/lib/wearables/registry";
import { ImportFlow } from "./ImportFlow";
import { ShortcutSetup } from "./ShortcutSetup";
import { ConnectButton, SyncNowButton } from "./ProviderControls";

export const metadata = { title: "Devices" };

const STATUS: Record<string, { label: string; tone: "accent" | "neutral" | "cool" }> = {
  connected: { label: "Connected", tone: "accent" },
  disconnected: { label: "Not connected", tone: "neutral" },
  waiting: { label: "Waiting on API access", tone: "cool" },
};

const fmtWhen = (d: Date) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);

export default async function DevicesPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const sp = await searchParams;
  const now = today();
  const date = isDay(sp.date) && sp.date <= now ? sp.date : now;
  const adapters = listProviders();
  const [shortcut, lastShortcut, rows, metrics, workouts] = await Promise.all([
    db.userSettings.findUnique({ where: { id: 1 }, select: { ingestTokenHash: true } }),
    db.wearableRawImport.findFirst({ where: { OR: [{ fileName: { in: ["iPhone Shortcut", "Health Auto Export"] } }, { fileName: { startsWith: "Sync to Ember" } }] }, orderBy: { id: "desc" }, select: { createdAt: true } }),
    db.wearableProvider.findMany(),
    getDailyMetrics(addDays(date, -29), date),
    db.importedWorkout.findMany({ orderBy: { startAt: "desc" }, take: 6 }),
  ]);
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const day = metrics.get(date);
  const history = rangeDays(addDays(date, -28), addDays(date, -1))
    .map((d) => metrics.get(d))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));
  const score = readiness(day, history);
  const dates = rangeDays(addDays(date, -29), date).filter((d) => metrics.has(d));
  const points = (metric: string, map: (v: number) => number = (v) => v) => dates.map((d) => ({ x: d, y: metrics.get(d)![metric] != null ? map(metrics.get(d)![metric]) : null }));
  const has = (metric: string) => dates.some((d) => metrics.get(d)![metric] != null);
  const tiles: [label: string, value: string, unit?: string][] = [
    ["Sleep", day?.sleepMinutes != null ? fmtSleep(day.sleepMinutes) : "–"],
    ["HRV", day?.hrv != null ? String(Math.round(day.hrv)) : "–", day?.hrv != null ? "ms" : undefined],
    ["Resting HR", day?.restingHr != null ? String(Math.round(day.restingHr)) : "–", day?.restingHr != null ? "bpm" : undefined],
    ["SpO₂", day?.spo2 != null ? day.spo2.toFixed(1) : "–", day?.spo2 != null ? "%" : undefined],
    ["Skin temp", day?.skinTemp != null ? day.skinTemp.toFixed(1) : "–", day?.skinTemp != null ? "°C" : undefined],
    ["Steps", day?.steps != null ? Math.round(day.steps).toLocaleString("en-AU") : "–"],
  ];
  const providerNames = Object.fromEntries(adapters.map((a) => [a.id, a.name]));
  const metricLabels = Object.fromEntries(Object.entries(METRIC_INFO).map(([k, v]) => [k, v.label]));
  const label = "flex items-center gap-1.5 text-[13px] font-semibold";
  const disclosure = "flex h-11 cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium text-muted transition hover:text-fg [&::-webkit-details-marker]:hidden";

  return (
    <>
      <PageHeader title="Devices" subtitle="Recovery, imports and connections." actions={<SyncNowButton />} />

      <div className="grid grid-cols-1 gap-3 sm:gap-4 [&>*]:min-w-0">
        {/* Recovery for one day */}
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className={label} style={{ color: "var(--color-sleep)" }}>
              <Moon size={15} aria-hidden /> Recovery
            </h2>
            <div className="-mr-2 flex items-center">
              <Link href={`/devices?date=${addDays(date, -1)}`} aria-label="Previous day" className="grid h-11 w-9 place-items-center rounded-full text-muted transition hover:bg-white/8 hover:text-fg">
                <ChevronLeft size={19} />
              </Link>
              <span className="min-w-[5.5rem] text-center text-[14px] font-medium">{relativeDay(date)}</span>
              {date < now ? (
                <Link href={`/devices?date=${addDays(date, 1)}`} aria-label="Next day" className="grid h-11 w-9 place-items-center rounded-full text-muted transition hover:bg-white/8 hover:text-fg">
                  <ChevronRight size={19} />
                </Link>
              ) : (
                <span className="w-9" />
              )}
            </div>
          </div>

          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-10">
            <div className="flex items-center gap-5">
              <Ring value={score?.score ?? 0} max={100} size={124} stroke={12} from="#7d7aff" to="#b3b1ff">
                <div>
                  <div className="num text-[34px] font-semibold leading-none">{score ? score.score : "–"}</div>
                  <div className="mt-1.5 text-[12px] font-medium text-muted">Readiness</div>
                </div>
              </Ring>
              {score && (
                <dl className="space-y-1.5 text-[13px] sm:hidden">
                  {score.parts.map((p) => (
                    <div key={p.key} className="flex items-baseline gap-2">
                      <dd className="num w-7 text-right text-[15px] font-semibold">{p.score}</dd>
                      <dt className="text-muted">{p.label}</dt>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            <dl className="grid flex-1 grid-cols-3 gap-x-4 gap-y-5">
              {tiles.map(([name, value, unit]) => (
                <div key={name} className="min-w-0">
                  <dd className="whitespace-nowrap">
                    <Figure value={value} unit={unit} size="sm" />
                  </dd>
                  <dt className="mt-1.5 truncate text-[12px] text-faint">{name}</dt>
                </div>
              ))}
            </dl>
          </div>
          <p className="mt-5 text-[12px] leading-snug text-faint">
            {score
              ? `Readiness is the average of ${score.parts.map((p) => `${p.label} ${p.score}`).join(", ")}. Sleep is scored against 8 hours, the rest against your own 28-day baseline.`
              : "Readiness appears once this day has sleep, HRV or resting HR. It averages sleep against 8 hours with HRV and resting HR against your own 28-day baseline."}
          </p>
          <details className="group mt-3 border-t border-line">
            <summary className={disclosure}>
              Enter by hand for {fmtDay(date)}
              <ChevronDown size={15} aria-hidden className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="pb-1 pt-1">
              <ManualMetrics key={date} date={date} values={day ?? {}} />
            </div>
          </details>
        </section>

        {dates.length > 1 && (has("sleepMinutes") || has("hrv") || has("restingHr")) && (
          <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
            {has("sleepMinutes") && (
              <section className="card p-5">
                <h2 className={`${label} mb-3`} style={{ color: "var(--color-sleep)" }}>
                  Sleep, last 30 days
                </h2>
                {[260, 170].map((h, i) => (
                  <div key={h} className={i === 0 ? "sm:hidden" : "hidden sm:block"}>
                    <BarChart unit=" h" color="#7d7aff" height={h} data={dates.filter((d) => metrics.get(d)!.sleepMinutes != null).map((d) => ({ x: d, y: Math.round((metrics.get(d)!.sleepMinutes / 60) * 10) / 10 }))} />
                  </div>
                ))}
              </section>
            )}
            {(has("hrv") || has("restingHr")) && (
              <section className="card p-5">
                <h2 className={`${label} mb-3`} style={{ color: "var(--color-heart)" }}>
                  HRV and resting HR, last 30 days
                </h2>
                {[260, 170].map((h, i) => (
                  <div key={h} className={i === 0 ? "sm:hidden" : "hidden sm:block"}>
                    <LineChart
                      digits={0}
                      height={h}
                      series={[
                        ...(has("hrv") ? [{ name: "HRV (ms)", color: "#ff6482", points: points("hrv") }] : []),
                        ...(has("restingHr") ? [{ name: "Resting HR (bpm)", color: "rgb(235 235 245 / 0.5)", points: points("restingHr") }] : []),
                      ]}
                    />
                  </div>
                ))}
              </section>
            )}
          </div>
        )}

        <ShortcutSetup
          connected={Boolean(shortcut?.ingestTokenHash)}
          lastSync={lastShortcut ? new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(lastShortcut.createdAt) : null}
        />

        {/* Import */}
        <section className="card p-5">
          <h2 className={`${label} mb-4 text-accent-soft`}>
            <FileUp size={15} aria-hidden /> Import a file
          </h2>
          <ImportFlow today={now} providerNames={providerNames} metricLabels={metricLabels} />
        </section>

        {/* Connections */}
        <section aria-labelledby="connected-heading" className="card overflow-hidden">
          <h2 id="connected-heading" className={`${label} px-5 pb-1 pt-5 text-muted`}>
            <Watch size={15} aria-hidden /> Connected devices
          </h2>
          <ul>
            {adapters.map((a, i) => {
              const row = rowById.get(a.id);
              const status = row?.status ?? "disconnected";
              const s = a.api.state === "not_configured" && status !== "connected" ? { label: "Not set up", tone: "neutral" as const } : (STATUS[status] ?? STATUS.disconnected);
              const connectable = a.kind !== "manual" && a.api.state !== "waiting" && a.api.state !== "not_configured";
              const reason = connectable
                ? undefined
                : a.api.state === "waiting"
                  ? "Live connection is off until Luna opens API access. File import works now."
                  : "Not set up. Only needed if you get Spike access.";
              const route = a.kind === "manual" ? "Typed in by hand" : a.fileImport ? "File import" : "API";
              return (
                <li key={a.id} className="px-5">
                  <div className={i > 0 ? "border-t border-line" : undefined}>
                    <div className="flex items-center gap-3 pt-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h3 className="text-[15px] font-semibold">{a.api.state === "waiting" ? a.api.note : a.name}</h3>
                          <Badge tone={s.tone}>{s.label}</Badge>
                        </div>
                      </div>
                      {a.kind !== "manual" && <ConnectButton id={a.id} connected={status === "connected"} disabledReason={reason} />}
                    </div>
                    <details className="group">
                      <summary className={disclosure}>
                        <span className="min-w-0 truncate">
                          {route}
                          {a.kind !== "manual" && ` · ${row?.lastSyncAt ? `last sync ${fmtWhen(row.lastSyncAt)}` : "never synced"}`}
                        </span>
                        <ChevronDown size={15} aria-hidden className="shrink-0 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="pb-4 text-[13px] leading-snug text-muted">
                        <p>{a.description}</p>
                        {a.kind !== "manual" && a.api.state !== "live" && a.api.state !== "waiting" && <p className="mt-1.5">{a.api.note}.</p>}
                        {reason && a.kind !== "manual" && <p className="mt-1.5">{reason}</p>}
                        {row?.lastSyncStatus && <p className="mt-1.5">Last result: {row.lastSyncStatus}</p>}
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {a.listMetrics().map((m) => (
                            <Badge key={m}>{METRIC_INFO[m]?.label ?? m}</Badge>
                          ))}
                        </div>
                      </div>
                    </details>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {workouts.length > 0 && (
          <section className="card overflow-hidden">
            <h2 className={`${label} px-5 pb-2 pt-5`} style={{ color: "var(--color-carbs)" }}>
              <Dumbbell size={15} aria-hidden /> Recently imported workouts
            </h2>
            <ul>
              {workouts.map((w, i) => (
                <li key={w.id} className="px-5">
                  <div className={`flex min-h-[52px] items-center justify-between gap-3 py-2.5 ${i > 0 ? "border-t border-line" : ""}`}>
                    <div className="min-w-0">
                      <div className="truncate text-[15px]">{w.type}</div>
                      <div className="truncate text-[12px] text-faint">
                        {fmtDay(w.date)} · from {providerNames[w.provider] ?? w.provider}
                      </div>
                    </div>
                    <div className="num whitespace-nowrap text-right text-[13px] text-muted">
                      {Math.round(w.durationMinutes)} min{w.calories != null && ` · ${Math.round(w.calories)} kcal`}
                      {w.avgHr != null && <span className="hidden sm:inline"> · {Math.round(w.avgHr)} bpm</span>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="px-1 text-[12px] text-faint">API keys and tokens only ever live in server-side environment variables. Nothing secret is sent to the browser.</p>
      </div>
    </>
  );
}
