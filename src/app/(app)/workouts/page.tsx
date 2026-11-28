import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Dumbbell, Play, Plus, Watch } from "lucide-react";
import { Submit } from "@/components/client";
import { Badge, Field, Input, LinkButton, PageHeader, SectionTitle, Select, cx } from "@/components/ui";
import { CatLabel } from "@/components/workouts/bits";
import { MuscleMapCard } from "@/components/workouts/MuscleMapCard";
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
  const [nextDayId, sessionCount] = program
    ? await Promise.all([nextProgramDayId(program), db.workoutSession.count({ where: { programDay: { programId: program.id } } })])
    : [null, 0];
  const plan = program ? sessionPlan(program, day, sessionCount) : null;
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
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-[22px] bg-accent/12 p-5 sm:mb-4">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-accent-soft">In progress · {fmtDay(inProgress.date)}</div>
            <div className="mt-0.5 truncate text-[20px] font-semibold tracking-[-0.02em]">{inProgress.name}</div>
          </div>
          <LinkButton href={`/workouts/${inProgress.id}`} variant="primary" size="lg">
            <Play size={17} fill="currentColor" aria-hidden /> Resume
          </LinkButton>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
        <section className="card flex flex-col p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <CatLabel icon={<Dumbbell size={15} aria-hidden />}>{program ? program.name : "Program workout"}</CatLabel>
            {plan && <span className="num shrink-0 text-[12px] font-medium text-faint">{plan.label}</span>}
          </div>
          {program && program.days.length > 0 ? (
            <form action={startProgramSession} className="flex flex-1 flex-col gap-4">
              <fieldset className="space-y-1.5">
                <legend className="sr-only">Program day</legend>
                {program.days.map((d) => (
                  <label key={d.id} className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-2xl bg-raised px-4 transition hover:bg-hover has-[:checked]:bg-accent/14 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                    <input type="radio" name="programDayId" value={d.id} defaultChecked={d.id === nextDayId} className="peer sr-only" />
                    <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-[1.5px] border-white/25 text-[#1c1100] transition peer-checked:border-accent peer-checked:bg-accent [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100">
                      <Check size={13} strokeWidth={3.2} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{d.name}</span>
                      <span className="num block text-[12px] text-faint">{d._count.exercises} exercises</span>
                    </span>
                    {d.id === nextDayId && <Badge tone="accent">Up next</Badge>}
                  </label>
                ))}
              </fieldset>
              {gymSelect}
              <Submit size="lg" variant={inProgress ? "soft" : "primary"} className="mt-auto w-full" pendingText="Starting…">
                <Play size={17} fill="currentColor" aria-hidden /> Start workout
              </Submit>
            </form>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
              <p className="text-[17px] font-semibold">No active program</p>
              <p className="mt-1.5 max-w-xs text-[14px] text-muted">Generate or build one and make it active to get your days here.</p>
              <LinkButton href="/programs" variant={inProgress ? "soft" : "primary"} className="mt-5">
                Choose a program
              </LinkButton>
            </div>
          )}
        </section>

        <section className="card flex flex-col p-5">
          <div className="mb-4">
            <CatLabel icon={<Plus size={15} strokeWidth={2.6} aria-hidden />}>One-off workout</CatLabel>
          </div>
          <form action={startOneOff} className="flex flex-1 flex-col gap-4">
            <Field label="Name">
              <Input name="name" placeholder="e.g. Hotel gym session" />
            </Field>
            {gymSelect}
            <p className="text-[13px] text-faint">Add exercises as you go. No program needed.</p>
            <Submit variant="soft" size="lg" className="mt-auto w-full" pendingText="Starting…">
              Start empty workout
            </Submit>
          </form>
        </section>
      </div>

      <div className="mt-3 sm:mt-4">
        <MuscleMapCard />
      </div>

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

        <div className="space-y-3 sm:space-y-4">
          <section className="card overflow-hidden">
            {sessions.length === 0 ? (
              <p className="px-5 py-10 text-center text-[14px] text-faint">No workouts logged this month.</p>
            ) : (
              <ul>
                {sessions.map((s, i) => {
                  const sets = s.exercises.reduce((n, e) => n + e._count.setLogs, 0);
                  return (
                    <li key={s.id}>
                      <Link href={`/workouts/${s.id}`} className="flex min-h-[64px] items-center gap-3 pl-5 pr-3 transition hover:bg-white/4">
                        <span className={cx("flex min-w-0 flex-1 items-center gap-3 self-stretch py-3", i > 0 && "border-t border-line")}>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-[15px] font-semibold">{s.name}</span>
                              {!s.finishedAt && <Badge tone="accent">In progress</Badge>}
                              {s.isDeload && <Badge tone="cool">Lighter</Badge>}
                            </span>
                            <span className="num mt-0.5 block truncate text-[12px] text-faint">
                              {fmtDay(s.date)} · {sets} {sets === 1 ? "set" : "sets"}{s.durationMin ? ` · ${s.durationMin} min` : ""}
                              {s.exercises.length ? ` · ${s.exercises.map((e) => e.exercise.name).join(", ")}` : ""}
                            </span>
                          </span>
                          <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {imported.length > 0 && (
            <section className="card overflow-hidden">
              <div className="px-5 pb-1 pt-4">
                <CatLabel color="var(--color-protein)" icon={<Watch size={15} aria-hidden />}>
                  Imported from devices
                </CatLabel>
              </div>
              <ul>
                {imported.map((w, i) => (
                  <li key={w.id} className="flex min-h-[60px] items-center pl-5 pr-5">
                    <div className={cx("flex min-w-0 flex-1 items-center gap-3 self-stretch py-3", i > 0 && "border-t border-line")}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-medium">{w.type}</div>
                        <div className="num mt-0.5 truncate text-[12px] text-faint">
                          {fmtDay(w.date)} · {Math.round(w.durationMinutes)} min
                          {w.calories != null ? ` · ${Math.round(w.calories)} kcal` : ""}
                          {w.avgHr != null ? ` · avg ${Math.round(w.avgHr)} bpm` : ""}
                          {w.notes ? ` · ${w.notes}` : ""}
                        </div>
                      </div>
                      <Badge tone="cool">{PROVIDER_LABEL[w.provider] ?? w.provider}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="border-t border-line px-5 py-3 text-[12px] text-faint">Kept as their own record. They are never turned into program sets.</p>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
