import Link from "next/link";
import { Camera, Flame, Ruler, Scale } from "lucide-react";
import { BarChart, LineChart } from "@/components/charts";
import { Submit } from "@/components/client";
import { PhotoUpload } from "@/components/progress/PhotoUpload";
import { RecoveryInsights } from "@/components/progress/RecoveryInsights";
import { TrainingInsights } from "@/components/progress/TrainingInsights";
import { Field, Input, PageHeader, Stat, Tabs, cx, fmt } from "@/components/ui";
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
// Design-system data colours only, in a fixed order.
const COLORS = ["#64d2ff", "#ff9f0a", "#30d158", "#bf5af2", "#7d7aff", "#ff6482", "#ffb340", "rgb(235 235 245 / 0.6)"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const BODY = "var(--color-protein)";
const label = "flex items-center gap-1.5 text-[13px] font-semibold";

/** Stat that steps down a size on phones so three fit across. */
function Mini({ name, value, unit, sub, color }: { name: string; value: React.ReactNode; unit?: string; sub?: string; color?: string }) {
  return (
    <div className="min-w-0">
      <div className={cx("truncate text-[13px]", color ? "font-semibold" : "text-muted")} style={color ? { color } : undefined}>
        {name}
      </div>
      <div className="num mt-1 whitespace-nowrap text-[21px] font-semibold leading-none sm:text-[26px]">
        {value}
        {unit && <span className="ml-1 font-sans text-[12px] font-medium tracking-normal text-muted sm:text-[13px]">{unit}</span>}
      </div>
      {sub && <div className="num mt-1.5 truncate text-xs text-faint">{sub}</div>}
    </div>
  );
}

/** Charts share one viewBox width, so phones get a taller drawing to stay readable. */
function Responsive({ children }: { children: (height: number) => React.ReactNode }) {
  return (
    // Charts draw at real pixel size now, so one render fits every screen.
    <>{children(220)}</>
  );
}

const rowDelete = "grid h-11 shrink-0 place-items-center rounded-full px-3 text-[13px] font-medium text-faint transition hover:bg-white/8 hover:text-fg";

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
      {/* Body holds photos, so it loads when opened rather than ahead of time. */}
      <Tabs tabs={TABS.map((t) => ({ href: `/progress?tab=${t}`, label: LABELS[t], preload: t !== "body" }))} current={`/progress?tab=${tab}`} />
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
  const current = range === "all" || RANGES[range ?? ""] ? (range as string) : "90";
  const days = current === "all" ? null : RANGES[current];
  const from = days ? addDays(s.day, -days) : "0000-00-00";
  const pts = s.trend.filter((p) => p.date >= from);
  const recent = [...s.trend].reverse().slice(0, 30);
  const change = pts.length > 1 ? pts[pts.length - 1].trend - pts[0].trend : null;
  const sign = (n: number, digits: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}`;
  return (
    <div className="space-y-3 sm:space-y-4">
      <section className="card p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className={label} style={{ color: BODY }}>
            <Scale size={15} aria-hidden /> Body weight
          </h2>
          <nav className="inline-flex gap-0.5 rounded-full bg-raised p-1" aria-label="Range">
            {[
              ["30", "1M"],
              ["90", "3M"],
              ["365", "1Y"],
              ["all", "All"],
            ].map(([v, l]) => (
              <Link
                key={v}
                href={`/progress?tab=weight&range=${v}`}
                aria-current={current === v ? "true" : undefined}
                className={cx(
                  "flex h-8 min-w-11 items-center justify-center rounded-full px-3 text-[13px] font-medium transition",
                  current === v ? "bg-white/14 text-fg shadow-[0_1px_2px_rgb(0_0_0/0.4)]" : "text-muted hover:text-fg",
                )}
              >
                {l}
              </Link>
            ))}
          </nav>
        </div>
        <div className="mb-5 grid grid-cols-3 gap-3 sm:gap-4">
          <Mini name="Trend" value={s.currentWeight.toFixed(1)} unit="kg" />
          <Mini name="Per week" value={s.rate != null ? sign(s.rate, 2) : "–"} unit={s.rate != null ? "kg" : undefined} />
          <Mini name="This range" value={change != null ? sign(change, 1) : "–"} unit={change != null ? "kg" : undefined} />
        </div>
        <Responsive>
          {(height) => (
            <LineChart
              unit=" kg"
              height={height}
              series={[
                { name: "Weigh-ins", color: "rgb(235 235 245 / 0.4)", dots: true, points: pts.map((p) => ({ x: p.date, y: p.weightKg })) },
                { name: "Trend", color: "#64d2ff", points: pts.map((p) => ({ x: p.date, y: Math.round(p.trend * 100) / 100 })) },
              ]}
            />
          )}
        </Responsive>
        <p className="mt-3 text-[12px] leading-snug text-faint">The trend is a weighted moving average of your weigh-ins. It smooths out day-to-day water weight.</p>
      </section>

      <div className="grid gap-3 sm:gap-4 md:grid-cols-2 md:items-start">
        <section className="card p-5">
          <h2 className={`${label} mb-4 text-muted`}>Add or correct a weigh-in</h2>
          <form action={saveWeighIn} className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
            <Field label="Date">
              <Input type="date" name="date" defaultValue={s.day} max={s.day} required />
            </Field>
            <Field label="Weight (kg)">
              <Input name="weightKg" inputMode="decimal" required placeholder="0.0" className="num text-[17px] font-semibold placeholder:font-normal" />
            </Field>
            <div className="col-span-2">
              <Submit className="w-full sm:w-auto sm:min-w-[7rem]">Save</Submit>
            </div>
          </form>
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 pb-2 pt-5">
            <h2 className={`${label} text-muted`}>Recent weigh-ins</h2>
            <span className="num text-[12px] font-medium text-faint">{s.weights.length} total</span>
          </div>
          {recent.length === 0 ? (
            <p className="px-5 pb-5 text-[14px] text-muted">No weigh-ins yet. Log your morning weight on the dashboard.</p>
          ) : (
            <ul className="scroll-thin max-h-[22rem] overflow-y-auto">
              {recent.map((p, i) => (
                <li key={p.date} className="pl-5 pr-2">
                  <div className={cx("flex min-h-[52px] items-center gap-3", i > 0 && "border-t border-line")}>
                    <span className="min-w-0 flex-1 truncate text-[15px]">{fmtDay(p.date)}</span>
                    <span className="text-right">
                      <span className="num block text-[15px] font-semibold leading-tight">{p.weightKg.toFixed(1)} kg</span>
                      <span className="num block text-[12px] text-faint">trend {p.trend.toFixed(1)}</span>
                    </span>
                    <form action={logWeight.bind(null, p.date, null)}>
                      <button className={rowDelete} aria-label={`Delete weigh-in for ${fmtDay(p.date)}`}>
                        Delete
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

async function NutritionTab() {
  const s = await getNutritionState();
  const days = rangeDays(addDays(s.day, -29), s.day);
  const logged = days.map((d) => s.totals.get(d)).filter((t) => t && t.kcal > 0) as { kcal: number; protein: number; carbs: number; fat: number }[];
  const avg = (k: "kcal" | "protein" | "carbs" | "fat") => (logged.length ? logged.reduce((a, t) => a + t[k], 0) / logged.length : 0);
  const macros = [
    ["Protein", avg("protein"), s.targets.protein, "var(--color-protein)"],
    ["Carbs", avg("carbs"), s.targets.carbs, "var(--color-carbs)"],
    ["Fat", avg("fat"), s.targets.fat, "var(--color-fat)"],
  ] as const;
  return (
    <div className="space-y-3 sm:space-y-4">
      <section className="card p-5">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className={`${label} text-accent-soft`}>
            <Flame size={15} aria-hidden /> Daily averages
          </h2>
          <span className="num text-[12px] font-medium text-faint">{logged.length} logged days of 30</span>
        </div>
        <div className="grid grid-cols-6 gap-x-3 gap-y-6 sm:grid-cols-5 sm:gap-x-4">
          <div className="col-span-3 sm:col-span-1">
            <Stat label="Eaten" value={fmt(avg("kcal"))} unit="kcal" sub={`target ${fmt(s.targets.calories)}`} />
          </div>
          <div className="col-span-3 sm:col-span-1">
            <Stat label="Burned" value={fmt(s.tdee)} unit="kcal" sub={s.estimate.status === "live" ? "from your data" : "holding"} />
          </div>
          {macros.map(([name, v, t, color]) => (
            <div key={name} className="col-span-2 sm:col-span-1">
              <Mini name={name} value={fmt(v)} unit="g" sub={`target ${t}`} color={color} />
            </div>
          ))}
        </div>
      </section>
      <section className="card p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className={`${label} text-muted`}>Calories, last 30 days</h2>
          <span className="flex items-center gap-1.5 text-[12px] text-faint">
            <span aria-hidden className="h-px w-4 border-t border-dashed border-white/50" /> target
          </span>
        </div>
        <Responsive>{(height) => <BarChart data={days.map((d) => ({ x: d, y: s.totals.get(d)?.kcal ?? 0 }))} unit=" kcal" refLine={s.targets.calories} height={height} />}</Responsive>
      </section>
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
    <div className="space-y-3 sm:space-y-4">
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2 lg:items-start">
        <section className="card p-5">
          <h2 className={`${label} mb-4`} style={{ color: BODY }}>
            <Ruler size={15} aria-hidden /> Log measurements
          </h2>
          <form action={saveMeasurements} className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            <Field label="Date" className="col-span-2 sm:col-span-4 lg:col-span-2 xl:col-span-4">
              <Input type="date" name="date" defaultValue={s.day} max={s.day} required />
            </Field>
            {types.map((t) => (
              <Field key={t} label={`${cap(t)} (cm)`}>
                <Input name={t} inputMode="decimal" placeholder="–" className="num text-[17px] font-semibold placeholder:font-normal" />
              </Field>
            ))}
            <div className="col-span-2 flex items-center gap-3 sm:col-span-4 lg:col-span-2 xl:col-span-4">
              <Submit className="min-w-[7rem]">Save</Submit>
              <span className="text-[12px] text-faint">Fill in any; leave the rest blank.</span>
            </div>
          </form>
        </section>

        <section className="card overflow-hidden">
          <h2 className={`${label} px-5 pb-3 pt-5 text-muted`}>Measurements over time</h2>
          {used.length === 0 ? (
            <p className="px-5 pb-5 text-[14px] text-muted">Nothing logged yet.</p>
          ) : (
            <>
              <div className="px-5">
                <LineChart unit=" cm" series={used.map((t) => ({ name: cap(t), color: COLORS[types.indexOf(t) % COLORS.length], points: rows.filter((r) => r.type === t).map((r) => ({ x: r.date, y: r.valueCm })) }))} />
              </div>
              <ul className="scroll-thin mt-3 max-h-[16.5rem] overflow-y-auto border-t border-line">
                {latest.map((r, i) => (
                  <li key={r.id} className="pl-5 pr-2">
                    <div className={cx("flex min-h-[52px] items-center gap-3", i > 0 && "border-t border-line")}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px]">{cap(r.type)}</span>
                        <span className="block text-[12px] text-faint">{fmtDay(r.date, { day: "numeric", month: "short" })}</span>
                      </span>
                      <span className="num text-[15px] font-semibold">{r.valueCm} cm</span>
                      <form action={deleteMeasurement.bind(null, r.id)}>
                        <button className={rowDelete} aria-label={`Delete ${r.type} from ${fmtDay(r.date)}`}>
                          Delete
                        </button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className={`${label} text-muted`}>
            <Camera size={15} aria-hidden /> Progress photos
          </h2>
          {photoCount > 0 && <span className="num text-[12px] font-medium text-faint">{photoCount} saved</span>}
        </div>
        <div className="grid gap-6 md:grid-cols-[minmax(0,19rem)_1fr]">
          <PhotoUpload today={s.day} />
          {photos.length === 0 ? (
            <div className="grid min-h-40 place-items-center rounded-2xl bg-white/4 px-6 py-8 text-center">
              <div>
                <p className="text-[15px] font-semibold">No photos yet</p>
                <p className="mx-auto mt-1 max-w-xs text-[13px] text-muted">Photos are resized on your phone and stored privately with the rest of your data.</p>
              </div>
            </div>
          ) : (
            <div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((p) => (
                  <li key={p.id} className="overflow-hidden rounded-2xl bg-white/5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image} alt={`Progress photo from ${fmtDay(p.date)}`} className="aspect-[3/4] w-full object-cover" loading="lazy" />
                    <div className="flex items-center justify-between gap-1 pl-3">
                      <span className="min-w-0">
                        <span className="num block truncate text-[13px] font-medium">{fmtDay(p.date, { day: "numeric", month: "short", year: "2-digit" })}</span>
                        {p.note && <span className="block truncate text-[12px] text-faint">{p.note}</span>}
                      </span>
                      <form action={deletePhoto.bind(null, p.id)}>
                        <button className={rowDelete} aria-label={`Delete photo from ${fmtDay(p.date)}`}>
                          Delete
                        </button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
              {!all && photoCount > photos.length && (
                <Link href="/progress?tab=body&photos=all" className="mt-4 inline-flex h-11 items-center text-[14px] font-medium text-accent-soft hover:underline">
                  Show all {photoCount} photos
                </Link>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
