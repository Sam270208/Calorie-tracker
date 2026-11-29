import Link from "next/link";
import { Activity, CalendarCheck, ChevronRight, Dumbbell, Flame, Footprints, Moon, Scale, Sparkles, Target } from "lucide-react";
import { LineChart } from "@/components/charts";
import { Customise } from "@/components/dashboard/Customise";
import { MorningCheck } from "@/components/dashboard/MorningCheck";
import { TodayCard } from "@/components/dashboard/TodayCard";
import { WeightInput } from "@/components/food/FoodLog";
import { Figure, LinkButton, PageHeader, SectionTitle, Tile, cx, fmt } from "@/components/ui";
import { hasAI } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { addDays, fmtDay, rangeDays, today, weekStart } from "@/lib/dates";
import { getNutritionState } from "@/lib/nutrition-data";
import { syncPlan } from "@/lib/planner-data";
import { getMorningCheck } from "@/lib/readiness-check";
import { activityAdjustment } from "@/lib/wearables/activity";
import { fmtSleep, getDailyMetrics } from "@/lib/wearables/read";

const fmtRate = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}`;
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;

// Category colours, used the same way on every screen.
const NUTRITION = "var(--color-accent-soft)";
const BODY = "var(--color-protein)";
const TRAINING = "var(--color-carbs)";
const RECOVERY = "var(--color-sleep)";

/** One-line prompt at the top of the screen. The whole strip is the button. */
function Banner({ title, href, cta }: { title: string; href: string; cta: string }) {
  return (
    <Link href={href} className="mb-3 flex min-h-[52px] items-center gap-3 rounded-2xl bg-accent/12 px-4 transition hover:bg-accent/18">
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</span>
      <span className="flex shrink-0 items-center gap-0.5 text-[14px] font-semibold text-accent-soft">
        {cta} <ChevronRight size={16} aria-hidden />
      </span>
    </Link>
  );
}

export default async function Dashboard() {
  const day = today();
  const monday = weekStart(day);
  // Everything is asked for at once, so the page costs one database round trip, not six.
  const [s, plan, check, report, metrics, sessions] = await Promise.all([
    getNutritionState(day),
    syncPlan(day),
    getMorningCheck(day),
    db.coachReport.findFirst({ where: { status: { not: "dismissed" } }, orderBy: { id: "desc" }, select: { headline: true, status: true } }),
    getDailyMetrics(addDays(day, -28), day),
    db.workoutSession.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 10 }),
  ]);
  const { settings } = s;
  const program = plan.program;
  const hidden = new Set(Array.isArray(settings.dashboardCards) ? (settings.dashboardCards as string[]) : []);
  const show = (id: string) => !hidden.has(id);

  // Activity adjustment from steps (an expenditure modifier, shown separately).
  const steps = [...metrics].filter(([, m]) => m.steps != null).map(([date, m]) => ({ date, value: m.steps }));
  const activity = activityAdjustment({ steps, weightKg: s.currentWeight, today: day });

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

  const trends = ["weight", "expenditure", "balance", "goal", "recovery"].some(show);
  const thisWeek = ["training", "habits", "coach"].some(show);

  return (
    <>
      <PageHeader
        eyebrow={fmtDay(day, { weekday: "long", day: "numeric", month: "long" })}
        title={settings.name ? `Hi ${settings.name.split(" ")[0]}` : "Today"}
        actions={<Customise hidden={[...hidden]} />}
      />

      {!settings.onboarded && <Banner title="Add your details to get your targets" href="/settings" cta="Set up" />}
      {s.checkInDue && <Banner title="Weekly check-in is ready" href="/strategy/check-in" cta="Check in" />}

      {/* Today: the two things I open the app for. Calories is the hero. */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
        {show("readiness") && (
          <div className="lg:col-span-5">
            <MorningCheck check={check} plan={plan} />
          </div>
        )}
        <div className={show("readiness") ? "lg:col-span-7" : "lg:col-span-12"}>
          <TodayCard eaten={s.todayTotals} targets={s.targets} date={day} aiEnabled={hasAI()} />
        </div>
      </div>

      {trends && <SectionTitle>Trends</SectionTitle>}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
        {show("weight") && (
          <section className="card col-span-2 flex flex-col p-4 sm:p-5 lg:col-span-6 lg:row-span-2">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: BODY }}>
                <Scale size={15} aria-hidden /> Trend weight
              </h3>
              <Link href="/progress" aria-label="Weight history" className="-mr-1.5 -mt-1.5 grid h-9 w-9 place-items-center rounded-full text-faint hover:bg-white/8 hover:text-fg">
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
            <div className="mt-2 flex-1">
              <LineChart
                height={120}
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
          <Tile
            label="Expenditure"
            icon={<Flame size={15} aria-hidden />}
            color={NUTRITION}
            href="/strategy"
            className="lg:col-span-3"
            sub={live ? "From your own data" : s.tdeeSource === "last" ? "Last estimate" : "Starting estimate"}
          >
            <Figure value={fmt(s.tdee)} unit="kcal" />
          </Tile>
        )}

        {show("expenditure") && (
          <Tile
            label="Activity"
            icon={<Footprints size={15} aria-hidden />}
            color={NUTRITION}
            href="/devices"
            className="lg:col-span-3"
            sub={activity ? `${fmt(activity.recentAvg)} steps a day` : "Needs step data"}
          >
            <Figure value={activity ? signed(activity.kcal) : "–"} unit={activity ? "kcal" : undefined} />
          </Tile>
        )}

        {show("balance") && (
          <Tile
            label="Balance"
            icon={<Activity size={15} aria-hidden />}
            color={NUTRITION}
            href="/progress?tab=nutrition"
            className="lg:col-span-3"
            sub={avg7 != null ? "7-day average" : "Log a few days of food"}
          >
            <Figure value={avg7 != null ? signed(Math.round(avg7 - s.tdee)) : "–"} unit={avg7 != null ? "kcal" : undefined} />
          </Tile>
        )}

        {show("goal") && (
          <Tile
            label="Goal pace"
            icon={<Target size={15} aria-hidden />}
            color={BODY}
            href="/strategy"
            className="lg:col-span-3"
            sub={s.rate != null ? `Plan is ${fmtRate(s.goalRate)}` : "Needs a week of weigh-ins"}
          >
            <Figure value={s.rate != null ? fmtRate(s.rate) : "–"} unit={s.rate != null ? "kg / wk" : undefined} />
          </Tile>
        )}

        {show("recovery") && (
          <Tile label="Sleep and recovery" icon={<Moon size={15} aria-hidden />} color={RECOVERY} href="/devices" className="col-span-2 lg:col-span-12">
            {hasRecovery ? (
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    ["Sleep", m.sleepMinutes != null ? fmtSleep(m.sleepMinutes) : "–", undefined],
                    ["HRV", m.hrv != null ? String(Math.round(m.hrv)) : "–", m.hrv != null ? "ms" : undefined],
                    ["Resting HR", m.restingHr != null ? String(Math.round(m.restingHr)) : "–", m.restingHr != null ? "bpm" : undefined],
                  ] as const
                ).map(([label, value, unit]) => (
                  <div key={label} className="min-w-0">
                    <div className="truncate text-[12px] text-faint">{label}</div>
                    <div className="mt-1 whitespace-nowrap"><Figure value={value} unit={unit} size="sm" /></div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[14px] text-muted">Nothing for last night yet.</p>
            )}
          </Tile>
        )}
      </div>

      {thisWeek && <SectionTitle>This week</SectionTitle>}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-3">
        {show("training") && (
          <Tile
            label="Training"
            icon={<Dumbbell size={15} aria-hidden />}
            color={TRAINING}
            action={<span className="num text-[12px] font-medium text-faint">{sessionsThisWeek} this week</span>}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[17px] font-semibold tracking-[-0.01em]">{open ? open.name : todays ? todays.name : nextDay ? nextDay.name : "No program yet"}</div>
                <div className="mt-0.5 truncate text-[13px] text-muted">{open ? "In progress" : todays ? "Done today" : nextDay ? "Up next" : "Generate one or log a one-off"}</div>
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

        {show("habits") && (
          <Tile label="Habits" icon={<CalendarCheck size={15} aria-hidden />} color={NUTRITION}>
            <div className="space-y-2.5">
              {(
                [
                  ["Weighed in", (d: string) => weighed.has(d)],
                  ["Food logged", (d: string) => (s.intake.get(d) ?? 0) > 0],
                ] as const
              ).map(([label, has]) => (
                <div key={label} className="flex items-center gap-3">
                  <span className="w-[5.5rem] shrink-0 text-[13px] text-muted">{label}</span>
                  <span className="flex min-w-0 flex-1 justify-between gap-1" role="img" aria-label={`${label} ${week.filter((d) => has(d)).length} of 7 days`}>
                    {week.map((d) => (
                      <span
                        key={d}
                        title={fmtDay(d)}
                        className={cx(
                          "grid aspect-square min-w-0 max-w-6 flex-1 place-items-center rounded-full text-[10px] font-semibold",
                          has(d) ? "bg-accent/20 text-accent-soft" : "bg-white/6 text-faint",
                          d === day && !has(d) && "ring-1 ring-inset ring-white/35",
                        )}
                      >
                        {fmtDay(d, { weekday: "narrow" })}
                      </span>
                    ))}
                  </span>
                  <span className="num w-7 shrink-0 text-right text-[13px] font-semibold">{week.filter((d) => has(d)).length}/7</span>
                </div>
              ))}
            </div>
          </Tile>
        )}

        {show("coach") && (
          <Tile
            label="Coach"
            icon={<Sparkles size={15} aria-hidden />}
            color={NUTRITION}
            href="/coach"
            sub={
              plan.program
                ? `${plan.items.filter((i) => i.status === "done").length} of ${plan.items.filter((i) => i.status !== "skipped").length} sessions done`
                : "Reviews your training, food, weight and sleep"
            }
          >
            <p className="line-clamp-2 text-[15px] font-semibold leading-snug">
              {plan.missed.length > 0
                ? `${plan.missed.length} planned ${plan.missed.length === 1 ? "session was" : "sessions were"} missed. Replan the week.`
                : report
                  ? report.headline
                  : plan.program
                    ? "Your week is on track."
                    : "Set up a program to get a planned week."}
            </p>
          </Tile>
        )}
      </div>
    </>
  );
}
