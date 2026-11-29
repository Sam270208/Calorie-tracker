// Keeps this week's PlannedWorkout rows in step with the active program and what I actually did.
import { cache } from "react";
import { db } from "./db";
import { addDays, today as todayFn, weekStart } from "./dates";
import { planWeek, replanRest, trainingWeekdays } from "./planner";
import { getSettings } from "./seed";

const PLAN_LOCK = 727001; // any fixed number: names the "laying out the week" lock

export const activeProgram = cache(async () =>
  db.program.findFirst({
    where: { isActive: true },
    include: { days: { orderBy: { dayIndex: "asc" }, include: { exercises: { orderBy: { order: "asc" }, include: { exercise: true } } } } },
  }),
);

/**
 * Bring the week's plan up to date and return it.
 * - creates the plan the first time a week (or a newly activated program) is seen
 * - ticks off planned sessions that were completed
 */
export async function syncPlan(day = todayFn()) {
  const monday = weekStart(day);
  const sunday = addDays(monday, 6);
  // Everything the plan needs, in one round trip.
  const [settings, program, planned, sessions] = await Promise.all([
    getSettings(),
    activeProgram(),
    db.plannedWorkout.findMany({ where: { date: { gte: monday, lte: sunday } }, orderBy: [{ date: "asc" }, { id: "asc" }] }),
    db.workoutSession.findMany({ where: { date: { gte: monday, lte: sunday }, finishedAt: { not: null } }, orderBy: [{ date: "asc" }, { id: "asc" }] }),
  ]);
  let items = planned;

  if (program) {
    const dayIds = program.days.map((d) => d.id);
    // A different program was activated: drop what is still pending from the old one.
    const stale = items.filter((i) => i.status === "planned" && i.sessionId == null && (i.programDayId == null || !dayIds.includes(i.programDayId)) && i.source === "auto");
    if (stale.length) {
      await db.plannedWorkout.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
      items = items.filter((i) => !stale.includes(i));
    }
    // Nothing from this program in the week yet (new week, or a program just activated): lay it out.
    if (dayIds.length && !items.some((i) => i.programDayId != null && dayIds.includes(i.programDayId))) {
      const last = await db.workoutSession.findFirst({ where: { programDayId: { in: dayIds } }, orderBy: [{ date: "desc" }, { id: "desc" }] });
      const startIndex = last ? (dayIds.indexOf(last.programDayId!) + 1) % dayIds.length : 0;
      const weekdays = trainingWeekdays(settings.trainingDays, program.daysPerWeek);
      const plan = planWeek({ monday, from: day, weekdays, dayIds, startIndex });
      if (plan.length) {
        // Several pages can load at once (they are preloaded), so only one of them may lay out the week.
        await db.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PLAN_LOCK})`;
          const already = await tx.plannedWorkout.count({ where: { date: { gte: monday, lte: sunday }, programDayId: { in: dayIds } } });
          if (already > 0) return;
          await tx.plannedWorkout.createMany({
            data: plan.map((p) => ({ date: p.date, programDayId: p.programDayId, name: program.days.find((d) => d.id === p.programDayId)!.name, source: "auto" })),
          });
        });
        items = await db.plannedWorkout.findMany({ where: { date: { gte: monday, lte: sunday } }, orderBy: [{ date: "asc" }, { id: "asc" }] });
      }
    }
  }

  // Tick off what was done. A session started from a plan row is linked by id;
  // any other finished program session ticks the first matching pending row.
  const linked = new Set(items.map((i) => i.sessionId).filter((x): x is number => x != null));
  for (const s of sessions) {
    const byLink = items.find((i) => i.sessionId === s.id);
    const target = byLink ?? (linked.has(s.id) ? undefined : items.find((i) => i.status === "planned" && i.sessionId == null && i.programDayId != null && i.programDayId === s.programDayId));
    if (target && (target.status !== "done" || target.date !== s.date)) {
      await db.plannedWorkout.update({ where: { id: target.id }, data: { status: "done", sessionId: s.id, date: s.date } });
      Object.assign(target, { status: "done", sessionId: s.id, date: s.date });
      linked.add(s.id);
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);

  const missed = items.filter((i) => i.status === "planned" && i.date < day);
  return { day, monday, sunday, settings, program, items, missed, sessions };
}

export type PlanState = Awaited<ReturnType<typeof syncPlan>>;

/** Rule-based replan (works without Claude): shuffle what is left into the remaining days. */
export async function quickReplan() {
  const state = await syncPlan();
  if (!state.program) return { moved: 0, dropped: 0 };
  const pending = state.items.filter((i) => i.status === "planned");
  const busy = new Set(state.sessions.map((s) => s.date));
  const weekdays = trainingWeekdays(state.settings.trainingDays, state.program.daysPerWeek);
  const { placed, dropped } = replanRest({ today: state.day, sunday: state.sunday, pending, weekdays, busy });
  for (const p of placed) {
    if (p.item.date !== p.date) await db.plannedWorkout.update({ where: { id: p.item.id }, data: { date: p.date, source: "user", note: p.item.date < state.day ? "Moved from a missed day" : p.item.note } });
  }
  if (dropped.length) await db.plannedWorkout.updateMany({ where: { id: { in: dropped.map((d) => d.id) } }, data: { status: "skipped", note: "No room left this week. Picks up next week." } });
  return { moved: placed.filter((p) => p.item.date !== p.date).length, dropped: dropped.length };
}
