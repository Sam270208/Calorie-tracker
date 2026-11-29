import { ChevronDown, HeartPulse, Play } from "lucide-react";
import { movePlanned, startPlanned } from "@/app/(app)/coach/actions";
import { Submit } from "@/components/client";
import { LinkButton, Ring, cx } from "@/components/ui";
import { addDays } from "@/lib/dates";
import type { PlanState } from "@/lib/planner-data";
import type { MorningCheck as Check } from "@/lib/readiness-check";
import { HealthSyncButton } from "@/components/wearables/HealthSyncButton";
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
export function MorningCheck({ check, plan, canSync = false }: { check: Check; plan: PlanState; /** The Apple Health Shortcut is set up. */ canSync?: boolean }) {
  const tone = TONE[check.level];
  const slot = plan.items.find((i) => i.date === plan.day && i.status === "planned");
  const doneToday = plan.items.find((i) => i.date === plan.day && i.status === "done");
  const tomorrow = addDays(plan.day, 1);
  const canMove = slot && !slot.sessionId && tomorrow <= plan.sunday && !plan.items.some((i) => i.date === tomorrow && i.status !== "skipped");

  return (
    <section className="card flex h-full flex-col p-4 sm:p-5" aria-label="Morning readiness check">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-sleep">
          <HeartPulse size={15} aria-hidden /> Readiness
        </h2>
        <FeelButtons feel={check.feel} />
      </div>

      <div className="flex items-center gap-3.5">
        <Ring value={check.score ?? 0} max={100} size={60} stroke={6} from={tone.from} to={tone.to}>
          <div className="num text-[20px] font-semibold leading-none">{check.score ?? "–"}</div>
        </Ring>
        <div className="min-w-0 flex-1">
          <p className={cx("text-[17px] font-bold leading-tight tracking-[-0.01em]", check.level !== "unknown" && tone.text)}>{check.headline}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-muted">{check.advice}</p>
          {canSync && check.level === "unknown" && <HealthSyncButton size="sm" quietElsewhere className="mt-2.5" />}
        </div>
      </div>

      {check.reasons.length > 0 && (
        <details className="group/why mt-1">
          <summary className="flex h-11 cursor-pointer select-none list-none items-center gap-1 text-[13px] font-medium text-faint [&::-webkit-details-marker]:hidden">
            Why this score
            <ChevronDown size={15} aria-hidden className="transition-transform duration-200 group-open/why:rotate-180" />
          </summary>
          <ul className="space-y-1 pb-1 text-[13px] text-muted">
            {check.reasons.map((r) => (
              <li key={r} className="flex gap-2">
                <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-white/30" />
                {r}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className={cx("mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 border-t border-line pt-3", check.reasons.length === 0 && "mt-3")}>
        <p className="min-w-0 flex-1 basis-40 text-[14px]">
          {slot ? (
            <>
              <span className="text-muted">Today </span>
              <span className="font-semibold">{slot.name}</span>
            </>
          ) : doneToday ? (
            <span className="text-muted">{doneToday.name} is done for today.</span>
          ) : (
            <span className="text-muted">{plan.program ? "Rest day. Nothing planned." : "No program set up yet."}</span>
          )}
        </p>
        {slot &&
          (slot.sessionId ? (
            <LinkButton size="sm" href={`/workouts/${slot.sessionId}`} variant="primary">
              Resume
            </LinkButton>
          ) : (
            <div className="flex flex-wrap gap-2">
              {check.level === "easy" && canMove && (
                <form action={movePlanned.bind(null, slot.id, tomorrow)}>
                  <Submit size="sm" variant="soft" pendingText="Moving…">
                    Move to tomorrow
                  </Submit>
                </form>
              )}
              {(check.level === "easy" || check.level === "steady") && (
                <form action={startPlanned}>
                  <input type="hidden" name="planId" value={slot.id} />
                  <input type="hidden" name="lighter" value="1" />
                  <Submit size="sm" variant={check.level === "easy" ? "primary" : "soft"} pendingText="Starting…">
                    Start lighter
                  </Submit>
                </form>
              )}
              <form action={startPlanned}>
                <input type="hidden" name="planId" value={slot.id} />
                <Submit size="sm" variant={check.level === "easy" ? "soft" : "primary"} pendingText="Starting…">
                  <Play size={14} aria-hidden /> {check.level === "ready" || check.level === "unknown" ? "Start" : "Start as planned"}
                </Submit>
              </form>
            </div>
          ))}
      </div>
    </section>
  );
}
