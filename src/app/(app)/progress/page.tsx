import Link from "next/link";
import { Camera, ChevronDown, Flame, Plus, Ruler, Scale, Trash2 } from "lucide-react";
import { BarChart, LineChart } from "@/components/charts";
import { Submit } from "@/components/client";
import { ActivityInsights } from "@/components/progress/ActivityInsights";
import { PhotoUpload } from "@/components/progress/PhotoUpload";
import { RecoveryInsights } from "@/components/progress/RecoveryInsights";
import { TrainingInsights } from "@/components/progress/TrainingInsights";
import { Disclosure, Field, Input, PageHeader, SectionTitle, Stat, Tabs, cx, fmt } from "@/components/ui";
import { db } from "@/lib/db";
import { addDays, fmtDay, rangeDays } from "@/lib/dates";
import { fmtKj, kcalToKj } from "@/lib/energy";
import { MEASUREMENT_TYPES } from "@/lib/measurements";
import { getNutritionState } from "@/lib/nutrition-data";
import { logWeight } from "../food/actions";
import { deleteMeasurement, deletePhoto, saveMeasurements } from "./actions";

export const metadata = { title: "Progress" };

const TABS = ["weight", "nutrition", "training", "activity", "recovery", "body"] as const;
const LABELS: Record<string, string> = { weight: "Weight", nutrition: "Nutrition", training: "Training", activity: "Activity", recovery: "Recovery", body: "Body" };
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
        {unit && <span className="font-sans text-[12px] font-medium tracking-normal text-muted sm:text-[13px]">{` ${unit}`}</span>}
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
/** Quiet icon-sized delete for list rows, so the figures stay the loudest thing on the line. */
const rowDeleteIcon = "-mr-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-faint transition hover:bg-white/8 hover:text-fg";
const SHOWN = 7;

async function saveWeighIn(fd: FormData) {
  "use server";
  await logWeight(String(fd.get("date")), parseFloat(String(fd.get("weightKg")).replace(",", ".")));
}

export default async function ProgressPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const tab = TABS.includes(sp.tab as (typeof TABS)[number]) ? (sp.tab as string) : "weight";
  return (
    <>
      <PageHeader title="Progress" />
      {/* Body holds photos, so it loads when opened rather than ahead of time. */}
      <Tabs tabs={TABS.map((t) => ({ href: `/progress?tab=${t}`, label: LABELS[t], preload: t !== "body" }))} current={`/progress?tab=${tab}`} />
      {tab === "weight" && <WeightTab range={sp.range} />}
      {tab === "nutrition" && <NutritionTab />}
      {tab === "training" && <TrainingInsights />}
      {tab === "activity" && <ActivityInsights />}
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
  const weighInRow = (p: (typeof recent)[number]) => (
    <li key={p.date} className="flex min-h-12 items-center gap-3">
      <span className="min-w-0 flex-1 truncate text-[15px]">{fmtDay(p.date)}</span>
      <span className="num text-[12px] text-faint">trend {p.trend.toFixed(1)}</span>
      <span className="num w-[4.5rem] text-right text-[15px] font-semibold">{p.weightKg.toFixed(1)} kg</span>
      <form action={logWeight.bind(null, p.date, null)}>
        <button className={rowDeleteIcon} aria-label={`Delete weigh-in for ${fmtDay(p.date)}`}>
          <Trash2 size={16} aria-hidden />
        </button>
      </form>
    </li>
  );
  return (
    <div>
      <section className="card-hero p-4 sm:p-5" style={{ "--tint": "100 210 255" } as React.CSSProperties}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className={label} style={{ color: BODY }}>
            <Scale size={15} aria-hidden /> {s.hasWeighIns ? "Trend weight" : "Starting weight"}
          </h2>
          <nav className="inline-flex gap-0.5 rounded-full bg-black/25 p-1" aria-label="Range">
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
        {/* One figure leads; the two that explain it sit beside it, smaller. */}
        <div className="mb-4 flex items-end justify-between gap-4">
          <div className="num text-[44px] font-semibold leading-none">
            {s.currentWeight.toFixed(1)}
            <span className="font-sans text-[15px] font-medium tracking-normal text-muted">{` kg`}</span>
          </div>
          <dl className="num grid grid-cols-[auto_auto] items-baseline gap-x-2.5 gap-y-1 pb-0.5 text-right">
            <dt className="font-sans text-[12px] text-faint">Per week</dt>
            <dd className="text-[15px] font-semibold">{s.rate != null ? `${sign(s.rate, 2)} kg` : "–"}</dd>
            <dt className="font-sans text-[12px] text-faint">This range</dt>
            <dd className="text-[15px] font-semibold">{change != null ? `${sign(change, 1)} kg` : "–"}</dd>
            {s.settings.goalWeightKg != null && (
              <>
                <dt className="font-sans text-[12px] text-faint">To goal</dt>
                <dd className="text-[15px] font-semibold">{sign(s.settings.goalWeightKg - s.currentWeight, 1)} kg</dd>
              </>
            )}
          </dl>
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
        <p className="mt-2 text-[12px] leading-snug text-faint">
          {s.hasWeighIns ? "The trend smooths out day-to-day water weight." : "This is the weight from your settings, not a reading. Log a weigh-in to start the trend."}
        </p>
      </section>

      <SectionTitle action={<span className="num text-[13px] text-faint">{s.weights.length} total</span>}>Weigh-ins</SectionTitle>
      <Disclosure title="Add or correct a weigh-in" icon={<Plus size={18} strokeWidth={2.4} aria-hidden />} className="mb-2">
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
      </Disclosure>

      {recent.length === 0 ? (
        <p className="py-4 text-[14px] text-muted">No weigh-ins yet. Log your morning weight on the dashboard.</p>
      ) : (
        <>
          <ul className="rows">{recent.slice(0, SHOWN).map(weighInRow)}</ul>
          {recent.length > SHOWN && (
            <details className="group/more border-t border-line">
              <summary className="flex min-h-12 cursor-pointer select-none list-none items-center justify-center gap-1 text-[14px] font-semibold text-accent-soft group-open/more:hidden [&::-webkit-details-marker]:hidden">
                Show {recent.length - SHOWN} more <ChevronDown size={16} aria-hidden />
              </summary>
              <ul className="rows">{recent.slice(SHOWN).map(weighInRow)}</ul>
            </details>
          )}
        </>
      )}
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
      <section className="card-hero p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className={`${label} text-accent-soft`}>
            <Flame size={15} aria-hidden /> Daily averages
          </h2>
          <span className="num text-[12px] font-medium text-faint">{logged.length} of 30 days logged</span>
        </div>
        <div className="grid grid-cols-6 gap-x-3 gap-y-5 sm:grid-cols-5 sm:gap-x-4">
          <div className="col-span-3 sm:col-span-1">
            <Stat label="Eaten" value={fmtKj(avg("kcal"))} unit="kJ" sub={`target ${fmtKj(s.targets.calories)}`} />
          </div>
          <div className="col-span-3 sm:col-span-1">
            <Stat label="Burned" value={fmtKj(s.tdee)} unit="kJ" sub={s.estimate.status === "live" ? "from your data" : "holding"} />
          </div>
          {macros.map(([name, v, t, color]) => (
            <div key={name} className="col-span-2 sm:col-span-1">
              <Mini name={name} value={fmt(v)} unit="g" sub={`target ${t}`} color={color} />
            </div>
          ))}
        </div>
      </section>
      <section className="card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className={`${label} text-muted`}>Kilojoules, last 30 days</h2>
          <span className="flex items-center gap-1.5 text-[12px] text-faint">
            <span aria-hidden className="h-px w-4 border-t border-dashed border-white/50" /> target
          </span>
        </div>
        <Responsive>{(height) => <BarChart data={days.map((d) => ({ x: d, y: Math.round(kcalToKj(s.totals.get(d)?.kcal ?? 0)) }))} unit=" kJ" refLine={Math.round(kcalToKj(s.targets.calories))} height={height} />}</Responsive>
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
        <Disclosure title="Log measurements" icon={<Ruler size={18} aria-hidden />} hint="Tape measure">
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
        </Disclosure>

        <section className="card overflow-hidden">
          <h2 className={`${label} px-5 pb-3 pt-5`} style={{ color: BODY }}>Measurements over time</h2>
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
