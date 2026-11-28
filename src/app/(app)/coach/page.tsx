import Link from "next/link";
import { Activity, CalendarDays, Check, Dumbbell, Flame, Moon, Play, Scale, SlidersHorizontal, Sparkles } from "lucide-react";
import { Submit } from "@/components/client";
import { AskCoach } from "@/components/coach/AskCoach";
import { ApplyPlanButton, ChangeButtons, ReplanButton, ReviewButton } from "@/components/coach/CoachControls";
import { Badge, Card, EmptyState, LinkButton, PageHeader, SectionTitle, Textarea, cx } from "@/components/ui";
import { hasAI } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { addDays, fmtDay, rangeDays, relativeDay, toDay, weekday } from "@/lib/dates";
import { trainingWeekdays } from "@/lib/planner";
import { syncPlan } from "@/lib/planner-data";
import { dismissReport, movePlanned, saveCoachPrefs, skipPlanned, startPlanned, type ReportPayload } from "./actions";

export const metadata = { title: "Coach" };
export const maxDuration = 120; // a review can take a while

const AREA = {
  training: { icon: Dumbbell, color: "var(--color-carbs)" },
  nutrition: { icon: Flame, color: "var(--color-accent-soft)" },
  recovery: { icon: Moon, color: "var(--color-sleep)" },
  body: { icon: Scale, color: "var(--color-protein)" },
} as const;

export default async function CoachPage() {
  const plan = await syncPlan();
  const { day, monday, sunday, items, missed, program, settings } = plan;
  const report = await db.coachReport.findFirst({ where: { status: { not: "dismissed" } }, orderBy: { id: "desc" } });
  const payload = report ? (report.payload as unknown as ReportPayload) : null;
  const ai = hasAI();
  const week = rangeDays(monday, sunday);
  const usual = program ? trainingWeekdays(settings.trainingDays, program.daysPerWeek) : [];
  const pending = items.filter((i) => i.status === "planned");
  const done = items.filter((i) => i.status === "done").length;
  const todays = pending.find((i) => i.date === day);

  return (
    <>
      <PageHeader
        eyebrow={`Week of ${fmtDay(monday, { day: "numeric", month: "long" })}`}
        title="Coach"
        subtitle="Your week, replanned when life gets in the way, and reviewed against your training, food, weight and sleep."
        actions={<ReviewButton enabled={ai} hasReport={Boolean(report)} />}
      />

      <div className="mb-3 sm:mb-4">
        <AskCoach enabled={ai} />
      </div>

      {/* This week */}
      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-carbs">
            <CalendarDays size={15} aria-hidden /> This week
          </h2>
          <span className="num text-[13px] text-muted">
            {done} of {items.filter((i) => i.status !== "skipped").length} done
          </span>
        </div>

        {!program ? (
          <EmptyState title="No active program" action={<LinkButton href="/programs" variant="primary">Set up a program</LinkButton>}>
            Once a program is active, your sessions are laid out across the week here.
          </EmptyState>
        ) : (
          <>
            <ul>
              {week.map((d, i) => {
                const slot = items.filter((x) => x.date === d && x.status !== "skipped");
                const isToday = d === day;
                return (
                  <li key={d} className={cx("flex min-h-[60px] items-center gap-3 py-2.5", i > 0 && "border-t border-line")}>
                    <div className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-center leading-none", isToday ? "bg-accent text-[#1c1100]" : "bg-raised")}>
                      <div>
                        <div className={cx("text-[10px] font-semibold uppercase", isToday ? "opacity-70" : "text-faint")}>{fmtDay(d, { weekday: "short" })}</div>
                        <div className="num mt-0.5 text-[15px] font-semibold">{Number(d.slice(8))}</div>
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      {slot.length === 0 ? (
                        <span className="text-[14px] text-faint">{usual.includes(weekday(d)) && d >= day ? "Free" : "Rest"}</span>
                      ) : (
                        slot.map((s) => {
                          const wasMissed = s.status === "planned" && s.date < day;
                          return (
                            <div key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className={cx("truncate text-[15px] font-medium", s.status === "done" && "text-muted")}>{s.name}</span>
                              {s.status === "done" && (
                                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-carbs">
                                  <Check size={13} aria-hidden /> Done
                                </span>
                              )}
                              {wasMissed && <Badge>Not done</Badge>}
                              {s.source === "coach" && s.status === "planned" && <Badge tone="accent">Coach</Badge>}
                              {s.note && <span className="w-full text-[12px] text-faint">{s.note}</span>}
                            </div>
                          );
                        })
                      )}
                    </div>
                    {slot
                      .filter((s) => s.status === "planned")
                      .slice(0, 1)
                      .map((s) =>
                        s.sessionId ? (
                          <LinkButton key={s.id} href={`/workouts/${s.sessionId}`} size="sm" variant="primary">
                            Resume
                          </LinkButton>
                        ) : d <= day ? (
                          <form key={s.id} action={startPlanned}>
                            <input type="hidden" name="planId" value={s.id} />
                            <Submit size="sm" variant={isToday ? "primary" : "soft"} pendingText="Starting…">
                              <Play size={13} aria-hidden /> Start
                            </Submit>
                          </form>
                        ) : (
                          <details key={s.id} className="relative">
                            <summary className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-full text-faint hover:bg-white/8 hover:text-fg" aria-label={`Options for ${s.name}`}>
                              <SlidersHorizontal size={15} />
                            </summary>
                            <div className="absolute right-0 z-10 mt-1 w-52 rounded-2xl border border-white/9 bg-ink-2 p-2 shadow-xl">
                              <form action={startPlanned}>
                                <input type="hidden" name="planId" value={s.id} />
                                <button className="flex h-10 w-full items-center rounded-xl px-3 text-left text-[14px] hover:bg-white/7">Do it today instead</button>
                              </form>
                              {week
                                .filter((x) => x >= day && x !== d)
                                .slice(0, 4)
                                .map((x) => (
                                  <form key={x} action={movePlanned.bind(null, s.id, x)}>
                                    <button className="flex h-10 w-full items-center rounded-xl px-3 text-left text-[14px] hover:bg-white/7">Move to {relativeDay(x)}</button>
                                  </form>
                                ))}
                              <form action={skipPlanned.bind(null, s.id)}>
                                <button className="flex h-10 w-full items-center rounded-xl px-3 text-left text-[14px] text-muted hover:bg-white/7">Skip this week</button>
                              </form>
                            </div>
                          </details>
                        ),
                      )}
                  </li>
                );
              })}
            </ul>
            {(missed.length > 0 || pending.length > 0) && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <p className="min-w-0 flex-1 text-[14px] text-muted">
                  {missed.length > 0
                    ? `${missed.length} ${missed.length === 1 ? "session was" : "sessions were"} not done. Shuffle what is left into the days remaining, or ask the coach for a smarter plan.`
                    : todays
                      ? `${todays.name} is on for today.`
                      : "Plans change. Shuffle the remaining sessions any time."}
                </p>
                <ReplanButton />
              </div>
            )}
          </>
        )}
      </section>

      {/* Latest review */}
      <SectionTitle
        action={
          report ? (
            <form action={dismissReport.bind(null, report.id)}>
              <button className="text-[13px] font-medium text-muted hover:text-fg">Dismiss</button>
            </form>
          ) : undefined
        }
      >
        Latest review
      </SectionTitle>

      {!report || !payload ? (
        <EmptyState title={ai ? "No review yet" : "Claude is not connected yet"}>
          {ai
            ? "Tap Review my week and the coach reads your last two weeks, then proposes a plan."
            : "Add an Anthropic API key in Vercel to turn the coach on. The planner above already works without it."}
        </EmptyState>
      ) : (
        <div className="space-y-3 sm:space-y-4">
          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-accent-soft">
                <Sparkles size={15} aria-hidden /> Coach
              </h3>
              <span className="text-[12px] text-faint">{relativeDay(toDay(report.createdAt))}</span>
            </div>
            <p className="text-[22px] font-bold leading-snug tracking-[-0.02em]">{payload.headline}</p>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{payload.summary}</p>
          </section>

          {payload.insights?.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {payload.insights.slice(0, 6).map((ins, i) => {
                const a = AREA[ins.area] ?? { icon: Activity, color: "var(--color-muted)" };
                const Icon = a.icon;
                return (
                  <section key={i} className="card p-5">
                    <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold capitalize" style={{ color: a.color }}>
                      <Icon size={15} aria-hidden /> {ins.area}
                    </h3>
                    <p className="text-[17px] font-semibold leading-snug">{ins.title}</p>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{ins.detail}</p>
                  </section>
                );
              })}
            </div>
          )}

          {payload.plan?.length > 0 && (
            <Card title="Suggested plan for the rest of the week">
              <p className="mb-3 text-[14px] text-muted">{payload.planReason}</p>
              <ul className="mb-4">
                {payload.plan.map((p, i) => (
                  <li key={i} className={cx("flex items-start gap-3 py-2.5", i > 0 && "border-t border-line")}>
                    <span className="w-20 shrink-0 text-[13px] font-medium text-muted">{/^\d{4}-\d{2}-\d{2}$/.test(p.date) ? fmtDay(p.date, { weekday: "short", day: "numeric" }) : p.date}</span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-medium">{p.name}</span>
                      {p.note && <span className="block text-[13px] text-faint">{p.note}</span>}
                      {p.exercises?.length > 0 && <span className="block text-[12px] text-faint">{p.exercises.length} exercises, condensed</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <ApplyPlanButton reportId={report.id} applied={Boolean(payload.planApplied)} />
            </Card>
          )}

          {payload.programChanges?.length > 0 && (
            <Card title="Suggested changes to your program">
              <ul>
                {payload.programChanges.map((c, i) => {
                  const state = payload.changesApplied?.includes(i) ? "applied" : payload.changesSkipped?.includes(i) ? "skipped" : "open";
                  return (
                    <li key={i} className={cx("flex flex-wrap items-center justify-between gap-3 py-3", i > 0 && "border-t border-line")}>
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="text-[15px] font-medium">{c.title}</p>
                        <p className="mt-0.5 text-[13px] text-muted">{c.reason}</p>
                      </div>
                      <ChangeButtons reportId={report.id} index={i} state={state} />
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      )}

      {/* Preferences */}
      <SectionTitle>What the coach should know</SectionTitle>
      <Card>
        <form action={saveCoachPrefs} className="space-y-4">
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-muted">Days I usually train</legend>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <label key={d} className="cursor-pointer">
                  <input type="checkbox" name="trainingDays" value={d} defaultChecked={usual.includes(d)} className="peer sr-only" />
                  <span className="grid h-11 w-12 place-items-center rounded-xl bg-raised text-[13px] font-semibold text-muted transition peer-checked:bg-accent/18 peer-checked:text-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                    {fmtDay(addDays(monday, (d + 6) % 7), { weekday: "short" })}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="coachNotes" className="mb-1.5 block text-[13px] font-medium text-muted">
              Notes for the coach
            </label>
            <Textarea id="coachNotes" name="coachNotes" defaultValue={settings.coachNotes} placeholder="e.g. Sore left shoulder on overhead pressing. Exams from 10 June, so shorter sessions. I hate lunges." />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Submit variant="soft">Save</Submit>
            <Link href="/programs" className="text-[14px] font-medium text-accent-soft hover:underline">
              Edit my program
            </Link>
          </div>
        </form>
      </Card>
    </>
  );
}
