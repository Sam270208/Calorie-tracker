import Link from "next/link";
import { ChevronRight, Sparkles } from "lucide-react";
import { Submit } from "@/components/client";
import { Badge, EmptyState, Input, LinkButton, PageHeader, SectionTitle, btn } from "@/components/ui";
import { db } from "@/lib/db";
import { PERIODISATIONS, SPLITS } from "@/lib/training";
import { createBlankProgram, deactivateProgram, setActiveProgram } from "./actions";

export const metadata = { title: "Programs" };

export default async function ProgramsPage() {
  const programs = await db.program.findMany({
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    include: { days: { orderBy: { dayIndex: "asc" }, include: { _count: { select: { exercises: true } } } }, gymProfile: true },
  });
  const anyActive = programs.some((p) => p.isActive);
  return (
    <>
      <PageHeader
        title="Programs"
        subtitle="Generate a plan or build your own. Weights adjust themselves on either."
        actions={
          <>
            <LinkButton href="/programs/gyms" size="sm">
              Gym profiles
            </LinkButton>
            <LinkButton href="/programs/import" size="sm">
              From my current plan
            </LinkButton>
            <LinkButton href="/programs/new" variant="primary" size="sm">
              <Sparkles size={15} aria-hidden /> Smart Generation
            </LinkButton>
          </>
        }
      />

      {programs.length === 0 && (
        <EmptyState title="No programs yet" action={<LinkButton href="/programs/new" variant="primary">Generate my first program</LinkButton>}>
          Answer a few questions and get a full plan, import the routine you already follow from screenshots, or start from a blank program below.
        </EmptyState>
      )}

      <ul className="space-y-3 sm:space-y-4">
        {programs.map((p) => {
          const meta = [
            SPLITS[p.split]?.label ?? "Custom",
            `${p.days.length} ${p.days.length === 1 ? "day" : "days"}`,
            PERIODISATIONS.find((x) => x.id === p.periodisation)?.label ?? p.periodisation,
            p.deloadEveryWeeks > 0 ? `Deload every ${p.deloadEveryWeeks} wk` : null,
            p.gymProfile?.name,
          ].filter(Boolean);
          return (
            <li key={p.id} className="card p-5">
              <Link href={`/programs/${p.id}`} className="group flex items-start gap-3">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[20px] font-semibold tracking-[-0.02em] group-hover:text-accent-soft">{p.name}</span>
                    {p.isActive && <Badge tone="accent">Active</Badge>}
                  </span>
                  <span className="num mt-1 block text-[13px] text-muted">{meta.join(" · ")}</span>
                </span>
                <ChevronRight size={18} className="mt-1.5 shrink-0 text-faint" aria-hidden />
              </Link>
              {p.days.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {p.days.map((d) => (
                    <li key={d.id} className="flex h-9 items-center gap-2 rounded-xl bg-raised px-3 text-[14px]">
                      <span className="font-medium">{d.name}</span>
                      <span className="num text-[12px] text-faint">{d._count.exercises}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex gap-2 border-t border-line pt-4">
                <LinkButton href={`/programs/${p.id}`} size="sm">
                  Edit
                </LinkButton>
                <form action={p.isActive ? deactivateProgram : setActiveProgram}>
                  <input type="hidden" name="id" value={p.id} />
                  <Submit size="sm" variant={p.isActive || anyActive ? "soft" : "primary"} pendingText="…">
                    {p.isActive ? "Pause" : "Make active"}
                  </Submit>
                </form>
              </div>
            </li>
          );
        })}
      </ul>

      <SectionTitle>Build from scratch</SectionTitle>
      <form action={createBlankProgram} className="card flex items-center gap-2 p-2.5 pl-3">
        <Input name="name" placeholder="Program name" aria-label="Program name" className="!bg-transparent hover:!bg-transparent focus:!border-transparent" />
        <button className={btn({ size: "sm" }, "!h-10 shrink-0 px-5")}>Create</button>
      </form>
    </>
  );
}
