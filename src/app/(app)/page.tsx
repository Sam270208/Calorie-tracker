import Link from "next/link";
import { Activity, ChevronRight, Flame, HeartPulse, Moon, Scale, Sparkles, Target } from "lucide-react";
import { ActivityCard } from "@/components/dashboard/ActivityRings";
import { Customise } from "@/components/dashboard/Customise";
import { HabitTracker, type Habit } from "@/components/dashboard/HabitTracker";
import { HeartChart } from "@/components/dashboard/HeartChart";
import { MetricCarousel, type Metric } from "@/components/dashboard/MetricCarousel";
import { MorningCheck } from "@/components/dashboard/MorningCheck";
import { SleepCard } from "@/components/dashboard/SleepCard";
import { StatCard } from "@/components/dashboard/StatCard";
import { TodayCard } from "@/components/dashboard/TodayCard";
import { TrendChart } from "@/components/dashboard/TrendChart";
import { WeekAgenda } from "@/components/dashboard/WeekAgenda";
import { GoalRings, WeekBars, type Goal } from "@/components/dashboard/WeekTiles";
import { WeightInput } from "@/components/food/WeightInput";
import { Figure, PageHeader, Ring, SectionTitle, Tile, fmt } from "@/components/ui";
import { hasAI } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { addDays, fmtDay, nowTime, rangeDays, today, weekStart } from "@/lib/dates";
import { fmtKj, kcalToKj } from "@/lib/energy";
import { goalProgress } from "@/lib/goal";
import { estimateTdee, trendOn } from "@/lib/nutrition";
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
  const [s, plan, check, report, metrics, sessions, trained, recentFood] = await Promise.all([
    getNutritionState(day),
    syncPlan(day),
    getMorningCheck(day),
    db.coachReport.findFirst({ where: { status: { not: "dismissed" } }, orderBy: { id: "desc" }, select: { headline: true, status: true } }),
    getDailyMetrics(addDays(day, -30), day),
    db.workoutSession.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 10 }),
    db.workoutSession.findMany({ where: { date: { gte: addDays(day, -29) }, finishedAt: { not: null } }, select: { date: true } }),
    db.foodLogEntry.findMany({ where: { foodId: { not: null } }, orderBy: { id: "desc" }, take: 60, select: { foodId: true, name: true, grams: true, kcal: true } }),
  ]);
  // Quick add: the four foods logged most recently, each at the amount used last time.
  const quickFoods = recentFood.filter((r, i, all) => all.findIndex((x) => x.foodId === r.foodId) === i).slice(0, 4).map((r) => ({ foodId: r.foodId as number, name: r.name, grams: r.grams, kcal: r.kcal }));
  const { settings } = s;
  const program = plan.program;
  const hidden = new Set(Array.isArray(settings.dashboardCards) ? (settings.dashboardCards as string[]) : []);
  const show = (id: string) => !hidden.has(id);

  // Greeting follows my local clock, like every date in the app.
  const hour = Number(nowTime().slice(0, 2));
  const partOfDay = hour < 5 ? "evening" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const firstName = settings.name.trim().split(/\s+/)[0];

  // Activity adjustment from steps (an expenditure modifier, shown separately).
  const steps = [...metrics].filter(([, m]) => m.steps != null).map(([date, m]) => ({ date, value: m.steps }));
  const activity = activityAdjustment({ steps, weightKg: s.currentWeight, today: day });
  const yesterday = addDays(day, -1);
  const stepsDay = metrics.get(day)?.steps != null ? day : metrics.get(yesterday)?.steps != null ? yesterday : null;
  const activeDay = metrics.get(day)?.activeKcal != null ? day : metrics.get(yesterday)?.activeKcal != null ? yesterday : null;
  const activeHistory = [...metrics].filter(([d, m]) => d !== activeDay && m.activeKcal != null).map(([, m]) => m.activeKcal);
  const activeUsual = activeHistory.length >= 3 ? activeHistory.reduce((a, b) => a + b, 0) / activeHistory.length : null;
  // Until there is a week of steps for a proper baseline, a full ring is my average over the other days so far.
  const otherSteps = steps.filter((x) => x.date !== stepsDay && x.value > 0).map((x) => x.value);
  const stepsSoFar = otherSteps.length ? Math.round(otherSteps.reduce((a, b) => a + b, 0) / otherSteps.length) : null;

  // Energy balance over the last 7 complete, fully logged days.
  const last7 = rangeDays(addDays(day, -7), addDays(day, -1))
    .map((d) => (s.excluded.has(d) ? 0 : (s.intake.get(d) ?? 0)))
    .filter((k) => k > 0);
  const avg7 = last7.length ? last7.reduce((a, b) => a + b, 0) / last7.length : null;

  // Hero chart: 60 days of trend weight and weigh-ins. Expenditure is the same
  // estimate the app already uses, simply asked for each of the last three weeks.
  const weighIn = new Map(s.weights.map((w) => [w.date, w.weightKg]));
  const burnFrom = addDays(day, -21);
  const trendPoints = rangeDays(addDays(day, -60), day).map((d) => {
    const t = trendOn(s.trend, d);
    const est = d >= burnFrom ? estimateTdee({ intake: s.intake, excluded: s.excluded, trend: s.trend, today: d }) : null;
    return { date: d, weight: weighIn.get(d) ?? null, trend: t != null ? Math.round(t * 100) / 100 : null, burn: est?.status === "live" ? est.tdee : null };
  });
  const todayWeight = weighIn.get(day) ?? null;

  // Goal weight: how far along, how far to go, and when at this pace.
  const goalW = settings.goalWeightKg != null ? goalProgress({ goalKg: settings.goalWeightKg, startKg: settings.goalStartKg, currentKg: s.currentWeight, rate: s.rate, planRate: s.goalRate, today: day }) : null;

  // This week.
  const week = rangeDays(monday, addDays(monday, 6));
  const weekDays = week.map((d) => ({ date: d, letter: fmtDay(d, { weekday: "narrow" }), isToday: d === day, future: d > day }));
  const weekWeights = week.map((d) => weighIn.get(d) ?? null);
  const weekKcals = week.map((d) => ((s.intake.get(d) ?? 0) > 0 ? (s.intake.get(d) as number) : null));
  const weighedCount = weekWeights.filter((v) => v != null).length;
  const loggedCount = weekKcals.filter((v) => v != null).length;

  // Recovery.
  const m = metrics.get(day) ?? metrics.get(yesterday);
  const month = rangeDays(addDays(day, -29), day);
  const nights = month.map((d) => {
    const x = metrics.get(d);
    return { date: d, total: x?.sleepMinutes ?? null, deep: x?.sleepDeepMinutes ?? null, rem: x?.sleepRemMinutes ?? null };
  });
  const heart = month.map((d) => ({ date: d, hrv: metrics.get(d)?.hrv ?? null, rhr: metrics.get(d)?.restingHr ?? null }));
  const sleepPart = check.parts.find((x) => x.key === "sleep");

  // Training.
  const open = sessions.find((x) => !x.finishedAt);
  const sessionsThisWeek = sessions.filter((x) => x.date >= monday && x.finishedAt).length;
  const planned = plan.items.filter((i) => i.status !== "skipped");
  const plannedDone = planned.filter((i) => i.status === "done").length;
  const live = s.estimate.status === "live";

  // Habit tracker: a month of ticks per habit, straight from what was logged.
  const trainedOn = new Set(trained.map((x) => x.date));
  const habitDays = (has: (d: string) => boolean) => month.map(has);
  const streakOf = (days: boolean[]) => {
    // Today still being open does not break a streak: count back from yesterday then.
    let i = days.length - 1;
    if (!days[i]) i--;
    let n = 0;
    while (i >= 0 && days[i]) {
      n++;
      i--;
    }
    return n;
  };
  const habit = (id: Habit["id"], label: string, tint: string, href: string, cta: string, has: (d: string) => boolean): Habit => {
    const days = habitDays(has);
    return { id, label, tint, href, cta, days, streak: streakOf(days) };
  };
  const trainedThisWeek = week.filter((d) => trainedOn.has(d)).length;
  const habits: Habit[] = [
    habit("weigh", "Weigh in", "100 210 255", show("weight") ? "#weigh-in" : "/progress", "Weigh in", (d) => weighIn.has(d)),
    habit("food", "Log food", "255 159 10", "/food", "Log food", (d) => (s.intake.get(d) ?? 0) > 0),
    { ...habit("train", "Train", "48 209 88", "/workouts", "Start", (d) => trainedOn.has(d)), note: `${trainedThisWeek} ${trainedThisWeek === 1 ? "session" : "sessions"} this week` },
    habit("sleep", "Sleep logged", "125 122 255", "/devices?log=sleep#by-hand", "Log sleep", (d) => metrics.get(d)?.sleepMinutes != null),
  ];

  // Carousel cards (phone): the same readings as the cards below, each with its last 30 days.
  const lastOf = (k: string) => [...month].reverse().map((d) => metrics.get(d)?.[k]).find((v) => v != null) ?? null;
  const seriesOf = (k: string) => month.map((d) => metrics.get(d)?.[k] ?? null);
  const daysOf = (k: string) => seriesOf(k).filter((v) => v != null).length;
  const span = (k: string) => (daysOf(k) === 0 ? "No data yet" : `${daysOf(k)} ${daysOf(k) === 1 ? "day" : "days"} of readings`);
  const [cHrv, cRhr, cSleep, cSteps] = [lastOf("hrv"), lastOf("restingHr"), lastOf("sleepMinutes"), lastOf("steps")];
  const carousel: Metric[] = [
    { id: "hrv", label: "HRV", value: cHrv != null ? String(Math.round(cHrv)) : "–", unit: cHrv != null ? "ms" : undefined, tint: "255 100 130", series: seriesOf("hrv"), caption: span("hrv"), href: "/progress?tab=recovery" },
    { id: "rhr", label: "Resting HR", value: cRhr != null ? String(Math.round(cRhr)) : "–", unit: cRhr != null ? "bpm" : undefined, tint: "255 100 130", series: seriesOf("restingHr"), caption: span("restingHr"), href: "/progress?tab=recovery", bpm: cRhr },
    { id: "sleep", label: "Sleep", value: cSleep != null ? fmtSleep(cSleep) : "–", tint: "125 122 255", series: seriesOf("sleepMinutes"), caption: span("sleepMinutes"), href: "/progress?tab=recovery" },
    { id: "steps", label: "Steps", value: cSteps != null ? fmt(cSteps) : "–", tint: "255 159 10", series: seriesOf("steps"), caption: span("steps"), href: "/progress?tab=activity" },
  ];

  // Goal rings: the week's targets, each from numbers the app already has.
  const onPace = s.rate != null && (s.goalRate === 0 ? Math.abs(s.rate) < 0.1 : Math.sign(s.rate) === Math.sign(s.goalRate));
  const goals: Goal[] = [];
  if (show("habits")) {
    goals.push({ label: "Weighed", value: weighedCount, max: 7, text: `${weighedCount}/7`, color: ["#64d2ff", "#a5e4ff"] });
    goals.push({ label: "Food logged", value: loggedCount, max: 7, text: `${loggedCount}/7`, color: ["#ff9f0a", "#ffcb52"] });
  }
  if (show("training")) {
    const target = planned.length || program?.daysPerWeek || 0;
    const doneCount = planned.length ? plannedDone : sessionsThisWeek;
    goals.push({ label: "Sessions", value: doneCount, max: target, text: target ? `${doneCount}/${target}` : String(doneCount), color: ["#30d158", "#7ee6a0"] });
  }
  if (show("goal")) {
    const pct = s.rate != null && s.goalRate !== 0 ? Math.max(0, s.rate / s.goalRate) : null;
    goals.push({
      label: "Goal pace",
      value: pct ?? (onPace ? 1 : 0),
      max: 1,
      text: pct != null ? `${Math.round(pct * 100)}%` : s.rate != null ? fmtRate(s.rate) : "–",
      color: ["#bf5af2", "#dc9cf8"],
      sub: s.rate != null ? `${fmtRate(s.rate)} of ${fmtRate(s.goalRate)}` : "Needs weigh-ins",
    });
  }

  const trends = ["weight", "expenditure", "balance"].some(show);
  const body = ["expenditure", "recovery"].some(show);
  const thisWeek = goals.length > 0 || show("coach");

  return (
    <>
      <PageHeader
        eyebrow={fmtDay(day, { weekday: "long", day: "numeric", month: "long" })}
        title={`Good ${partOfDay}${firstName ? `, ${firstName}` : ""}`}
        actions={<Customise hidden={[...hidden]} />}
      />

      {!settings.onboarded && <Banner title="Add your details to get your targets" href="/settings" cta="Set up" />}
      {s.checkInDue && <Banner title="Weekly check-in is ready" href="/strategy/check-in" cta="Check in" />}

      {/* Overview: the four numbers that answer "how am I doing". */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {show("readiness") && (
          <StatCard
            index={0}
            label="Readiness"
            icon={<HeartPulse size={14} aria-hidden />}
            color={RECOVERY}
            value={check.score ?? "–"}
            unit={check.score != null ? "/ 100" : undefined}
            tone={check.level === "ready" ? "good" : "plain"}
            sub={check.score != null ? check.headline : "No data yet"}
            subGood={check.level === "ready"}
            href="/devices"
          />
        )}
        <StatCard
          index={1}
          label="Energy"
          icon={<Flame size={14} aria-hidden />}
          color={NUTRITION}
          value={fmtKj(s.todayTotals.kcal)}
          tone="accent"
          sub={`of ${fmtKj(s.targets.calories)} kJ`}
          href="/food"
        />
        {show("weight") && (
          <StatCard
            index={2}
            label={s.hasWeighIns ? "Trend weight" : "Starting weight"}
            icon={<Scale size={14} aria-hidden />}
            color={BODY}
            value={s.currentWeight.toFixed(1)}
            unit="kg"
            sub={s.rate != null ? `${fmtRate(s.rate)} kg / week` : s.hasWeighIns ? "Needs a week of weigh-ins" : "From settings"}
            subGood={onPace}
            href="/progress"
          />
        )}
        {show("recovery") && (
          <StatCard
            index={3}
            label="Sleep"
            icon={<Moon size={14} aria-hidden />}
            color={RECOVERY}
            value={m?.sleepMinutes != null ? fmtSleep(m.sleepMinutes) : "–"}
            tone={sleepPart && sleepPart.score >= 85 ? "good" : "plain"}
            sub={m?.sleepMinutes == null ? "No data yet" : metrics.get(day)?.sleepMinutes != null ? "Last night" : "The night before"}
            href="/devices"
          />
        )}
      </div>

      {/* Today: energy and macros, then readiness and what to do about it. */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:mt-4 sm:gap-4 lg:grid-cols-12">
        <div className={show("readiness") ? "lg:col-span-7" : "lg:col-span-12"}>
          <TodayCard eaten={s.todayTotals} targets={s.targets} date={day} aiEnabled={hasAI()} quick={quickFoods} />
        </div>
        {show("readiness") && (
          <div className="lg:col-span-5">
            <MorningCheck check={check} plan={plan} canSync={Boolean(settings.ingestTokenHash)} />
          </div>
        )}
      </div>

      {trends && <SectionTitle>Trends</SectionTitle>}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
        {show("weight") && (
          <section className="card col-span-2 flex flex-col p-4 sm:p-5 lg:col-span-8 lg:row-span-2">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: BODY }}>
                <Scale size={15} aria-hidden /> Trend weight
              </h3>
              <Link href="/progress" aria-label="Weight history" className="-mr-1.5 -mt-1.5 grid h-9 w-9 place-items-center rounded-full text-faint hover:bg-white/8 hover:text-fg">
                <ChevronRight size={16} />
              </Link>
            </div>
            <TrendChart points={trendPoints} goalKg={settings.goalWeightKg} />
            {goalW ? (
              <Link href="/settings" className="mt-3 flex items-center gap-3 rounded-2xl bg-white/4 px-3 py-2.5 transition hover:bg-white/7" aria-label="Goal weight">
                <Ring value={goalW.pct ?? 0} max={1} size={46} stroke={5} from="#bf5af2" to="#dc9cf8">
                  <span className="num text-[11px] font-semibold leading-none">{goalW.pct != null ? `${Math.round(goalW.pct * 100)}%` : "–"}</span>
                </Ring>
                <span className="min-w-0 flex-1">
                  <span className="num block truncate text-[15px] font-semibold">
                    {goalW.reached ? "Goal reached" : `${goalW.toGoKg.toFixed(1)} kg to go`}
                    <span className="font-sans text-[13px] font-normal text-muted">{` ${goalW.reached ? `${goalW.goalKg.toFixed(1)} kg` : `to ${goalW.goalKg.toFixed(1)} kg`}`}</span>
                  </span>
                  <span className="num block truncate text-[12px] text-faint">
                    {goalW.reached
                      ? "Switch your goal to Maintain to hold it"
                      : goalW.eta
                        ? `${goalW.basis === "pace" ? "On pace for" : "At your planned rate:"} ${fmtDay(goalW.eta, { day: "numeric", month: "short", year: "numeric" })}`
                        : s.goalRate === 0
                          ? "No date while your goal is Maintain"
                          : "No date yet. Needs a steady trend towards it"}
                  </span>
                </span>
              </Link>
            ) : (
              <Link href="/settings" className="mt-2 flex h-9 items-center gap-1.5 text-[13px] font-medium text-faint hover:text-fg">
                <Target size={14} aria-hidden /> Set a goal weight <ChevronRight size={14} aria-hidden />
              </Link>
            )}
            <div id="weigh-in" className="mt-3 scroll-mt-6 border-t border-line pt-3">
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
            className="lg:col-span-4"
            sub={live ? "From your own data" : s.tdeeSource === "last" ? "Last estimate" : "Starting estimate"}
          >
            <Figure value={fmtKj(s.tdee)} unit="kJ" />
          </Tile>
        )}

        {show("balance") && (
          <Tile
            label="Balance"
            icon={<Activity size={15} aria-hidden />}
            color={NUTRITION}
            href="/progress?tab=nutrition"
            className="lg:col-span-4"
            sub={avg7 != null ? "7-day average" : "Log a few days of food"}
          >
            <Figure value={avg7 != null ? signed(Math.round(kcalToKj(avg7 - s.tdee))) : "–"} unit={avg7 != null ? "kJ" : undefined} />
          </Tile>
        )}
      </div>

      {body && <SectionTitle>Activity and recovery</SectionTitle>}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
        {show("expenditure") && (
          <div className="lg:col-span-5">
            <ActivityCard
              steps={stepsDay ? metrics.get(stepsDay)!.steps : null}
              stepsLabel={stepsDay === day ? "Today" : "Yesterday"}
              usual={activity?.baselineAvg ?? stepsSoFar}
              usualLabel={activity ? "your usual" : `your average so far, ${otherSteps.length} ${otherSteps.length === 1 ? "day" : "days"}`}
              recentAvg={activity?.recentAvg ?? null}
              kcal={activity?.kcal ?? null}
              activeKcal={activeDay ? metrics.get(activeDay)!.activeKcal : null}
              activeUsual={activeUsual}
            />
          </div>
        )}
        {/* Phone: the readings as a row to swipe. Wider screens get the full heart chart instead. */}
        {show("recovery") && <MetricCarousel metrics={carousel} className="lg:hidden" />}
        {show("recovery") && (
          <section className={`card hidden p-4 sm:p-5 lg:block ${show("expenditure") ? "lg:col-span-7" : "lg:col-span-12"}`}>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-heart">
                <HeartPulse size={15} aria-hidden /> Heart
              </h3>
            </div>
            <HeartChart points={heart} />
          </section>
        )}
        {show("recovery") && (
          <div className="lg:col-span-12">
            <SleepCard nights={nights} lastNight={metrics.get(day)?.sleepMinutes != null} />
          </div>
        )}
      </div>

      {thisWeek && <SectionTitle>This week</SectionTitle>}
      <div className="space-y-3 sm:space-y-4">
        {show("habits") && <HabitTracker habits={habits} letters={month.map((d) => fmtDay(d, { weekday: "narrow" }))} weekFrom={month.indexOf(monday)} />}
        {goals.length > 0 && <GoalRings goals={goals} />}
        {/* The bar tiles only earn their space once there is something this week to draw. */}
        {show("habits") && weighedCount + loggedCount > 0 && <WeekBars days={weekDays} weights={weekWeights} kcals={weekKcals} target={s.targets.calories} />}
        <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
          {show("training") && (
            <div className={show("coach") ? "lg:col-span-7" : "lg:col-span-12"}>
              <WeekAgenda plan={plan} week={week} open={open ? { id: open.id, name: open.name } : null} />
            </div>
          )}
          {show("coach") && (
            <Tile
              label="Coach"
              icon={<Sparkles size={15} aria-hidden />}
              color={NUTRITION}
              href="/coach"
              className={show("training") ? "lg:col-span-5" : "lg:col-span-12"}
              sub={plan.program ? `${plannedDone} of ${planned.length} sessions done` : "Reviews your training, food, weight and sleep"}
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
      </div>
    </>
  );
}
