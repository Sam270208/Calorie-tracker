import { cookies } from "next/headers";
import { AppShell, type SidebarData } from "@/components/AppShell";
import { db, hasDatabase } from "@/lib/db";
import { addDays, fmtDay, today, weekStart } from "@/lib/dates";
import { ensureSeed } from "@/lib/seed";
import { fmtSleep, getDailyMetrics } from "@/lib/wearables/read";

export const dynamic = "force-dynamic";
// One limit for every screen (photo estimates and coach reviews need the time),
// so the whole app runs as a single server function that stays warm together.
export const maxDuration = 120;

const GOAL_LABEL: Record<string, string> = { lose: "Losing", gain: "Gaining", maintain: "Maintaining" };

async function sidebarData(): Promise<SidebarData> {
  await ensureSeed();
  const day = today();
  const monday = weekStart(day);
  const [settings, program, sessions, metrics] = await Promise.all([
    db.userSettings.findUniqueOrThrow({ where: { id: 1 } }),
    db.program.findFirst({ where: { isActive: true }, include: { days: { orderBy: { dayIndex: "asc" } } } }),
    db.workoutSession.findMany({ where: { date: { gte: addDays(monday, -7) } }, orderBy: { date: "desc" }, take: 12 }),
    getDailyMetrics(addDays(day, -1), day),
  ]);

  const thisWeek = sessions.filter((s) => s.date >= monday);
  const week: SidebarData["week"] = [];
  if (program) {
    for (const d of program.days) {
      const done = thisWeek.find((s) => s.programDayId === d.id);
      week.push({
        key: `d${d.id}`,
        label: d.name,
        sub: done ? (done.finishedAt ? `Done ${fmtDay(done.date, { weekday: "short" })}` : "In progress") : "Scheduled",
        href: done ? `/workouts/${done.id}` : "/workouts",
        done: Boolean(done?.finishedAt),
      });
    }
  }
  for (const s of (program ? thisWeek.filter((s) => !s.programDayId) : sessions).slice(0, program ? 3 : 5)) {
    week.push({ key: `s${s.id}`, label: s.name, sub: fmtDay(s.date), href: `/workouts/${s.id}`, done: Boolean(s.finishedAt) });
  }

  const m = metrics.get(day) ?? metrics.get(addDays(day, -1));
  const recovery =
    m && (m.sleepMinutes != null || m.hrv != null)
      ? {
          sleep: m.sleepMinutes != null ? fmtSleep(m.sleepMinutes) : null,
          hrv: m.hrv != null ? `${Math.round(m.hrv)} ms` : null,
          when: metrics.has(day) ? "last night" : "yesterday",
        }
      : null;

  const goal =
    settings.goal === "maintain" ? "Maintaining weight" : `${GOAL_LABEL[settings.goal]} ${settings.targetRateKg} kg / week`;
  return { name: settings.name, goal, week, recovery, healthSync: Boolean(settings.ingestTokenHash) };
}

function SetupScreen({ message }: { message: string }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="glass max-w-md rounded-3xl p-7">
        <h1 className="text-xl font-semibold">Almost there</h1>
        <p className="mt-2 text-sm text-muted">{message}</p>
      </div>
    </main>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!hasDatabase()) {
    return <SetupScreen message="No database is connected yet. Add a Postgres database to the Vercel project (Storage → Create → Neon Postgres), then redeploy." />;
  }
  // Not awaited: the navigation paints immediately and these details stream in.
  const data = sidebarData().catch((e) => {
    console.error(e);
    return null;
  });
  const collapsed = (await cookies()).get("ember_sidebar")?.value === "collapsed";
  return (
    <AppShell data={data} initialCollapsed={collapsed}>
      {children}
    </AppShell>
  );
}
