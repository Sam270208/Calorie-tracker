import Link from "next/link";
import { Activity, CalendarCheck, ChevronRight, Dumbbell, Flame, Footprints, Moon, Scale, Sparkles, Target } from "lucide-react";
import { LineChart } from "@/components/charts";
import { Customise } from "@/components/dashboard/Customise";
import { MorningCheck } from "@/components/dashboard/MorningCheck";
import { TodayCard } from "@/components/dashboard/TodayCard";
import { WeightInput } from "@/components/food/FoodLog";
import { Figure, LinkButton, PageHeader, Tile, cx, fmt } from "@/components/ui";
import { hasAI } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { addDays, fmtDay, rangeDays, weekStart } from "@/lib/dates";
import { getNutritionState } from "@/lib/nutrition-data";
import { syncPlan } from "@/lib/planner-data";
import { getMorningCheck } from "@/lib/readiness-check";
import { activityAdjustment } from "@/lib/wearables/activity";
import { fmtSleep, getDailyMetrics } from "@/lib/wearables/read";

export const maxDuration = 60;

const fmtRate = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}`;
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;

// Category colours, used the same way on every screen.
const NUTRITION = "var(--color-accent-soft)";
const BODY = "var(--color-protein)";
const TRAINING = "var(--color-carbs)";
const RECOVERY = "var(--color-sleep)";

function Banner({ title, text, href, cta }: { title: string; text: string; href: string; cta: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-[22px] bg-accent/12 p-5">
      <div className="min-w-0">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        <p className="mt-0.5 text-[14px] text-muted">{text}</p>
      </div>
      <LinkButton href={href} variant="primary">
        {cta}
      </LinkButton>
    </div>
  );
}

const Sub = ({ children }: { children: React.ReactNode }) => <p className="mt-2 text-[12px] leading-snug text-faint">{children}</p>;

export default async function Dashboard() {
  const s = await getNutritionState();
  const { day, settings } = s;
  const monday = weekStart(day);
  const [plan, check, report, metrics, program, sessions] = await Promise.all([
    syncPlan(),
    getMorningCheck(day),
    db.coachReport.findFirst({ where: { status: { not: "dismissed" } }, orderBy: { id: "desc" }, select: { headline: true, status: true } }),
    getDailyMetrics(addDays(day, -28), day),
    db.program.findFirst({ where: { isActive: true }, include: { days: { orderBy: { dayIndex: "asc" } } } }),
    db.workoutSession.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 10 }),
  ]);
  const hidden = new Set(Array.isArray(settings.dashboardCards) ? (settings.dashboardCards as string[]) : []);
  const show = (id: string) => !hidden.has(id);

  // Activity adjustment from steps (an expenditure modifier, shown separately).
  const steps = [...metrics].filter(([, m]) => m.steps != null).map(([date, m]) => ({ date, value: m.steps }));
  const activity = activityAdjustment({ steps, weightKg: s.currentWeight, today: day });
  const burn = s.tdee + (activity?.kcal ?? 0);

  // Energy balance over the last 7 complete, fully logged days.
  const last7 = rangeDays(addDays(day, -7), addDays(day, -1))
    .map((d) => (s.excluded.has(d) ? 0 : (s.intake.get(d) ?? 0)))
    .filter((k) => k > 0);
  const avg7 = last7.length ? last7.reduce((a, b) => a + b, 0) / last7.length : null;

  // Weight chart: last 60 days, raw weigh-ins as dots, trend as a line.
  const from = addDays(day, -60);
  const recent = s.trend.filter((p) => p.date >= from);
  const todayWeight = s.weights.find((w) => w.date === day)?.weightKg ?? null;

  // Habits this week.
  const week = rangeDays(monday, addDays(monday, 6));
  const weighed = new Set(s.weights.map((w) => w.date));

  // Recovery.
  const m = metrics.get(day) ?? metrics.get(addDays(day, -1));
  const hasRecovery = m && (m.sleepMinutes != null || m.hrv != null || m.restingHr != null);

  // Training.
  const open = sessions.find((x) => !x.finishedAt);
  const todays = sessions.find((x) => x.date === day && x.finishedAt);
  const lastProgramSession = sessions.find((x) => x.programDayId && program?.days.some((d) => d.id === x.programDayId));
  const nextDay = program?.days.length
    ? program.days[(program.days.findIndex((d) => d.id === lastProgramSession?.programDayId) + 1) % program.days.length]
    : null;
  const sessionsThisWeek = sessions.filter((x) => x.date >= monday && x.finishedAt).length;
  const live = s.estimate.status === "live";

  return (
    <>
      <PageHeader
        eyebrow={fmtDay(day, { weekday: "long", day: "numeric", month: "long" })}
        title={settings.name ? `Hi ${settings.name.split(" ")[0]}` : "Today"}
        actions={<Customise hidden={[...hidden]} />}
      />

      {!settings.onboarded && <Banner title="Welcome to Ember" text="Add your details and goal to get your starting calorie and macro targets." href="/settings" cta="Set up profile" />}
      {s.checkInDue && <Banner title="Your weekly check-in is ready" text="Two quick steps to review last week and set next week's targets." href="/strategy/check-in" cta="Check in" />}

      {show("readiness") && <MorningCheck check={check} plan={plan} />}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
        <div className="col-span-2 lg:col-span-7">
          <TodayCard eaten={s.todayTotals} targets={s.targets} date={day} aiEnabled={hasAI()} />
        </div>

        {show("weight") && (
          <section className="card col-span-2 flex flex-col p-5 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: BODY }}>
                <Scale size={15} aria-hidden /> Trend weight
              </h2>
              <Link href="/progress" aria-label="Weight history" className="-mr-1 grid h-7 w-7 place-items-center rounded-full text-faint hover:bg-white/8 hover:text-fg">
                <ChevronRight size={16} />
              </Link>
            </div>
            <div className="flex items-end justify-between gap-3">
              <Figure value={s.currentWeight.toFixed(1)} unit="kg" size="lg" />
              {s.rate != null ? (
                <span className="num mb-1 rounded-full bg-white/8 px-2.5 py-1 text-[12px] font-medium text-muted">{fmtRate(s.rate)} kg / week</span>
              ) : (
                !s.hasWeighIns && <span className="mb-1 text-[12px] text-faint">from settings</span>
              )}
            </div>
            <div className="mt-3 flex-1">
              <LineChart
                height={150}
                unit=" kg"
                series={[
                  { name: "Weigh-ins", color: "rgb(235 235 245 / 0.4)", dots: true, points: recent.map((p) => ({ x: p.date, y: p.weightKg })) },
                  { name: "Trend", color: "#64d2ff", points: recent.map((p) => ({ x: p.date, y: Math.round(p.trend * 100) / 100 })) },
                ]}
              />
            </div>
            <div className="mt-3 border-t border-line pt-3">
              <WeightInput key={`${day}-${todayWeight}`} date={day} weight={todayWeight} bare />
            </div>
          </section>
        )}

        {show("expenditure") && (
          <Tile label="Expenditure" icon={<Flame size={15} aria-hidden />} color={NUTRITION} href="/strategy" className="lg:col-span-3">
            <Figure value={fmt(s.tdee)} unit="kcal" />
            <Sub>{live ? "From your own data, updated daily" : s.tdeeSource === "last" ? "Holding your last estimate" : "Starting estimate. Sharpens after 2 to 3 weeks of logging"}</Sub>
          </Tile>
        )}

        {show("expenditure") && (
          <Tile label="Activity" icon={<Footprints size={15} aria-hidden />} color={NUTRITION} href="/devices" className="lg:col-span-3">
            <Figure value={activity ? signed(activity.kcal) : "–"} unit={activity ? "kcal" : undefined} />
            <Sub>{activity ? `${fmt(activity.recentAvg)} steps a day lately, ${fmt(activity.baselineAvg)} usual` : "Needs step data from a device"}</Sub>
          </Tile>
        )}

        {show("balance") && (
          <Tile label="Balance" icon={<Activity size={15} aria-hidden />} color={NUTRITION} href="/progress?tab=nutrition" className="lg:col-span-3">
            <Figure value={avg7 != null ? signed(Math.round(avg7 - s.tdee)) : "–"} unit={avg7 != null ? "kcal" : undefined} />
            <Sub>{avg7 != null ? `7-day average. Today so far ${signed(Math.round(s.todayTotals.kcal - burn))}` : "Log a few days of food"}</Sub>
          </Tile>
        )}

        {show("goal") && (
          <Tile label="Goal pace" icon={<Target size={15} aria-hidden />} color={BODY} href="/strategy" className="lg:col-span-3">
            <Figure value={s.rate != null ? fmtRate(s.rate) : "–"} unit={s.rate != null ? "kg / wk" : undefined} />
            <Sub>{s.rate != null ? `Plan is ${fmtRate(s.goalRate)} kg a week` : `Plan is ${fmtRate(s.goalRate)} kg a week. Needs a week of weigh-ins`}</Sub>
          </Tile>
        )}

        {show("habits") && (
          <Tile label="This week" icon={<CalendarCheck size={15} aria-hidden />} color={NUTRITION} className="col-span-2 lg:col-span-4">
            <div className="space-y-3.5">
              {(
                [
                  ["Weighed in", (d: string) => weighed.has(d)],
                  ["Food logged", (d: string) => (s.intake.get(d) ?? 0) > 0],
                ] as const
              ).map(([label, has]) => (
                <div key={label}>
                  <div className="mb-2 flex justify-between text-[13px]">
                    <span className="text-muted">{label}</span>
                    <span className="num font-medium text-muted">{week.filter((d) => has(d)).length} of 7</span>
                  </div>
                  <div className="flex justify-between">
                    {week.map((d) => (
                      <span
                        key={d}
                        title={fmtDay(d)}
                        className={cx(
                          "grid h-8 w-8 place-items-center rounded-full text-[11px] font-semibold",
                          has(d) ? "bg-accent/18 text-accent-soft" : "bg-white/6 text-faint",
                          d === day && !has(d) && "ring-1 ring-inset ring-white/35",
                        )}
                      >
                        {fmtDay(d, { weekday: "narrow" })}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Tile>
        )}

        {show("recovery") && (
          <Tile label="Sleep and recovery" icon={<Moon size={15} aria-hidden />} color={RECOVERY} href="/devices" className="col-span-2 lg:col-span-4">
            {hasRecovery ? (
              <div className="flex justify-between gap-3">
                {(
                  [
                    ["Sleep", m.sleepMinutes != null ? fmtSleep(m.sleepMinutes) : "–", undefined],
                    ["HRV", m.hrv != null ? String(Math.round(m.hrv)) : "–", m.hrv != null ? "ms" : undefined],
                    ["Resting HR", m.restingHr != null ? String(Math.round(m.restingHr)) : "–", m.restingHr != null ? "bpm" : undefined],
                  ] as const
                ).map(([label, value, unit]) => (
                  <div key={label} className="min-w-0">
                    <div className="whitespace-nowrap"><Figure value={value} unit={unit} size="sm" /></div>
                    <div className="mt-1.5 truncate text-[12px] text-faint">{label}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[14px] text-muted">No sleep or HRV for last night yet. Import from your devices or type it in.</p>
            )}
          </Tile>
        )}

        {show("training") && (
          <Tile
            label="Training"
            icon={<Dumbbell size={15} aria-hidden />}
            color={TRAINING}
            action={<span className="num text-[12px] font-medium text-faint">{sessionsThisWeek} this week</span>}
            className="col-span-2 lg:col-span-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[20px] font-semibold tracking-[-0.02em]">{open ? open.name : todays ? todays.name : nextDay ? nextDay.name : "No program yet"}</div>
                <div className="mt-0.5 text-[13px] text-muted">{open ? "In progress" : todays ? "Done today" : nextDay ? `Next in ${program!.name}` : "Generate one or log a one-off"}</div>
              </div>
              <LinkButton
                variant={open || (nextDay && !todays) ? "primary" : "soft"}
                href={open ? `/workouts/${open.id}` : todays ? `/workouts/${todays.id}` : nextDay ? "/workouts" : "/programs"}
              >
                {open ? "Resume" : todays ? "Review" : nextDay ? "Start" : "Set up"}
              </LinkButton>
            </div>
          </Tile>
        )}

        {show("coach") && (
          <Tile label="Coach" icon={<Sparkles size={15} aria-hidden />} color={NUTRITION} href="/coach" className="col-span-2 lg:col-span-12">
            <p className="text-[17px] font-semibold leading-snug tracking-[-0.01em]">
              {plan.missed.length > 0
                ? `${plan.missed.length} planned ${plan.missed.length === 1 ? "session was" : "sessions were"} not done this week. Replan the rest of the week.`
                : report
                  ? report.headline
                  : plan.program
                    ? "Your week is on track."
                    : "Set up a program and your week gets planned for you."}
            </p>
            <Sub>
              {plan.program
                ? `${plan.items.filter((i) => i.status === "done").length} of ${plan.items.filter((i) => i.status !== "skipped").length} sessions done this week`
                : "The coach reviews your training, food, weight and sleep"}
            </Sub>
          </Tile>
        )}
      </div>
    </>
  );
}
