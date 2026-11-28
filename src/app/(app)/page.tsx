import Link from "next/link";
import { LineChart } from "@/components/charts";
import { Customise } from "@/components/dashboard/Customise";
import { TodayCard } from "@/components/dashboard/TodayCard";
import { WeightInput } from "@/components/food/FoodLog";
import { Badge, Card, LinkButton, PageHeader, Stat, cx, fmt } from "@/components/ui";
import { db } from "@/lib/db";
import { addDays, fmtDay, rangeDays, weekStart } from "@/lib/dates";
import { getNutritionState } from "@/lib/nutrition-data";
import { activityAdjustment } from "@/lib/wearables/activity";
import { fmtSleep, getDailyMetrics } from "@/lib/wearables/read";

const fmtRate = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}`;
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;

export default async function Dashboard() {
  const s = await getNutritionState();
  const { day, settings } = s;
  const monday = weekStart(day);
  const [metrics, program, sessions] = await Promise.all([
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
  const first = s.trend[0];

  // Habits this week.
  const week = rangeDays(monday, addDays(monday, 6));
  const weighed = new Set(s.weights.map((w) => w.date));

  // Recovery.
  const m = metrics.get(day) ?? metrics.get(addDays(day, -1));

  // Training.
  const open = sessions.find((x) => !x.finishedAt);
  const todays = sessions.find((x) => x.date === day && x.finishedAt);
  const lastProgramSession = sessions.find((x) => x.programDayId && program?.days.some((d) => d.id === x.programDayId));
  const nextDay = program?.days.length
    ? program.days[(program.days.findIndex((d) => d.id === lastProgramSession?.programDayId) + 1) % program.days.length]
    : null;
  const sessionsThisWeek = sessions.filter((x) => x.date >= monday && x.finishedAt).length;

  return (
    <>
      <PageHeader
        title={settings.name ? `Hi ${settings.name.split(" ")[0]}` : "Dashboard"}
        subtitle={fmtDay(day, { weekday: "long", day: "numeric", month: "long" })}
        actions={<Customise hidden={[...hidden]} />}
      />

      {!settings.onboarded && (
        <Card className="mb-4 border-accent/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Welcome to Ember</h2>
              <p className="text-sm text-muted">Add your details and goal so the app can set your starting calorie and macro targets.</p>
            </div>
            <LinkButton href="/settings" variant="primary">
              Set up profile
            </LinkButton>
          </div>
        </Card>
      )}
      {s.checkInDue && (
        <Card className="mb-4 border-accent/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Your weekly check-in is ready</h2>
              <p className="text-sm text-muted">Two quick steps to review last week and set next week&apos;s targets.</p>
            </div>
            <LinkButton href="/strategy/check-in" variant="primary">
              Check in
            </LinkButton>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <TodayCard eaten={s.todayTotals} targets={s.targets} />
          <WeightInput key={`${day}-${todayWeight}`} date={day} weight={todayWeight} />

          {show("expenditure") && (
            <Card title="Estimated expenditure" action={<Badge tone={s.estimate.status === "live" ? "accent" : "neutral"}>{s.estimate.status === "live" ? "From your data" : "Holding"}</Badge>}>
              <div className="grid grid-cols-2 gap-4">
                <Stat label="You burn about" value={fmt(s.tdee)} unit="kcal/day" />
                <Stat
                  label="Activity adjustment"
                  value={activity ? signed(activity.kcal) : "–"}
                  unit={activity ? "kcal" : undefined}
                  sub={activity ? `${fmt(activity.recentAvg)} steps/day lately vs ${fmt(activity.baselineAvg)} usual` : "Needs step data from a device"}
                />
              </div>
              <p className="mt-3 text-xs text-faint">
                {s.estimate.status === "live"
                  ? "Worked out from what you ate and how your trend weight moved over the last 14 days."
                  : s.tdeeSource === "last"
                    ? "Holding your last estimate until there are enough recent days with food and a weigh-in."
                    : "A formula-based starting point for now."}{" "}
                It gets more accurate after 2 to 3 weeks of consistent logging.
              </p>
            </Card>
          )}

          {show("balance") && (
            <Card title="Energy balance">
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Today so far" value={signed(Math.round(s.todayTotals.kcal - burn))} unit="kcal" sub={`${fmt(s.todayTotals.kcal)} eaten, about ${fmt(burn)} burned`} />
                <Stat
                  label="Last 7 days, daily average"
                  value={avg7 != null ? signed(Math.round(avg7 - s.tdee)) : "–"}
                  unit={avg7 != null ? "kcal" : undefined}
                  sub={avg7 != null ? `${fmt(avg7)} eaten vs ${fmt(s.tdee)} burned` : "Log a few days of food"}
                />
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {show("weight") && (
            <Card
              title="Trend weight"
              action={
                <Link href="/progress" className="text-xs text-accent-soft hover:underline">
                  More
                </Link>
              }
            >
              <div className="mb-2 flex items-end justify-between">
                <Stat label={s.hasWeighIns ? "Smoothed" : "From settings"} value={s.currentWeight.toFixed(1)} unit="kg" />
                {s.rate != null && <span className="text-sm tabular-nums text-muted">{fmtRate(s.rate)} kg/week</span>}
              </div>
              <LineChart
                height={170}
                unit=" kg"
                series={[
                  { name: "Weigh-ins", color: "#8ea2d8", dots: true, points: recent.map((p) => ({ x: p.date, y: p.weightKg })) },
                  { name: "Trend", color: "#f5a524", points: recent.map((p) => ({ x: p.date, y: Math.round(p.trend * 100) / 100 })) },
                ]}
              />
            </Card>
          )}

          {show("goal") && (
            <Card title="Goal progress">
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Planned" value={fmtRate(s.goalRate)} unit="kg/week" />
                <Stat label="Actual (trend)" value={s.rate != null ? fmtRate(s.rate) : "–"} unit={s.rate != null ? "kg/week" : undefined} sub={s.rate == null ? "Needs a week of weigh-ins" : undefined} />
              </div>
              {first && (
                <p className="mt-3 text-sm text-muted">
                  Since {fmtDay(first.date, { day: "numeric", month: "short" })} your trend has moved{" "}
                  <span className="tabular-nums text-fg">{fmtRate(s.currentWeight - first.trend)} kg</span> ({first.trend.toFixed(1)} → {s.currentWeight.toFixed(1)} kg).
                </p>
              )}
            </Card>
          )}

          {show("habits") && (
            <Card title="Habits this week">
              <div className="space-y-3">
                {(
                  [
                    ["Weighed in", (d: string) => weighed.has(d)],
                    ["Food logged", (d: string) => (s.intake.get(d) ?? 0) > 0],
                  ] as const
                ).map(([label, has]) => (
                  <div key={label}>
                    <div className="mb-1.5 flex justify-between text-sm">
                      <span className="text-muted">{label}</span>
                      <span className="tabular-nums text-muted">{week.filter((d) => has(d)).length}/7</span>
                    </div>
                    <div className="flex justify-between">
                      {week.map((d) => (
                        <span
                          key={d}
                          title={fmtDay(d)}
                          className={cx(
                            "grid h-8 w-8 place-items-center rounded-full border text-[11px]",
                            has(d) ? "border-accent/50 bg-accent/20 text-accent-soft" : "border-white/12 text-faint",
                            d === day && "ring-1 ring-white/40",
                          )}
                        >
                          {fmtDay(d, { weekday: "narrow" })}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {show("recovery") && (
            <Card
              title="Sleep and recovery"
              action={
                <Link href="/devices" className="text-xs text-accent-soft hover:underline">
                  Devices
                </Link>
              }
            >
              {m && (m.sleepMinutes != null || m.hrv != null || m.restingHr != null) ? (
                <div className="grid grid-cols-3 gap-4">
                  <Stat label="Sleep" value={m.sleepMinutes != null ? fmtSleep(m.sleepMinutes) : "–"} />
                  <Stat label="HRV" value={m.hrv != null ? Math.round(m.hrv) : "–"} unit={m.hrv != null ? "ms" : undefined} />
                  <Stat label="Resting HR" value={m.restingHr != null ? Math.round(m.restingHr) : "–"} unit={m.restingHr != null ? "bpm" : undefined} />
                </div>
              ) : (
                <p className="text-sm text-muted">
                  No sleep or HRV data for last night yet. Import from your devices or type it in on the{" "}
                  <Link href="/devices" className="text-accent-soft hover:underline">
                    Devices
                  </Link>{" "}
                  page.
                </p>
              )}
            </Card>
          )}

          {show("training") && (
            <Card title="Training" action={<span className="text-xs text-muted">{sessionsThisWeek} done this week</span>}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">{open ? open.name : todays ? todays.name : nextDay ? nextDay.name : "No program yet"}</div>
                  <div className="text-sm text-muted">
                    {open ? "In progress" : todays ? "Done today" : nextDay ? `Next up in ${program!.name}` : "Generate a program or log a one-off workout."}
                  </div>
                </div>
                <LinkButton href={open ? `/workouts/${open.id}` : todays ? `/workouts/${todays.id}` : nextDay ? "/workouts" : "/programs"}>
                  {open ? "Resume" : todays ? "Review" : nextDay ? "Start" : "Set up"}
                </LinkButton>
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
