import Link from "next/link";
import { Dumbbell, Flame, Footprints, Scale, UtensilsCrossed, Watch, type LucideIcon } from "lucide-react";
import { BarChart } from "@/components/charts";
import { EmptyState, LinkButton, SectionTitle, fmt } from "@/components/ui";
import { db } from "@/lib/db";
import { kcalToKj } from "@/lib/energy";
import { addDays, fmtDay, rangeDays, relativeDay, today } from "@/lib/dates";
import { getDayTotals } from "@/lib/nutrition-data";
import { getDailyMetrics } from "@/lib/wearables/read";

type Event = { key: string; date: string; order: number; icon: LucideIcon; color: string; title: string; detail: string; href?: string };

/**
 * Activity tab: 30 days of steps and active energy, the last four weeks of
 * training split by workout, and one feed of everything recently logged.
 */
export async function ActivityInsights() {
  const day = today();
  const from = addDays(day, -29);
  const [metrics, sessions, weights, imported, food] = await Promise.all([
    getDailyMetrics(from, day),
    db.workoutSession.findMany({
      where: { date: { gte: addDays(day, -27) }, finishedAt: { not: null } },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      select: { id: true, date: true, name: true, durationMin: true, exercises: { select: { _count: { select: { setLogs: true } } } } },
    }),
    db.weightLog.findMany({ orderBy: { date: "desc" }, take: 6 }),
    db.importedWorkout.findMany({ orderBy: [{ date: "desc" }, { startAt: "desc" }], take: 6 }),
    getDayTotals(addDays(day, -13), day),
  ]);
  const days = rangeDays(from, day);
  const series = (k: string) => days.filter((d) => metrics.get(d)?.[k] != null).map((d) => ({ x: d, y: Math.round(metrics.get(d)![k]) }));
  const steps = series("steps");
  // Stored in kcal, shown in kJ.
  const energy = series("activeKcal").map((d) => ({ x: d.x, y: Math.round(kcalToKj(d.y)) }));

  // Weekly split by workout: sessions and sets per workout name (Push / Pull / Legs for a PPL program).
  const byType = new Map<string, { sessions: number; sets: number }>();
  for (const s of sessions) {
    const t = byType.get(s.name) ?? { sessions: 0, sets: 0 };
    t.sessions += 1;
    t.sets += s.exercises.reduce((n, e) => n + e._count.setLogs, 0);
    byType.set(s.name, t);
  }
  const types = [...byType].sort((a, b) => b[1].sets - a[1].sets);
  const maxSets = Math.max(1, ...types.map(([, t]) => t.sets));

  const events: Event[] = [
    ...sessions.slice(0, 8).map((s) => {
      const sets = s.exercises.reduce((n, e) => n + e._count.setLogs, 0);
      return { key: `s${s.id}`, date: s.date, order: 3, icon: Dumbbell, color: "var(--color-carbs)", title: s.name, detail: `${sets} sets${s.durationMin ? ` · ${s.durationMin} min` : ""}`, href: `/workouts/${s.id}` };
    }),
    ...imported.map((w) => ({ key: `i${w.id}`, date: w.date, order: 2, icon: Watch, color: "var(--color-protein)", title: w.type, detail: `${Math.round(w.durationMinutes)} min${w.calories != null ? ` · ${Math.round(w.calories)} kcal` : ""}` })),
    ...weights.map((w) => ({ key: `w${w.date}`, date: w.date, order: 1, icon: Scale, color: "var(--color-protein)", title: "Weighed in", detail: `${w.weightKg.toFixed(1)} kg`, href: "/progress" })),
    ...[...food].filter(([, t]) => t.kcal > 0).map(([d, t]) => ({ key: `f${d}`, date: d, order: 0, icon: UtensilsCrossed, color: "var(--color-accent-soft)", title: "Food logged", detail: `${fmt(t.kcal)} kcal · ${fmt(t.protein)} g protein`, href: `/food?date=${d}` })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.order - a.order)
    .slice(0, 10);

  if (steps.length === 0 && energy.length === 0 && events.length === 0) {
    return (
      <EmptyState title="Nothing logged yet" action={<LinkButton href="/workouts" variant="primary">Start a workout</LinkButton>}>
        Workouts, weigh-ins, food and device data all show up here as they are logged.
      </EmptyState>
    );
  }

  const chart = (title: string, icon: React.ReactNode, color: string, tint: string, data: { x: string; y: number }[], unit: string) => (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color }}>
          {icon} {title}
        </h3>
        {data.length > 0 && (
          <span className="num text-[13px] text-muted">
            {fmt(data.reduce((a, d) => a + d.y, 0) / data.length)}
            {unit} a day
          </span>
        )}
      </div>
      {data.length >= 2 ? (
        <BarChart data={data} unit={unit} color={tint} height={150} />
      ) : (
        <div className="grid h-24 place-items-center rounded-2xl bg-white/4 px-4 text-center text-[13px] text-muted">{data.length === 1 ? `One day so far: ${fmt(data[0].y)}${unit}. The chart draws from the second day.` : "No data yet"}</div>
      )}
    </section>
  );

  return (
    <div>
      <SectionTitle>Last 30 days</SectionTitle>
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        {chart("Active energy", <Flame size={15} aria-hidden />, "var(--color-accent-soft)", "#ff9f0a", energy, " kJ")}
        {chart("Steps", <Footprints size={15} aria-hidden />, "var(--color-carbs)", "#30d158", steps, " steps")}
      </div>

      <SectionTitle action={<span className="text-[13px] text-faint">Last 4 weeks</span>}>By workout</SectionTitle>
      {types.length === 0 ? (
        <p className="rounded-2xl bg-white/4 px-4 py-5 text-center text-[13px] text-muted">No finished workouts in the last four weeks.</p>
      ) : (
        <ul className="card space-y-3.5 p-4 sm:p-5">
          {types.map(([name, t]) => (
            <li key={name}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[15px] font-semibold">{name}</span>
                <span className="num shrink-0 text-[13px] text-muted">
                  {t.sessions} {t.sessions === 1 ? "session" : "sessions"} · {t.sets} sets
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/8" role="img" aria-label={`${name}: ${t.sets} sets`}>
                <div className="h-full rounded-full bg-carbs" style={{ width: `${(t.sets / maxSets) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle>Recent activity</SectionTitle>
      {events.length === 0 ? (
        <p className="rounded-2xl bg-white/4 px-4 py-5 text-center text-[13px] text-muted">Nothing logged yet.</p>
      ) : (
        <ul className="rows">
          {events.map((e) => {
            const Icon = e.icon;
            const inner = (
              <>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/7" style={{ color: e.color }}>
                  <Icon size={16} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{e.title}</span>
                  <span className="num block truncate text-[12px] text-muted">{e.detail}</span>
                </span>
                <span className="shrink-0 text-[12px] text-faint">{relativeDay(e.date) === fmtDay(e.date) ? fmtDay(e.date, { weekday: "short", day: "numeric", month: "short" }) : relativeDay(e.date)}</span>
              </>
            );
            return (
              <li key={e.key}>
                {e.href ? (
                  <Link href={e.href} className="-mx-2 flex min-h-[56px] items-center gap-3 rounded-xl px-2 transition-colors hover:bg-white/5">
                    {inner}
                  </Link>
                ) : (
                  <div className="flex min-h-[56px] items-center gap-3">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
