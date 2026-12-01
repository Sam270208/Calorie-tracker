import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Dumbbell, Play, Plus, Watch } from "lucide-react";
import { Submit } from "@/components/client";
import { Badge, Disclosure, Field, Input, LinkButton, PageHeader, SectionTitle, Select, cx } from "@/components/ui";
import { CatLabel } from "@/components/workouts/bits";
import { MuscleMapCard } from "@/components/workouts/MuscleMapCard";
import { db } from "@/lib/db";
import { fmtKj } from "@/lib/energy";
import { addDays, fmtDay, today, weekday } from "@/lib/dates";
import { sessionPlan } from "@/lib/training";
import { startOneOff, startProgramSession } from "./actions";
import { nextProgramDayId } from "./data";

export const metadata = { title: "Workouts" };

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
  const [nextDayId, sessionCount] = program
    ? await Promise.all([nextProgramDayId(program), db.workoutSession.count({ where: { programDay: { programId: program.id } } })])
    : [null, 0];
  const plan = program ? sessionPlan(program, day, sessionCount) : null;
  const defaultGym = program?.gymProfileId ?? gyms.find((g) => g.isDefault)?.id ?? gyms[0]?.id ?? "";

  // One gym: nothing to choose, so it is sent along silently.
  const gymSelect =
    gyms.length > 1 ? (
      <Field label="Gym">
        <Select name="gymProfileId" defaultValue={defaultGym}>
          {gyms.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </Select>
      </Field>
    ) : (
      <input type="hidden" name="gymProfileId" value={defaultGym} />
    );

  const sessionRow = (s: (typeof sessions)[number]) => {
    const sets = s.exercises.reduce((n, e) => n + e._count.setLogs, 0);
    return (
      <li key={s.id}>
        <Link href={`/workouts/${s.id}`} className="-mx-2 flex min-h-12 items-center gap-2.5 rounded-xl px-2 transition hover:bg-white/5">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="truncate text-[15px] font-semibold">{s.name}</span>
            {!s.finishedAt && <Badge tone="accent">In progress</Badge>}
            {s.isDeload && <Badge tone="cool">Lighter</Badge>}
          </span>
          <span className="num shrink-0 text-[13px] text-faint">
            {fmtDay(s.date, { weekday: "short", day: "numeric" })} · {sets} {sets === 1 ? "set" : "sets"}
            {s.durationMin ? ` · ${s.durationMin} min` : ""}
          </span>
          <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden />
        </Link>
      </li>
    );
  };
  const SHOWN = 5;

  // Calendar cells, Monday first.
  const lead = (weekday(first) + 6) % 7;
  const daysInMonth = Number(last.slice(8));
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const byDay = new Map<string, number>();
  for (const s of sessions) if (!byDay.has(s.date)) byDay.set(s.date, s.id);
  const importDays = new Set(imported.map((w) => w.date));

  return (
    <>
      <PageHeader
        eyebrow={fmtDay(day, { weekday: "long", day: "numeric", month: "long" })}
        title="Workouts"
        actions={
          <>
            <LinkButton href="/coach" size="sm">
              Planner
            </LinkButton>
            <LinkButton href="/programs" size="sm">
              Programs
            </LinkButton>
          </>
        }
      />

      {inProgress && (
        <div className="card-hero mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4 sm:mb-4 sm:p-5">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-accent-soft">In progress · {fmtDay(inProgress.date)}</div>
            <div className="mt-0.5 truncate text-[20px] font-semibold tracking-[-0.02em]">{inProgress.name}</div>
          </div>
          <LinkButton href={`/workouts/${inProgress.id}`} variant="primary" size="lg">
            <Play size={17} fill="currentColor" aria-hidden /> Resume
          </LinkButton>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-3 sm:gap-4 lg:grid-cols-2">
        <section className={cx("flex flex-col p-4 sm:p-5", inProgress ? "card" : "card-hero")}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <CatLabel icon={<Dumbbell size={15} aria-hidden />} color={inProgress ? undefined : "var(--color-accent-soft)"}>
              {program ? program.name : "Program workout"}
            </CatLabel>
            {plan && <span className="num shrink-0 text-[12px] font-medium text-faint">{plan.label}</span>}
          </div>
          {program && program.days.length > 0 ? (
            <form action={startProgramSession} className="flex flex-1 flex-col gap-4">
              <fieldset>
                <legend className="mb-2.5 text-[20px] font-bold tracking-[-0.02em]">Pick a day</legend>
                <div className="grid grid-cols-2 gap-2">
                  {program.days.map((d) => (
                    <label
                      key={d.id}
                      className="flex min-h-[52px] cursor-pointer flex-col justify-center rounded-2xl bg-white/7 px-3.5 transition hover:bg-white/10 has-[:checked]:bg-accent has-[:checked]:text-[#1c1100] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-ink"
                    >
                      <input type="radio" name="programDayId" value={d.id} defaultChecked={d.id === nextDayId} className="sr-only" />
                      <span className="truncate text-[15px] font-semibold leading-tight">{d.name}</span>
                      <span className="num truncate text-[12px] leading-tight opacity-60">
                        {d.id === nextDayId ? "Up next · " : ""}
                        {d._count.exercises} exercises
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {gymSelect}
              <Submit size="lg" variant={inProgress ? "soft" : "primary"} className="mt-auto w-full" pendingText="Starting…">
                <Play size={17} fill="currentColor" aria-hidden /> Start workout
              </Submit>
            </form>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center py-4 text-center">
              <p className="text-[17px] font-semibold">No active program</p>
              <p className="mt-1 max-w-xs text-[14px] text-muted">Make one active to get your days here.</p>
              <LinkButton href="/programs" variant={inProgress ? "soft" : "primary"} className="mt-4">
                Choose a program
              </LinkButton>
            </div>
          )}
        </section>

        <Disclosure title="One-off workout" hint="No program needed" icon={<Plus size={18} strokeWidth={2.4} aria-hidden />}>
          <form action={startOneOff} className="flex flex-col gap-4">
            <Field label="Name">
              <Input name="name" placeholder="e.g. Hotel gym session" />
            </Field>
            {gymSelect}
            <Submit variant="soft" size="lg" className="w-full" pendingText="Starting…">
              Start empty workout
            </Submit>
          </form>
        </Disclosure>
      </div>

      <SectionTitle action={<span className="text-[13px] text-faint">Fades when you rest</span>}>Muscles trained</SectionTitle>
      <MuscleMapCard fade />

      <SectionTitle
        action={
          <div className="flex items-center">
            <Link href={`/workouts?month=${prevMonth}`} aria-label="Previous month" className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-white/8 hover:text-fg">
              <ChevronLeft size={20} />
            </Link>
            <span className="min-w-[7.5rem] text-center text-[14px] font-semibold">{fmtDay(first, { month: "long", year: "numeric" })}</span>
            <Link href={`/workouts?month=${nextMonth}`} aria-label="Next month" className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-white/8 hover:text-fg">
              <ChevronRight size={20} />
            </Link>
          </div>
        }
      >
        History
      </SectionTitle>

      <div className="grid grid-cols-1 items-start gap-3 sm:gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <section className="card p-4 sm:p-5">
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <div key={i} className="pb-1.5 text-[11px] font-semibold text-faint">
                {d}
              </div>
            ))}
            {cells.map((c, i) => {
              if (!c) return <div key={i} />;
              const sid = byDay.get(c);
              const inner = (
                <>
                  <span className="num text-[14px] leading-none">{Number(c.slice(8))}</span>
                  {importDays.has(c) && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-protein" />}
                </>
              );
              const cls = cx(
                "relative mx-auto flex h-10 w-10 items-center justify-center rounded-full transition-colors",
                sid ? "bg-accent/18 font-semibold text-accent-soft hover:bg-accent/28" : "text-muted",
                c === day && "ring-1 ring-inset ring-white/35",
              );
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
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-[12px] text-faint">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-accent/60" /> Logged here
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-protein" /> Imported from a device
            </span>
          </div>
        </section>

        <div className="space-y-5">
          {sessions.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-faint">No workouts logged this month.</p>
          ) : (
            <div>
              <ul className="rows">{sessions.slice(0, SHOWN).map(sessionRow)}</ul>
              {sessions.length > SHOWN && (
                <details className="group/more border-t border-line">
                  <summary className="flex min-h-12 cursor-pointer select-none list-none items-center justify-center gap-1 text-[14px] font-semibold text-accent-soft group-open/more:hidden [&::-webkit-details-marker]:hidden">
                    Show {sessions.length - SHOWN} more <ChevronDown size={16} aria-hidden />
                  </summary>
                  <ul className="rows">{sessions.slice(SHOWN).map(sessionRow)}</ul>
                </details>
              )}
            </div>
          )}

          {imported.length > 0 && (
            <section>
              <CatLabel color="var(--color-protein)" icon={<Watch size={15} aria-hidden />} className="mb-1">
                From your devices
              </CatLabel>
              <ul className="rows">
                {imported.map((w) => (
                  <li key={w.id} className="flex min-h-12 items-center gap-2.5">
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{w.type}</span>
                    <span className="num shrink-0 text-[13px] text-faint">
                      {fmtDay(w.date, { weekday: "short", day: "numeric" })} · {Math.round(w.durationMinutes)} min
                      {w.calories != null ? ` · ${fmtKj(w.calories)} kJ` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
