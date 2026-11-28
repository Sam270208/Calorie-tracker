import { notFound } from "next/navigation";
import { Submit } from "@/components/client";
import { Badge, LinkButton, PageHeader, btn } from "@/components/ui";
import { db } from "@/lib/db";
import { deactivateProgram, deleteProgram, setActiveProgram, type EditorProgram } from "../actions";
import { ProgramEditor } from "./ProgramEditor";

export const metadata = { title: "Edit program" };

export default async function ProgramPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [program, library, gyms] = await Promise.all([
    db.program.findUnique({
      where: { id },
      include: { days: { orderBy: { dayIndex: "asc" }, include: { exercises: { orderBy: { order: "asc" } } } } },
    }),
    db.exercise.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, muscleGroup: true, equipment: true, pattern: true } }),
    db.gymProfile.findMany({ orderBy: { id: "asc" }, select: { id: true, name: true, equipment: true } }),
  ]);
  if (!program) notFound();

  const initial: EditorProgram = {
    name: program.name,
    goal: program.goal,
    periodisation: program.periodisation,
    deloadEveryWeeks: program.deloadEveryWeeks,
    gymProfileId: program.gymProfileId,
    startDate: program.startDate,
    days: program.days.map((d) => ({
      id: d.id,
      name: d.name,
      exercises: d.exercises.map((e) => ({
        id: e.id,
        exerciseId: e.exerciseId,
        sets: e.sets,
        repMin: e.repMin,
        repMax: e.repMax,
        targetRir: e.targetRir,
        restSeconds: e.restSeconds,
        supersetGroup: e.supersetGroup,
        targetWeightKg: e.targetWeightKg,
        notes: e.notes,
      })),
    })),
  };

  return (
    <>
      <PageHeader
        eyebrow="Program"
        title={program.name}
        subtitle={program.isActive ? <Badge tone="accent">Active</Badge> : "Not active"}
        actions={
          <>
            <LinkButton href="/programs" size="sm" className="max-lg:hidden">
              All programs
            </LinkButton>
            <form action={program.isActive ? deactivateProgram : setActiveProgram}>
              <input type="hidden" name="id" value={program.id} />
              <Submit variant="soft" size="sm" pendingText="…">
                {program.isActive ? "Pause" : "Make active"}
              </Submit>
            </form>
          </>
        }
      />
      <ProgramEditor key={program.days.flatMap((d) => [d.id, ...d.exercises.map((e) => e.id)]).join("-")} id={program.id} initial={initial} library={library} gyms={gyms} />
      <form action={deleteProgram} className="mb-4 mt-2">
        <input type="hidden" name="id" value={program.id} />
        <button className={btn({ variant: "ghost", size: "sm" })}>Delete program. Logged workouts are kept</button>
      </form>
    </>
  );
}
