import Link from "next/link";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { Submit } from "@/components/client";
import { Badge, Card, EmptyState, Field, Input, LinkButton, PageHeader, Select, cx } from "@/components/ui";
import { db } from "@/lib/db";
import { addDays, fmtDay, today, weekday } from "@/lib/dates";
import { sessionPlan } from "@/lib/training";
import { startOneOff, startProgramSession } from "./actions";
import { nextProgramDayId } from "./data";

export const metadata = { title: "Workouts" };

const PROVIDER_LABEL: Record<string, string> = { hume: "Hume Band", luna: "Luna Ring", apple_health: "Apple Health", spike: "Spike", manual: "Manual" };

export default async function WorkoutsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const day = today();
  const { month: monthParam } = await searchParams;
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : day.slice(0, 7);
  const first = `${month}-01`;
  const nextMonth = addDays(first, 32).slice(0, 7);
  const prevMonth = addDays(first, -1).slice(0, 7);
  const last = addDays(`${nextMonth}-01`, -1);

  const [program, gyms, inProgress, sessions, imported] = await Promise.all([
    db.program.findFirst({ where: { isActive: true }, include: { days: { orderBy: { dayIndex: "asc" }, include: { _count: { select: { exercises: true } } } } } }),
    db.gymProfile.findMany({ orderBy: { id: "asc" } }),
    db.workoutSession.findFirst({ where: { finishedAt: null }, orderBy: { id: "desc" } }),
    db.workoutSession.findMany({
      where: { date: { gte: first, lte: last } },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      include: { exercises: { include: { exercise: { select: { name: true } }, _count: { select: { setLogs: true } } }, orderBy: { order: "asc" } } },
    }),
    db.importedWorkout.findMany({ where: { date: { gte: first, lte: last } }, orderBy: [{ date: "desc" }, { startAt: "desc" }] }),
  ]);
  const nextDayId = program ? await nextProgramDayId(program) : null;
  const plan = program ? sessionPlan(program, day, await db.workoutSession.count({ where: { programDay: { programId: program.id } } })) : null;
  const defaultGym = program?.gymProfileId ?? gyms.find((g) => g.isDefault)?.id ?? gyms[0]?.id ?? "";

  const gymSelect = (
    <Field label="Gym">
      <Select name="gymProfileId" defaultValue={defaultGym}>
        {gyms.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </Select>
    </Field>
  );

  // Calendar cells, Monday first.
  const lead = (weekday(first) + 6) % 7;
  const daysInMonth = Number(last.slice(8));
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const byDay = new Map<string, number>();
  for (const s of sessions) if (!byDay.has(s.date)) byDay.set(s.date, s.id);
  const importDays = new Set(imported.map((w) => w.date));

  return (
    <>
      <PageHeader title="Workouts" subtitle="Start a session, or look back at what you've done." actions={<LinkButton href="/programs">Programs</LinkButton>} />

      {inProgress && (
        <Card className="mb-4 border-accent/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-muted">In progress · {fmtDay(inProgress.date)}</div>
              <div className="text-lg font-semibold">{inProgress.name}</div>
            </div>
            <LinkButton href={`/workouts/${inProgress.id}`} variant="primary" size="lg">
              <Play size={17} aria-hidden /> Resume
            </LinkButton>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={program ? program.name : "Program workout"}>
          {program && program.days.length > 0 ? (
            <form action={startProgramSession} className="space-y-3">
              {plan && <p className="text-xs text-muted">{plan.label}</p>}
              <fieldset className="space-y-1.5">
                <legend className="sr-only">Program day</legend>
                {program.days.map((d) => (
                  <label key={d.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-3 transition hover:bg-white/6 has-[:checked]:border-accent/40 has-[:checked]:bg-accent/10">
                    <input type="radio" name="programDayId" value={d.id} defaultChecked={d.id === nextDayId} className="h-5 w-5 accent-amber-400" />
                    <span className="flex-1 font-medium">{d.name}</span>
                    {d.id === nextDayId && <Badge tone="accent">Up next</Badge>}
                    <span className="text-xs text-faint">{d._count.exercises} exercises</span>
                  </label>
                ))}
              </fieldset>
              {gymSelect}
              <Submit size="lg" className="w-full" pendingText="Starting…">
                <Play size={17} aria-hidden /> Start workout
              </Submit>
            </form>
          ) : (
            <EmptyState title="No active program" action={<LinkButton href="/programs" variant="primary">Choose a program</LinkButton>}>
              Generate or build a program and make it active to get your days here.
            </EmptyState>
          )}
        </Card>

        <Card title="One-off workout">
          <form action={startOneOff} className="space-y-3">
            <Field label="Name">
              <Input name="name" placeholder="e.g. Hotel gym session" />
            </Field>
            {gymSelect}
            <Submit variant="soft" size="lg" className="w-full" pendingText="Starting…">
              Start empty workout
            </Submit>
            <p className="text-xs text-faint">Add exercises as you go. No program needed.</p>
          </form>
        </Card>
      </div>

      <Card
        className="mt-4"
        title="History"
        action={
          <div className="flex items-center gap-1 text-sm">
            <Link href={`/workouts?month=${prevMonth}`} aria-label="Previous month" className="rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-fg">
              <ChevronLeft size={18} />
            </Link>
            <span className="min-w-28 text-center font-medium">{fmtDay(first, { month: "long", year: "numeric" })}</span>
            <Link href={`/workouts?month=${nextMonth}`} aria-label="Next month" className="rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-fg">
              <ChevronRight size={18} />
            </Link>
          </div>
        }
      >
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <div key={i} className="pb-1 text-faint">
              {d}
            </div>
          ))}
          {cells.map((c, i) => {
            if (!c) return <div key={i} />;
            const sid = byDay.get(c);
            const inner = (
              <>
                <span className="tabular-nums">{Number(c.slice(8))}</span>
                <span className="flex h-1.5 gap-0.5">
                  {sid && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                  {importDays.has(c) && <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />}
                </span>
              </>
            );
            const cls = cx("flex aspect-square flex-col items-center justify-center gap-1 rounded-xl text-sm", c === day && "border border-white/25", sid ? "bg-accent/12 font-semibold text-fg hover:bg-accent/20" : "text-muted");
            return sid ? (
              <Link key={i} href={`/workouts/${sid}`} className={cls} aria-label={`Workout on ${fmtDay(c)}`}>
                {inner}
              </Link>
            ) : (
              <div key={i} className={cls}>
                {inner}
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex gap-4 text-xs text-faint">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Logged here
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-300" /> Imported from a device
          </span>
        </div>

        <ul className="mt-4 space-y-2">
          {sessions.map((s) => {
            const sets = s.exercises.reduce((n, e) => n + e._count.setLogs, 0);
            return (
              <li key={s.id}>
                <Link href={`/workouts/${s.id}`} className="block rounded-2xl border border-line bg-white/3 p-3.5 transition hover:bg-white/8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{s.name}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted">
                      {!s.finishedAt && <Badge tone="accent">In progress</Badge>}
                      {s.isDeload && <Badge tone="cool">Deload</Badge>}
                      {fmtDay(s.date)}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-sm text-muted">
                    {sets} sets{s.durationMin ? ` · ${s.durationMin} min` : ""}
                    {s.exercises.length ? ` · ${s.exercises.map((e) => e.exercise.name).join(", ")}` : ""}
                  </div>
                </Link>
              </li>
            );
          })}
          {sessions.length === 0 && <li className="py-4 text-center text-sm text-faint">No workouts logged this month.</li>}
        </ul>

        {imported.length > 0 && (
          <>
            <h3 className="mb-2 mt-5 text-sm font-medium text-muted">Imported sessions</h3>
            <ul className="space-y-2">
              {imported.map((w) => (
                <li key={w.id} className="rounded-2xl border border-sky-300/15 bg-sky-400/5 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{w.type}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted">
                      <Badge tone="cool">{PROVIDER_LABEL[w.provider] ?? w.provider}</Badge>
                      {fmtDay(w.date)}
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-muted">
                    {Math.round(w.durationMinutes)} min
                    {w.calories != null ? ` · ${Math.round(w.calories)} kcal` : ""}
                    {w.avgHr != null ? ` · avg ${Math.round(w.avgHr)} bpm` : ""}
                    {w.notes ? ` · ${w.notes}` : ""}
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-faint">Imported sessions are kept as their own record and are not turned into program sets.</p>
          </>
        )}
      </Card>
    </>
  );
}
