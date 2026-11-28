import Link from "next/link";
import { ChevronDown, Plus, Search } from "lucide-react";
import { EmptyState, PageHeader, btn, cx } from "@/components/ui";
import { TRAINING, chipCls } from "@/components/workouts/bits";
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

  // One card per muscle group keeps a long library easy to scan.
  const groups = new Map<string, typeof exercises>();
  for (const e of exercises) {
    if (!groups.has(e.muscleGroup)) groups.set(e.muscleGroup, []);
    groups.get(e.muscleGroup)!.push(e);
  }

  return (
    <>
      <PageHeader title="Exercises" subtitle={`${exercises.length} ${muscle || q ? "shown" : "in your library"}. Tap one to edit it.`} />

      <details className="group mb-4">
        <summary className={cx(btn({ variant: "primary" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
          <Plus size={17} strokeWidth={2.6} aria-hidden className="transition-transform group-open:rotate-45" /> Add exercise
        </summary>
        <div className="card mt-3 p-5">
          <ExerciseForm />
        </div>
      </details>

      <form className="mb-3 flex gap-2" action="/exercises">
        {muscle && <input type="hidden" name="muscle" value={muscle} />}
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-raised px-3.5 transition focus-within:ring-1 focus-within:ring-accent/70">
          <Search size={16} className="shrink-0 text-muted" aria-hidden />
          <span className="sr-only">Search exercises</span>
          <input name="q" defaultValue={q} placeholder="Search exercises" className="w-full min-w-0 bg-transparent placeholder:text-faint focus:outline-none" />
        </label>
        <button className={btn()}>Search</button>
      </form>
      <nav className="scroll-thin -mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Filter by muscle group">
        {["", ...MUSCLES].map((m) => (
          <Link key={m} href={link(m)} aria-current={m === muscle ? "true" : undefined} className={chipCls(m === muscle, "!h-9 !px-3.5")}>
            {m ? cap(m) : "All"}
          </Link>
        ))}
      </nav>

      {exercises.length === 0 ? (
        <EmptyState title="No exercises match">Try a different search, or add the exercise above.</EmptyState>
      ) : (
        <div className="space-y-5">
          {[...groups].map(([group, list]) => (
            <section key={group}>
              <h2 className="mb-2 flex items-baseline gap-2 px-1 text-[13px] font-semibold" style={{ color: TRAINING }}>
                {cap(group)} <span className="num font-medium text-faint">{list.length}</span>
              </h2>
              <ul className="card overflow-hidden">
                {list.map((e, i) => (
                  <li key={e.id}>
                    <details className="group/row">
                      <summary className="flex min-h-[56px] cursor-pointer list-none items-center pl-5 pr-3 transition hover:bg-white/4 [&::-webkit-details-marker]:hidden">
                        <span className={cx("flex min-w-0 flex-1 items-center gap-3 self-stretch py-2.5", i > 0 && "border-t border-line")}>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-medium">{e.name}</span>
                            <span className="block truncate text-[12px] text-faint">
                              {cap(e.equipment)}
                              {e.isCompound ? " · Compound" : ""}
                              {e.unilateral ? " · One side at a time" : ""}
                            </span>
                          </span>
                          <ChevronDown size={17} className="shrink-0 text-faint transition-transform duration-200 group-open/row:rotate-180" aria-hidden />
                        </span>
                      </summary>
                      <div className="border-t border-line bg-white/[0.025] p-5">
                        <ExerciseForm exercise={e} />
                        <form action={deleteExercise} className="mt-4 border-t border-line pt-4">
                          <input type="hidden" name="id" value={e.id} />
                          <button className={btn({ variant: "ghost", size: "sm" })}>Delete exercise</button>
                          <p className="mt-1.5 px-3.5 text-[12px] text-faint">Also removes it from programs and history.</p>
                        </form>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
