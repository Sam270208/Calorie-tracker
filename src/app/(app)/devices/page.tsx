import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BarChart, LineChart } from "@/components/charts";
import { ManualMetrics } from "@/components/wearables/ManualMetrics";
import { Badge, Card, PageHeader, Ring, btn } from "@/components/ui";
import { db } from "@/lib/db";
import { TZ, addDays, fmtDay, isDay, rangeDays, relativeDay, today } from "@/lib/dates";
import { METRIC_INFO, fmtSleep, getDailyMetrics } from "@/lib/wearables/read";
import { readiness } from "@/lib/wearables/readiness";
import { listProviders } from "@/lib/wearables/registry";
import { ImportFlow } from "./ImportFlow";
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
  const [rows, metrics, workouts] = await Promise.all([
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
  const tiles: [string, string][] = [
    ["Sleep", day?.sleepMinutes != null ? fmtSleep(day.sleepMinutes) : "–"],
    ["HRV", day?.hrv != null ? `${Math.round(day.hrv)} ms` : "–"],
    ["Resting HR", day?.restingHr != null ? `${Math.round(day.restingHr)} bpm` : "–"],
    ["SpO₂", day?.spo2 != null ? `${day.spo2.toFixed(1)}%` : "–"],
    ["Skin temp", day?.skinTemp != null ? `${day.skinTemp.toFixed(1)} °C` : "–"],
    ["Steps", day?.steps != null ? Math.round(day.steps).toLocaleString("en-AU") : "–"],
  ];
  const providerNames = Object.fromEntries(adapters.map((a) => [a.id, a.name]));
  const metricLabels = Object.fromEntries(Object.entries(METRIC_INFO).map(([k, v]) => [k, v.label]));

  return (
    <>
      <PageHeader title="Devices" subtitle="Wearable data, recovery and imports." actions={<SyncNowButton />} />

      <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0">
        <Card
          title="Recovery"
          action={
            <div className="flex items-center gap-1 text-sm">
              <Link href={`/devices?date=${addDays(date, -1)}`} aria-label="Previous day" className={btn({ variant: "ghost", size: "sm" }, "!px-2")}>
                <ChevronLeft size={18} />
              </Link>
              <span className="min-w-24 text-center">{relativeDay(date)}</span>
              {date < now ? (
                <Link href={`/devices?date=${addDays(date, 1)}`} aria-label="Next day" className={btn({ variant: "ghost", size: "sm" }, "!px-2")}>
                  <ChevronRight size={18} />
                </Link>
              ) : (
                <span className="w-[34px]" />
              )}
            </div>
          }
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <Ring value={score?.score ?? 0} max={100} size={116}>
                <div>
                  <div className="text-3xl font-semibold tabular-nums">{score ? score.score : "–"}</div>
                  <div className="text-[11px] text-muted">readiness</div>
                </div>
              </Ring>
              <div className="space-y-1 text-sm sm:hidden">
                {score?.parts.map((p) => (
                  <div key={p.key} className="text-muted">
                    {p.label} <span className="tabular-nums text-fg">{p.score}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="grid flex-1 grid-cols-3 gap-x-4 gap-y-3">
              {tiles.map(([label, value]) => (
                <div key={label}>
                  <div className="text-xs text-muted">{label}</div>
                  <div className="font-semibold tabular-nums">{value}</div>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-4 text-xs text-faint">
            {score
              ? `Readiness is a plain average of ${score.parts.map((p) => `${p.label} (${p.score}, ${p.detail})`).join(", ")}. Sleep is scored against 8 hours; HRV and resting HR against your own previous 28 days, where your average scores 70.`
              : "Readiness appears once there is sleep, HRV or resting HR data for this day. It is a plain average of sleep against 8 hours, and HRV and resting HR against your own previous 28 days."}
          </p>
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="mb-3 text-sm font-medium text-muted">Enter by hand for {fmtDay(date)}</h3>
            <ManualMetrics key={date} date={date} values={day ?? {}} />
          </div>
        </Card>

        {dates.length > 1 && (
          <div className="grid gap-4 lg:grid-cols-2">
            {has("sleepMinutes") && (
              <Card title="Sleep, last 30 days">
                <BarChart unit=" h" color="#a5b4fc" height={160} data={dates.filter((d) => metrics.get(d)!.sleepMinutes != null).map((d) => ({ x: d, y: Math.round((metrics.get(d)!.sleepMinutes / 60) * 10) / 10 }))} />
              </Card>
            )}
            {(has("hrv") || has("restingHr")) && (
              <Card title="HRV and resting HR, last 30 days">
                <LineChart
                  digits={0}
                  height={160}
                  series={[
                    ...(has("hrv") ? [{ name: "HRV (ms)", color: "#a7f3d0", points: points("hrv") }] : []),
                    ...(has("restingHr") ? [{ name: "Resting HR (bpm)", color: "#fda4af", points: points("restingHr") }] : []),
                  ]}
                />
              </Card>
            )}
          </div>
        )}

        <Card title="Import a file">
          <ImportFlow today={now} providerNames={providerNames} metricLabels={metricLabels} />
        </Card>

        <section aria-labelledby="connected-heading">
          <h2 id="connected-heading" className="mb-3 mt-2 text-lg font-semibold">
            Connected devices
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {adapters.map((a) => {
              const row = rowById.get(a.id);
              const status = row?.status ?? "disconnected";
              const s = STATUS[status] ?? STATUS.disconnected;
              const connectable = a.kind !== "manual" && a.api.state !== "waiting" && a.api.state !== "not_configured";
              return (
                <Card key={a.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold">{a.api.state === "waiting" ? a.api.note : a.name}</h3>
                      <p className="mt-0.5 text-sm text-muted">{a.description}</p>
                    </div>
                    <Badge tone={s.tone}>{s.label}</Badge>
                  </div>
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted">Last sync</dt>
                    <dd>{row?.lastSyncAt ? fmtWhen(row.lastSyncAt) : "Never"}</dd>
                    <dt className="text-muted">Status</dt>
                    <dd>{row?.lastSyncStatus || "Nothing yet"}</dd>
                    <dt className="text-muted">Route</dt>
                    <dd>
                      {a.kind === "manual" ? "Typed in by hand" : a.fileImport ? "File import" : "API"}
                      {a.kind !== "manual" && a.api.state !== "live" && <span className="text-faint"> · {a.api.note}</span>}
                    </dd>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {a.listMetrics().map((m) => (
                      <Badge key={m}>{METRIC_INFO[m]?.label ?? m}</Badge>
                    ))}
                  </div>
                  {a.kind !== "manual" && (
                    <div className="mt-4">
                      <ConnectButton
                        id={a.id}
                        connected={status === "connected"}
                        disabledReason={
                          connectable
                            ? undefined
                            : a.api.state === "waiting"
                              ? "Live connection is off until Luna opens API access. File import above works now."
                              : "Not set up. Only needed if you get Spike access."
                        }
                      />
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-faint">API keys and tokens only ever live in server-side environment variables. Nothing secret is sent to the browser.</p>
        </section>

        {workouts.length > 0 && (
          <Card title="Recently imported workouts">
            <ul className="divide-y divide-line text-sm">
              {workouts.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{w.type}</div>
                    <div className="text-xs text-faint">
                      {fmtDay(w.date)} · from {providerNames[w.provider] ?? w.provider}
                    </div>
                  </div>
                  <div className="whitespace-nowrap text-right tabular-nums text-muted">
                    {Math.round(w.durationMinutes)} min{w.calories != null && ` · ${Math.round(w.calories)} kcal`}
                    {w.avgHr != null && ` · ${Math.round(w.avgHr)} bpm`}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
