import { notFound } from "next/navigation";
import { Trophy } from "lucide-react";
import { Badge, Card, LinkButton, PageHeader, Stat, btn } from "@/components/ui";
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
  const settings = await getSettings();
  const exercises = (await Promise.all(session.exercises.map((e) => loadLoggerExercise(e.id)))).filter((e): e is LoggerExercise => e != null);
  const subtitle = [fmtDay(session.date, { weekday: "long", day: "numeric", month: "long" }), session.programDay?.program.name, session.gymProfile?.name].filter(Boolean).join(" · ");

  // ── Live logger (in progress, or editing a finished workout) ──
  if (!session.finishedAt || edit) {
    const library = await db.exercise.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, muscleGroup: true, equipment: true, pattern: true } });
    return (
      <>
        <PageHeader
          title={session.name}
          subtitle={subtitle}
          actions={
            !session.finishedAt && (
              <form action={deleteSession}>
                <input type="hidden" name="id" value={session.id} />
                <button className={btn({ variant: "ghost", size: "sm" })}>Discard workout</button>
              </form>
            )
          }
        />
        <Logger
          session={{ id: session.id, name: session.name, notes: session.notes, startedAt: session.startedAt.toISOString(), finished: Boolean(session.finishedAt), isDeload: session.isDeload }}
          initial={exercises}
          library={library}
          gymEquipment={session.gymProfile?.equipment.length ? session.gymProfile.equipment : null}
          settings={{ barWeightKg: settings.barWeightKg, plates: Array.isArray(settings.plates) ? (settings.plates as number[]) : [], restSeconds: settings.restSeconds }}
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
        title={session.name}
        subtitle={subtitle}
        actions={
          <>
            <LinkButton href="/workouts">History</LinkButton>
            <LinkButton href={`/workouts/${session.id}?edit=1`}>Edit sets</LinkButton>
          </>
        }
      />

      <Card className="mb-4">
        <div className="grid grid-cols-3 gap-4">
          <Stat label="Duration" value={session.durationMin ?? "–"} unit="min" />
          <Stat label="Sets" value={workSets.length} />
          <Stat label="Volume" value={Math.round(volume).toLocaleString("en-AU")} unit="kg" />
        </div>
        {session.isDeload && <p className="mt-3 text-sm text-muted">Deload session: weights were not adjusted from this one.</p>}
        {session.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-muted">{session.notes}</p>}
      </Card>

      {prs.length > 0 && (
        <Card title="Personal records" className="mb-4 border-accent/30">
          <ul className="space-y-1.5">
            {prs.map((pr, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <Trophy size={16} className="shrink-0 text-accent" aria-hidden />
                <span className="font-medium">{exercises.find((e) => e.exerciseId === pr.exerciseId)?.name}</span>
                <span className="text-muted">{pr.label}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="space-y-3">
        {exercises.map((ex) => {
          const next = session.programDayId && !session.isDeload ? progress(ex.logs, ex, ex.muscleGroup, settings) : null;
          const best = Math.max(0, ...ex.logs.filter(counts).map((s) => e1rm(s.weightKg, s.reps)));
          const hasPr = prs.some((p) => p.exerciseId === ex.exerciseId);
          return (
            <Card key={ex.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">
                  {ex.name} {hasPr && <Trophy size={15} className="ml-1 inline text-accent" aria-label="Personal record" />}
                </h2>
                <span className="text-xs text-muted">
                  Target {ex.sets} × {ex.repMin}-{ex.repMax} · RIR {ex.targetRir}
                  {best > 0 ? ` · e1RM ${best.toFixed(1)} kg` : ""}
                </span>
              </div>
              {ex.logs.length === 0 ? (
                <p className="mt-2 text-sm text-faint">No sets logged.</p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {ex.logs.map((s) => (
                    <li key={s.id} className="rounded-xl bg-white/5 px-2.5 py-1.5 text-sm tabular-nums">
                      <span className="font-medium">
                        {s.weightKg} × {s.reps}
                      </span>
                      {s.rir != null && <span className="ml-1.5 text-xs text-muted">RIR {s.rir}</span>}
                      {s.side !== "both" && <span className="ml-1.5 text-xs text-muted">{s.side === "left" ? "L" : "R"}</span>}
                      {s.setType !== "normal" && <span className="ml-1.5 text-xs text-accent-soft">{SET_TYPE_LABEL[s.setType]}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {next?.note && (
                <p className="mt-2.5 text-sm text-muted">
                  <Badge tone={next.action === "increase" ? "accent" : "neutral"}>Next time</Badge> <span className="ml-1">{next.note}</span>
                </p>
              )}
              {ex.notes && <p className="mt-2 text-sm text-faint">{ex.notes}</p>}
            </Card>
          );
        })}
      </div>

      <form action={deleteSession} className="mt-5">
        <input type="hidden" name="id" value={session.id} />
        <button className={btn({ variant: "ghost", size: "sm" })}>Delete this workout</button>
      </form>
    </>
  );
}
