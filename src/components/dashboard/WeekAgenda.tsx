import Link from "next/link";
import { Check, ChevronRight, Dumbbell, Play } from "lucide-react";
import { startPlanned } from "@/app/(app)/coach/actions";
import { RowSubmit } from "@/components/client";
import { cx } from "@/components/ui";
import { fmtDay } from "@/lib/dates";
import type { PlanState } from "@/lib/planner-data";

const row = "flex min-h-[52px] w-full items-center gap-3 rounded-2xl px-2.5 text-left transition";

/**
 * The training week as an agenda: every planned session, what is done, and the
 * next one picked out. Tapping a session starts it through the normal Start flow.
 */
export function WeekAgenda({ plan, week, open }: { plan: PlanState; week: string[]; open: { id: number; name: string } | null }) {
  const { day, items, program } = plan;
  const live = items.filter((i) => i.status !== "skipped");
  const done = live.filter((i) => i.status === "done").length;
  // The next thing to do: the earliest session still planned (a missed one counts first).
  const next = live.find((i) => i.status === "planned");
  const byDay = (d: string) => live.filter((i) => i.date === d);

  return (
    <section className="card flex h-full flex-col p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-carbs">
          <Dumbbell size={15} aria-hidden /> Training
        </h3>
        {live.length > 0 && (
          <span className="num text-[12px] font-medium text-faint">
            {`${done} of ${live.length} done`}
          </span>
        )}
      </div>

      {/* Week strip: one dot per day. */}
      <ol className="mb-2 grid grid-cols-7 gap-1" aria-label="This week">
        {week.map((d) => {
          const slots = byDay(d);
          const isDone = slots.some((s) => s.status === "done");
          const planned = slots.some((s) => s.status === "planned");
          return (
            <li key={d} className="flex flex-col items-center gap-1">
              <span className={cx("text-[10px] font-semibold", d === day ? "text-fg" : "text-faint")}>{fmtDay(d, { weekday: "narrow" })}</span>
              <span
                className={cx(
                  "num grid h-8 w-8 place-items-center rounded-full text-[12px] font-semibold",
                  isDone ? "bg-carbs/20 text-carbs" : planned ? (slots.some((s) => s.id === next?.id) ? "bg-accent text-[#1c1100]" : "bg-accent/16 text-accent-soft") : "text-faint",
                  d === day && !isDone && !slots.some((s) => s.id === next?.id) && "ring-1 ring-inset ring-white/30",
                )}
                title={slots.map((s) => s.name).join(", ") || "Rest"}
              >
                {isDone ? <Check size={14} strokeWidth={3} aria-label="Done" /> : Number(d.slice(8))}
              </span>
            </li>
          );
        })}
      </ol>

      {open && !live.some((i) => i.sessionId === open.id) && (
        <Link href={`/workouts/${open.id}`} className={cx(row, "bg-accent/14 hover:bg-accent/20")}>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{open.name}</span>
            <span className="block text-[12px] text-accent-soft">In progress</span>
          </span>
          <span className="flex items-center gap-1 text-[13px] font-semibold text-accent-soft">
            Resume <ChevronRight size={16} aria-hidden />
          </span>
        </Link>
      )}

      {live.length === 0 ? (
        !open && (
          <div className="flex flex-1 items-center justify-between gap-3 rounded-2xl bg-white/4 px-3.5 py-3">
            <p className="min-w-0 text-[14px] text-muted">{program ? "Nothing planned for the rest of this week." : "No program yet."}</p>
            <Link href={program ? "/workouts" : "/programs"} className="flex shrink-0 items-center gap-0.5 text-[14px] font-semibold text-accent-soft">
              {program ? "Start a workout" : "Set up"} <ChevronRight size={16} aria-hidden />
            </Link>
          </div>
        )
      ) : (
        <ul className="space-y-1">
          {live.map((s) => {
            const isNext = s.id === next?.id;
            const when = s.date === day ? "Today" : fmtDay(s.date, { weekday: "short", day: "numeric" });
            const label = (
              <span className="min-w-0 flex-1">
                <span className={cx("block truncate text-[15px] font-semibold", s.status === "done" && "font-medium text-muted")}>{s.name}</span>
                <span className={cx("block truncate text-[12px]", isNext ? "text-accent-soft" : "text-faint")}>
                  {when}
                  {s.status === "done" ? " · Done" : isNext ? (s.date < day ? " · Missed, do it next" : " · Up next") : " · Planned"}
                </span>
              </span>
            );
            return (
              <li key={s.id}>
                {s.status === "done" || s.sessionId ? (
                  <Link href={`/workouts/${s.sessionId}`} className={cx(row, isNext ? "bg-accent/14 hover:bg-accent/20" : "hover:bg-white/5")}>
                    {s.status === "done" && (
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-carbs/18 text-carbs">
                        <Check size={14} strokeWidth={3} aria-hidden />
                      </span>
                    )}
                    {label}
                    <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-medium text-faint">
                      {s.status === "done" ? "Review" : "Resume"} <ChevronRight size={16} aria-hidden />
                    </span>
                  </Link>
                ) : (
                  <form action={startPlanned}>
                    <input type="hidden" name="planId" value={s.id} />
                    <RowSubmit className={cx(row, isNext ? "bg-accent/14 hover:bg-accent/20" : "hover:bg-white/5")} aria-label={`Start ${s.name}`}>
                      {label}
                      <span className={cx("flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold", isNext ? "bg-accent text-[#1c1100]" : "bg-raised text-fg")}>
                        <Play size={12} fill="currentColor" aria-hidden /> Start
                      </span>
                    </RowSubmit>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
