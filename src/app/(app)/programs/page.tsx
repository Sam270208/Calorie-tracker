import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Submit } from "@/components/client";
import { Badge, Card, EmptyState, Input, LinkButton, PageHeader, btn } from "@/components/ui";
import { db } from "@/lib/db";
import { PERIODISATIONS, SPLITS } from "@/lib/training";
import { createBlankProgram, deactivateProgram, setActiveProgram } from "./actions";

export const metadata = { title: "Programs" };

export default async function ProgramsPage() {
  const programs = await db.program.findMany({
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    include: { days: { orderBy: { dayIndex: "asc" }, include: { _count: { select: { exercises: true } } } }, gymProfile: true },
  });
  return (
    <>
      <PageHeader
        title="Programs"
        subtitle="Generate a plan or build your own. Smart Progression adjusts weights on either."
        actions={
          <>
            <LinkButton href="/programs/gyms">Gym profiles</LinkButton>
            <LinkButton href="/programs/new" variant="primary">
              <Sparkles size={16} aria-hidden /> Smart Generation
            </LinkButton>
          </>
        }
      />

      {programs.length === 0 && (
        <EmptyState title="No programs yet" action={<LinkButton href="/programs/new" variant="primary">Generate my first program</LinkButton>}>
          Answer a few questions and get a full plan, or start from a blank program below.
        </EmptyState>
      )}

      <ul className="space-y-3">
        {programs.map((p) => (
          <li key={p.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/programs/${p.id}`} className="text-lg font-semibold hover:text-accent-soft">
                  {p.name}
                </Link>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {p.isActive && <Badge tone="accent">Active</Badge>}
                  <Badge>{SPLITS[p.split]?.label ?? "Custom"}</Badge>
                  <Badge>{p.days.length} days</Badge>
                  <Badge>{PERIODISATIONS.find((x) => x.id === p.periodisation)?.label ?? p.periodisation}</Badge>
                  {p.deloadEveryWeeks > 0 && <Badge>Deload every {p.deloadEveryWeeks} wk</Badge>}
                  {p.gymProfile && <Badge tone="cool">{p.gymProfile.name}</Badge>}
                </div>
                <p className="mt-2 text-sm text-muted">{p.days.map((d) => `${d.name} (${d._count.exercises})`).join(" · ")}</p>
              </div>
              <div className="flex gap-2">
                <LinkButton href={`/programs/${p.id}`} size="sm">
                  Edit
                </LinkButton>
                <form action={p.isActive ? deactivateProgram : setActiveProgram}>
                  <input type="hidden" name="id" value={p.id} />
                  <Submit size="sm" variant={p.isActive ? "soft" : "primary"} pendingText="…">
                    {p.isActive ? "Pause" : "Make active"}
                  </Submit>
                </form>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <Card title="Build from scratch" className="mt-5">
        <form action={createBlankProgram} className="flex gap-2">
          <Input name="name" placeholder="Program name" aria-label="Program name" />
          <button className={btn({}, "shrink-0")}>Create</button>
        </form>
      </Card>
    </>
  );
}
