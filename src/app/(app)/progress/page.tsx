import { BarChart, LineChart } from "@/components/charts";
import { Submit } from "@/components/client";
import { PhotoUpload } from "@/components/progress/PhotoUpload";
import { RecoveryInsights } from "@/components/progress/RecoveryInsights";
import { TrainingInsights } from "@/components/progress/TrainingInsights";
import { Card, EmptyState, Field, Input, PageHeader, Stat, Tabs, fmt } from "@/components/ui";
import { db } from "@/lib/db";
import { addDays, fmtDay, rangeDays } from "@/lib/dates";
import { MEASUREMENT_TYPES } from "@/lib/measurements";
import { getNutritionState } from "@/lib/nutrition-data";
import { logWeight } from "../food/actions";
import { deleteMeasurement, deletePhoto, saveMeasurements } from "./actions";

export const metadata = { title: "Progress" };

const TABS = ["weight", "nutrition", "training", "recovery", "body"] as const;
const LABELS: Record<string, string> = { weight: "Weight", nutrition: "Nutrition", training: "Training", recovery: "Recovery", body: "Body" };
const RANGES: Record<string, number> = { "30": 30, "90": 90, "365": 365 };
const COLORS = ["#f5a524", "#7dd3fc", "#a7f3d0", "#f9a8d4", "#c4b5fd", "#fde68a", "#fdba74", "#93c5fd"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

async function saveWeighIn(fd: FormData) {
  "use server";
  await logWeight(String(fd.get("date")), parseFloat(String(fd.get("weightKg")).replace(",", ".")));
}

export default async function ProgressPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const tab = TABS.includes(sp.tab as (typeof TABS)[number]) ? (sp.tab as string) : "weight";
  return (
    <>
      <PageHeader title="Progress" subtitle="Trends from your own logs." />
      <Tabs tabs={TABS.map((t) => ({ href: `/progress?tab=${t}`, label: LABELS[t] }))} current={`/progress?tab=${tab}`} />
      {tab === "weight" && <WeightTab range={sp.range} />}
      {tab === "nutrition" && <NutritionTab />}
      {tab === "training" && <TrainingInsights />}
      {tab === "recovery" && <RecoveryInsights />}
      {tab === "body" && <BodyTab all={sp.photos === "all"} />}
    </>
  );
}

async function WeightTab({ range }: { range?: string }) {
  const s = await getNutritionState();
  const days = range === "all" ? null : (RANGES[range ?? "90"] ?? 90);
  const from = days ? addDays(s.day, -days) : "0000-00-00";
  const pts = s.trend.filter((p) => p.date >= from);
  const recent = [...s.trend].reverse().slice(0, 30);
  return (
    <div className="space-y-4">
      <Card
        title="Body weight"
        action={
          <nav className="flex gap-1 text-xs" aria-label="Range">
            {[
              ["30", "1M"],
              ["90", "3M"],
              ["365", "1Y"],
              ["all", "All"],
            ].map(([v, l]) => (
              <a
                key={v}
                href={`/progress?tab=weight&range=${v}`}
                className={`rounded-lg px-2.5 py-1 ${(range ?? "90") === v ? "bg-white/12 text-fg" : "text-muted hover:bg-white/8"}`}
              >
                {l}
              </a>
            ))}
          </nav>
        }
      >
        <div className="mb-3 grid grid-cols-3 gap-4">
          <Stat label="Trend" value={s.currentWeight.toFixed(1)} unit="kg" />
          <Stat label="Rate" value={s.rate != null ? `${s.rate > 0 ? "+" : s.rate < 0 ? "−" : ""}${Math.abs(s.rate).toFixed(2)}` : "–"} unit="kg/wk" />
          <Stat label="Weigh-ins" value={s.weights.length} />
        </div>
        <LineChart
          unit=" kg"
          height={260}
          series={[
            { name: "Weigh-ins", color: "#8ea2d8", dots: true, points: pts.map((p) => ({ x: p.date, y: p.weightKg })) },
            { name: "Trend", color: "#f5a524", points: pts.map((p) => ({ x: p.date, y: Math.round(p.trend * 100) / 100 })) },
          ]}
        />
        <p className="mt-2 text-xs text-faint">The trend line is an exponentially weighted moving average of your weigh-ins. It smooths out day-to-day water weight.</p>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Add or correct a weigh-in">
          <form action={saveWeighIn} className="flex flex-wrap items-end gap-2">
            <Field label="Date" className="min-w-0 flex-1 basis-40">
              <Input type="date" name="date" defaultValue={s.day} max={s.day} required />
            </Field>
            <Field label="Weight (kg)" className="w-28">
              <Input name="weightKg" inputMode="decimal" required />
            </Field>
            <Submit>Save</Submit>
          </form>
        </Card>
        <Card title="Recent weigh-ins">
          {recent.length === 0 ? (
            <p className="text-sm text-muted">No weigh-ins yet. Log your morning weight on the dashboard.</p>
          ) : (
            <ul className="scroll-thin max-h-72 divide-y divide-white/6 overflow-y-auto text-sm">
              {recent.map((p) => (
                <li key={p.date} className="flex items-center gap-3 py-1.5">
                  <span className="flex-1 text-muted">{fmtDay(p.date)}</span>
                  <span className="tabular-nums">{p.weightKg.toFixed(1)} kg</span>
                  <span className="w-20 text-right text-xs tabular-nums text-faint">trend {p.trend.toFixed(1)}</span>
                  <form action={logWeight.bind(null, p.date, null)}>
                    <button className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-white/10 hover:text-fg" aria-label={`Delete weigh-in for ${fmtDay(p.date)}`}>
                      Delete
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

async function NutritionTab() {
  const s = await getNutritionState();
  const days = rangeDays(addDays(s.day, -29), s.day);
  const logged = days.map((d) => s.totals.get(d)).filter((t) => t && t.kcal > 0) as { kcal: number; protein: number; carbs: number; fat: number }[];
  const avg = (k: "kcal" | "protein" | "carbs" | "fat") => (logged.length ? logged.reduce((a, t) => a + t[k], 0) / logged.length : 0);
  return (
    <div className="space-y-4">
      <Card title="Calories, last 30 days">
        <BarChart data={days.map((d) => ({ x: d, y: s.totals.get(d)?.kcal ?? 0 }))} unit=" kcal" refLine={s.targets.calories} />
        <p className="mt-1 text-xs text-faint">Dashed line: your current target of {fmt(s.targets.calories)} kcal.</p>
      </Card>
      <Card title={`Averages over ${logged.length} logged days`}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <Stat label="Calories" value={fmt(avg("kcal"))} unit="kcal" />
          <Stat label="Protein" value={fmt(avg("protein"))} unit="g" />
          <Stat label="Carbs" value={fmt(avg("carbs"))} unit="g" />
          <Stat label="Fat" value={fmt(avg("fat"))} unit="g" />
          <Stat label="Est. expenditure" value={fmt(s.tdee)} unit="kcal" sub={s.estimate.status === "live" ? "from your data" : "holding"} />
        </div>
      </Card>
    </div>
  );
}

async function BodyTab({ all }: { all: boolean }) {
  const s = await getNutritionState();
  const types = MEASUREMENT_TYPES;
  const [rows, photos, photoCount] = await Promise.all([
    db.bodyMeasurement.findMany({ orderBy: { date: "asc" } }),
    db.progressPhoto.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: all ? 200 : 8 }),
    db.progressPhoto.count(),
  ]);
  const used = types.filter((t) => rows.some((r) => r.type === t));
  const latest = [...rows].reverse().slice(0, 16);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Log measurements (cm)">
          <form action={saveMeasurements} className="grid grid-cols-2 gap-3">
            <Field label="Date" className="col-span-2">
              <Input type="date" name="date" defaultValue={s.day} max={s.day} required />
            </Field>
            {types.map((t) => (
              <Field key={t} label={cap(t)}>
                <Input name={t} inputMode="decimal" placeholder="–" />
              </Field>
            ))}
            <div className="col-span-2">
              <Submit>Save measurements</Submit>
            </div>
          </form>
        </Card>
        <Card title="Measurements over time">
          {used.length === 0 ? (
            <p className="text-sm text-muted">Nothing logged yet. Fill in any of the fields; leave the rest blank.</p>
          ) : (
            <>
              <LineChart unit=" cm" series={used.map((t, i) => ({ name: cap(t), color: COLORS[i % COLORS.length], points: rows.filter((r) => r.type === t).map((r) => ({ x: r.date, y: r.valueCm })) }))} />
              <ul className="scroll-thin mt-3 max-h-40 divide-y divide-white/6 overflow-y-auto text-sm">
                {latest.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 py-1.5">
                    <span className="flex-1 text-muted">
                      {fmtDay(r.date, { day: "numeric", month: "short" })} · {cap(r.type)}
                    </span>
                    <span className="tabular-nums">{r.valueCm} cm</span>
                    <form action={deleteMeasurement.bind(null, r.id)}>
                      <button className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-white/10 hover:text-fg">Delete</button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
      <Card title="Progress photos">
        <div className="grid gap-5 md:grid-cols-[minmax(0,20rem)_1fr]">
          <PhotoUpload today={s.day} />
          {photos.length === 0 ? (
            <EmptyState title="No photos yet">Photos are resized on your phone before upload and stored privately with the rest of your data.</EmptyState>
          ) : (
            <div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((p) => (
                  <li key={p.id} className="overflow-hidden rounded-xl border border-line bg-white/4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image} alt={`Progress photo from ${fmtDay(p.date)}`} className="aspect-[3/4] w-full object-cover" loading="lazy" />
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
                      <span className="min-w-0 truncate text-muted">
                        {fmtDay(p.date, { day: "numeric", month: "short", year: "2-digit" })}
                        {p.note && ` · ${p.note}`}
                      </span>
                      <form action={deletePhoto.bind(null, p.id)}>
                        <button className="rounded px-1.5 py-0.5 text-muted hover:bg-white/10 hover:text-fg">Delete</button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
              {!all && photoCount > photos.length && (
                <a href="/progress?tab=body&photos=all" className="mt-3 inline-block text-sm text-accent-soft hover:underline">
                  Show all {photoCount} photos
                </a>
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
