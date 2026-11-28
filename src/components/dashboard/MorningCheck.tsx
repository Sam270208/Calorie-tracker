import { HeartPulse, Play } from "lucide-react";
import { movePlanned, startPlanned } from "@/app/(app)/coach/actions";
import { Submit } from "@/components/client";
import { LinkButton, Ring, cx } from "@/components/ui";
import { addDays } from "@/lib/dates";
import type { PlanState } from "@/lib/planner-data";
import type { MorningCheck as Check } from "@/lib/readiness-check";
import { FeelButtons } from "./FeelButtons";

const TONE: Record<Check["level"], { from: string; to: string; text: string }> = {
  ready: { from: "#30d158", to: "#7ee6a0", text: "text-carbs" },
  steady: { from: "#7d7aff", to: "#a9a7ff", text: "text-sleep" },
  easy: { from: "#64d2ff", to: "#a5e4ff", text: "text-protein" },
  unknown: { from: "#5c5d66", to: "#5c5d66", text: "text-muted" },
};

/**
 * The morning readiness check: how recovered I look today, why, and what to do
 * about today's session. Colours are calm on purpose: a low day is advice, not an alarm.
 */
export function MorningCheck({ check, plan }: { check: Check; plan: PlanState }) {
  const tone = TONE[check.level];
  const slot = plan.items.find((i) => i.date === plan.day && i.status === "planned");
  const doneToday = plan.items.find((i) => i.date === plan.day && i.status === "done");
  const tomorrow = addDays(plan.day, 1);
  const canMove = slot && !slot.sessionId && tomorrow <= plan.sunday && !plan.items.some((i) => i.date === tomorrow && i.status !== "skipped");

  return (
    <section className="card mb-3 p-5 sm:mb-4" aria-label="Morning readiness check">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-sleep">
          <HeartPulse size={15} aria-hidden /> Readiness today
        </h2>
        <FeelButtons feel={check.feel} />
      </div>

      <div className="flex items-center gap-4 sm:gap-6">
        <Ring value={check.score ?? 0} max={100} size={92} stroke={9} from={tone.from} to={tone.to}>
          <div>
            <div className="num text-[26px] font-semibold leading-none">{check.score ?? "–"}</div>
            <div className="mt-1 text-[10px] font-medium uppercase tracking-wide text-faint">of 100</div>
          </div>
        </Ring>
        <div className="min-w-0 flex-1">
          <p className={cx("text-[20px] font-bold leading-tight tracking-[-0.02em]", check.level !== "unknown" && tone.text)}>{check.headline}</p>
          <p className="mt-1 text-[14px] leading-snug text-muted">{check.advice}</p>
        </div>
      </div>

      {check.reasons.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {check.reasons.map((r) => (
            <li key={r} className="rounded-full bg-white/6 px-3 py-1.5 text-[12px] text-muted">
              {r}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="min-w-0 flex-1 basis-40 text-[15px]">
          {slot ? (
            <>
              <span className="text-muted">Today: </span>
              <span className="font-semibold">{slot.name}</span>
            </>
          ) : doneToday ? (
            <span className="text-muted">
              {doneToday.name} is done for today.
            </span>
          ) : (
            <span className="text-muted">{plan.program ? "Nothing planned today. Enjoy the rest day." : "No program set up yet."}</span>
          )}
        </p>
        {slot &&
          (slot.sessionId ? (
            <LinkButton href={`/workouts/${slot.sessionId}`} variant="primary">
              Resume
            </LinkButton>
          ) : (
            <div className="flex flex-wrap gap-2">
              {check.level === "easy" && canMove && (
                <form action={movePlanned.bind(null, slot.id, tomorrow)}>
                  <Submit variant="soft" pendingText="Moving…">
                    Move to tomorrow
                  </Submit>
                </form>
              )}
              {(check.level === "easy" || check.level === "steady") && (
                <form action={startPlanned}>
                  <input type="hidden" name="planId" value={slot.id} />
                  <input type="hidden" name="lighter" value="1" />
                  <Submit variant={check.level === "easy" ? "primary" : "soft"} pendingText="Starting…">
                    Start lighter
                  </Submit>
                </form>
              )}
              <form action={startPlanned}>
                <input type="hidden" name="planId" value={slot.id} />
                <Submit variant={check.level === "easy" ? "soft" : "primary"} pendingText="Starting…">
                  <Play size={14} aria-hidden /> {check.level === "ready" || check.level === "unknown" ? "Start" : "Start as planned"}
                </Submit>
              </form>
            </div>
          ))}
      </div>
    </section>
  );
}
