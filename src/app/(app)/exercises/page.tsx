import Link from "next/link";
import { Badge, Card, EmptyState, Input, PageHeader, btn, cx } from "@/components/ui";
import { db } from "@/lib/db";
import { MUSCLES, ensureSeed } from "@/lib/seed";
import { deleteExercise } from "./actions";
import { ExerciseForm, cap } from "./ExerciseForm";

export const metadata = { title: "Exercises" };

export default async function ExercisesPage({ searchParams }: { searchParams: Promise<{ q?: string; muscle?: string }> }) {
  const { q = "", muscle = "" } = await searchParams;
  await ensureSeed();
  const exercises = await db.exercise.findMany({
    where: {
      ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
      ...(muscle ? { muscleGroup: muscle } : {}),
    },
    orderBy: [{ muscleGroup: "asc" }, { name: "asc" }],
  });
  const link = (m: string) => `/exercises?${new URLSearchParams({ ...(q ? { q } : {}), ...(m ? { muscle: m } : {}) })}`;

  return (
    <>
      <PageHeader title="Exercises" subtitle={`${exercises.length} in your library. Edit or remove anything.`} />

      <Card className="mb-4">
        <details>
          <summary className={cx(btn({ variant: "primary" }), "cursor-pointer list-none")}>Add exercise</summary>
          <div className="mt-4">
            <ExerciseForm />
          </div>
        </details>
      </Card>

      <form className="mb-3 flex gap-2" action="/exercises">
        {muscle && <input type="hidden" name="muscle" value={muscle} />}
        <Input name="q" defaultValue={q} placeholder="Search exercises" aria-label="Search exercises" />
        <button className={btn()}>Search</button>
      </form>
      <nav className="scroll-thin mb-4 flex gap-1.5 overflow-x-auto pb-1" aria-label="Filter by muscle group">
        {["", ...MUSCLES].map((m) => (
          <Link
            key={m}
            href={link(m)}
            className={cx(
              "whitespace-nowrap rounded-full border px-3 py-1.5 text-sm transition",
              m === muscle ? "border-accent/40 bg-accent/15 text-accent-soft" : "border-line text-muted hover:bg-white/8 hover:text-fg",
            )}
          >
            {m ? cap(m) : "All"}
          </Link>
        ))}
      </nav>

      {exercises.length === 0 ? (
        <EmptyState title="No exercises match">Try a different search, or add the exercise above.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {exercises.map((e) => (
            <li key={e.id} className="card">
              <details>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3.5">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{e.name}</span>
                    {e.notes && <span className="block truncate text-xs text-faint">{e.notes}</span>}
                  </span>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    <Badge tone="accent">{cap(e.muscleGroup)}</Badge>
                    <Badge>{cap(e.equipment)}</Badge>
                  </span>
                </summary>
                <div className="border-t border-line p-3.5">
                  <ExerciseForm exercise={e} />
                  <form action={deleteExercise} className="mt-3">
                    <input type="hidden" name="id" value={e.id} />
                    <button className={btn({ variant: "ghost", size: "sm" })}>Delete exercise (removes it from programs and history)</button>
                  </form>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
