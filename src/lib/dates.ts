// All days in the app are calendar days in my own timezone, as "YYYY-MM-DD".
// Brisbane has no daylight saving, so in summer it runs an hour behind Sydney:
// on Sydney time the app rolled over to "tomorrow" at 11 pm.
// NEXT_PUBLIC_EMBER_TZ overrides it (it has to be NEXT_PUBLIC so the server and
// the browser always agree on what "today" is).
export const TZ = process.env.NEXT_PUBLIC_EMBER_TZ || "Australia/Brisbane";

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export function today(): string {
  return dayFmt.format(new Date());
}

export function toDay(d: Date): string {
  return dayFmt.format(d);
}

const asUtc = (day: string) => new Date(day + "T00:00:00Z");

export function addDays(day: string, n: number): string {
  const d = asUtc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** b - a in whole days. */
export function diffDays(a: string, b: string): number {
  return Math.round((asUtc(b).getTime() - asUtc(a).getTime()) / 86400000);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(day: string): number {
  return asUtc(day).getUTCDay();
}

/** Monday of the week containing `day`. */
export function weekStart(day: string): string {
  return addDays(day, -((weekday(day) + 6) % 7));
}

export function isDay(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function rangeDays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function fmtDay(day: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }): string {
  return new Intl.DateTimeFormat("en-AU", { ...opts, timeZone: "UTC" }).format(asUtc(day));
}

export function fmtShort(day: string): string {
  return fmtDay(day, { day: "numeric", month: "short" });
}

export function relativeDay(day: string): string {
  const t = today();
  if (day === t) return "Today";
  if (day === addDays(t, -1)) return "Yesterday";
  if (day === addDays(t, 1)) return "Tomorrow";
  return fmtDay(day);
}

/** Current local clock time as "HH:MM". */
export function nowTime(): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}
