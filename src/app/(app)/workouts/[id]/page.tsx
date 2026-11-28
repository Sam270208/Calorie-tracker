import { notFound } from "next/navigation";
import { ArrowRight, Trophy } from "lucide-react";
import { Figure, LinkButton, PageHeader, btn, cx } from "@/components/ui";
import { db } from "@/lib/db";
import { fmtDay } from "@/lib/dates";
import { getSettings } from "@/lib/seed";
import { SET_TYPE_LABEL, e1rm, findPRs, progress } from "@/lib/training";
import { deleteSession } from "../actions";
import { loadLoggerExercise, type LoggerExercise } from "../data";
import { Logger } from "./Logger";

export const metadata = { title: "Workout" };

const counts = (s: { setType: string }) => s.setType !== "warmup" && s.setType !== "partial";

export default async function WorkoutPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const id = Number((await params).id);
  const { edit } = await searchParams;
  if (!Number.isInteger(id)) notFound();
  const session = await db.workoutSession.findUnique({
    where: { id },
    include: { gymProfile: true, programDay: { include: { program: true } }, exercises: { orderBy: { order: "asc" }, select: { id: true } } },
  });
  if (!session) notFound();
  const live = !session.finishedAt || Boolean(edit);
  const [settings, loaded, library] = await Promise.all([
    getSettings(),
    Promise.all(session.exercises.map((e) => loadLoggerExercise(e.id))),
    live ? db.exercise.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, muscleGroup: true, equipment: true, pattern: true } }) : [],
  ]);
  const exercises = loaded.filter((e): e is LoggerExercise => e != null);
  const eyebrow = fmtDay(session.date, { weekday: "long", day: "numeric", month: "long" });
  const subtitle = [session.programDay?.program.name, session.gymProfile?.name].filter(Boolean).join(" · ") || undefined;

  // ── Live logger (in progress, or editing a finished workout) ──
  if (live) {
    return (
      <>
        <PageHeader eyebrow={eyebrow} title={session.name} subtitle={subtitle} />
        <Logger
          session={{ id: session.id, name: session.name, notes: session.notes, startedAt: session.startedAt.toISOString(), finished: Boolean(session.finishedAt), isDeload: session.isDeload }}
          initial={exercises}
          library={library}
          gymEquipment={session.gymProfile?.equipment.length ? session.gymProfile.equipment : null}
          settings={{ barWeightKg: settings.barWeightKg, plates: Array.isArray(settings.plates) ? (settings.plates as number[]) : [], restSeconds: settings.restSeconds }}
          statusAction={
            !session.finishedAt && (
              <form action={deleteSession}>
                <input type="hidden" name="id" value={session.id} />
                <button className={btn({ variant: "ghost", size: "sm" }, "!h-8 !px-3")}>Discard</button>
              </form>
            )
          }
        />
      </>
    );
  }

  // ── Review of a finished workout ──
  const exerciseIds = exercises.map((e) => e.exerciseId);
  const earlier = await db.setLog.findMany({
    where: {
      setType: { notIn: ["warmup", "partial"] },
      sessionExercise: {
        exerciseId: { in: exerciseIds },
        session: { OR: [{ date: { lt: session.date } }, { date: session.date, id: { lt: session.id } }] },
      },
    },
    select: { weightKg: true, reps: true, sessionExercise: { select: { exerciseId: true } } },
  });
  const history = earlier.map((s) => ({ exerciseId: s.sessionExercise.exerciseId, weightKg: s.weightKg, reps: s.reps }));
  const now = exercises.flatMap((e) => e.logs.filter(counts).map((s) => ({ exerciseId: e.exerciseId, weightKg: s.weightKg, reps: s.reps })));
  const prs = findPRs(history, now);
  const workSets = exercises.flatMap((e) => e.logs.filter((s) => s.setType !== "warmup"));
  const volume = workSets.reduce((n, s) => n + s.weightKg * s.reps, 0);

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title={session.name}
        subtitle={subtitle}
        actions={
          <>
            <LinkButton href="/workouts" size="sm" className="max-lg:hidden">
              History
            </LinkButton>
            <LinkButton href={`/workouts/${session.id}?edit=1`} size="sm">
              Edit sets
            </LinkButton>
          </>
        }
      />

      <div className="space-y-3 sm:space-y-4">
        <section className="card p-5">
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ["Duration", session.durationMin ?? "–", session.durationMin != null ? "min" : undefined],
                ["Working sets", workSets.length, undefined],
                ["Volume", Math.round(volume).toLocaleString("en-AU"), "kg"],
              ] as const
            ).map(([label, value, unit]) => (
              <div key={label} className="min-w-0">
                <div className="whitespace-nowrap">
                  <Figure value={value} unit={unit} size="sm" />
                </div>
                <div className="mt-1.5 truncate text-[12px] text-faint">{label}</div>
              </div>
            ))}
          </div>
          {(session.isDeload || session.notes) && (
            <div className="mt-4 space-y-1.5 border-t border-line pt-3.5 text-[14px] text-muted">
              {session.isDeload && <p>Lighter session. Weights were not adjusted from this one.</p>}
              {session.notes && <p className="whitespace-pre-wrap">{session.notes}</p>}
            </div>
          )}
        </section>

        {prs.length > 0 && (
          <section className="rounded-[22px] bg-accent/12 p-5">
            <h2 className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-accent-soft">
              <Trophy size={15} aria-hidden /> Personal records
            </h2>
            <ul className="space-y-2">
              {prs.map((pr, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-[15px]">
                  <span className="font-semibold">{exercises.find((e) => e.exerciseId === pr.exerciseId)?.name}</span>
                  <span className="num text-[14px] text-muted">{pr.label}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {exercises.map((ex) => {
          const next = session.programDayId && !session.isDeload ? progress(ex.logs, ex, ex.muscleGroup, settings) : null;
          const best = Math.max(0, ...ex.logs.filter(counts).map((s) => e1rm(s.weightKg, s.reps)));
          const hasPr = prs.some((p) => p.exerciseId === ex.exerciseId);
          return (
            <section key={ex.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-1.5 text-[17px] font-semibold tracking-[-0.01em]">
                    <span className="truncate">{ex.name}</span>
                    {hasPr && <Trophy size={15} className="shrink-0 text-accent" aria-label="Personal record" />}
                  </h2>
                  <p className="num mt-0.5 text-[12px] text-faint">
                    Target {ex.sets} × {ex.repMin}-{ex.repMax} · RIR {ex.targetRir}
                  </p>
                </div>
                {best > 0 && (
                  <div className="shrink-0 text-right">
                    <div className="num text-[17px] font-semibold leading-tight">{best.toFixed(1)}</div>
                    <div className="text-[11px] text-faint">e1RM kg</div>
                  </div>
                )}
              </div>
              {ex.logs.length === 0 ? (
                <p className="mt-3 text-[14px] text-faint">No sets logged.</p>
              ) : (
                <ul className="mt-3.5 flex flex-wrap gap-1.5">
                  {ex.logs.map((s) => (
                    <li key={s.id} className={cx("num flex h-9 items-center gap-1.5 rounded-xl bg-raised px-3 text-[14px]", s.setType === "warmup" && "text-muted")}>
                      <span className="font-semibold">
                        {s.weightKg} × {s.reps}
                      </span>
                      {s.rir != null && <span className="text-[12px] text-faint">RIR {s.rir}</span>}
                      {s.side !== "both" && <span className="text-[12px] text-faint">{s.side === "left" ? "L" : "R"}</span>}
                      {s.setType !== "normal" && <span className="font-sans text-[12px] text-accent-soft">{SET_TYPE_LABEL[s.setType]}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {next?.note && (
                <p className="mt-4 flex items-start gap-2 border-t border-line pt-3.5 text-[14px] text-muted">
                  <ArrowRight size={16} className={cx("mt-0.5 shrink-0", next.action === "increase" ? "text-accent-soft" : "text-faint")} aria-hidden />
                  <span>
                    <span className="font-semibold text-fg">Next time.</span> {next.note}
                  </span>
                </p>
              )}
              {ex.notes && <p className="mt-2.5 text-[13px] text-faint">{ex.notes}</p>}
            </section>
          );
        })}
      </div>

      <form action={deleteSession} className="mt-6">
        <input type="hidden" name="id" value={session.id} />
        <button className={btn({ variant: "ghost", size: "sm" })}>Delete this workout</button>
      </form>
    </>
  );
}
