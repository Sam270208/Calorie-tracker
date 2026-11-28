// Weekly training planner: pure scheduling rules (no database, no AI).
import { addDays, rangeDays, weekday } from "./dates";

/** Sensible default training weekdays (0 = Sunday) for a given number of sessions a week. */
export const DEFAULT_WEEKDAYS: Record<number, number[]> = {
  1: [1],
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
  7: [0, 1, 2, 3, 4, 5, 6],
};

export function trainingWeekdays(preferred: unknown, daysPerWeek: number): number[] {
  const pref = Array.isArray(preferred) ? preferred.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6) : [];
  return pref.length ? [...new Set(pref)] : (DEFAULT_WEEKDAYS[Math.min(7, Math.max(1, daysPerWeek))] ?? DEFAULT_WEEKDAYS[3]);
}

/**
 * Lay the program's days onto the training weekdays of one week, starting from
 * `from` (so a plan made mid-week only covers what is left) and continuing the
 * rotation at `startIndex`.
 */
export function planWeek(args: { monday: string; from: string; weekdays: number[]; dayIds: number[]; startIndex: number }): { date: string; programDayId: number }[] {
  const { monday, from, weekdays, dayIds, startIndex } = args;
  if (dayIds.length === 0) return [];
  const dates = rangeDays(monday, addDays(monday, 6)).filter((d) => d >= from && weekdays.includes(weekday(d)));
  return dates.map((date, i) => ({ date, programDayId: dayIds[(startIndex + i) % dayIds.length] }));
}

/**
 * Rule-based replan for the rest of the week after a missed day.
 * Sessions keep their order. They go onto my usual training days first, then
 * onto any other free day, one per day. Whatever does not fit rolls into next
 * week (the program rotation simply carries on from there).
 */
export function replanRest<T extends { id: number }>(args: {
  today: string;
  sunday: string;
  pending: T[]; // sessions not done yet, in the order they should happen
  weekdays: number[];
  busy: Set<string>; // dates that already have a completed session
}): { placed: { item: T; date: string }[]; dropped: T[] } {
  const { today, sunday, pending, weekdays, busy } = args;
  const free = rangeDays(today, sunday).filter((d) => !busy.has(d));
  const usual = free.filter((d) => weekdays.includes(weekday(d)));
  const other = free.filter((d) => !weekdays.includes(weekday(d)));
  // Take usual days first, then top up with other days, and keep it chronological.
  const chosen = [...usual, ...other].slice(0, pending.length).sort();
  return {
    placed: chosen.map((date, i) => ({ item: pending[i], date })),
    dropped: pending.slice(chosen.length),
  };
}
