import type { DayMetrics } from "./read";

export type Readiness = {
  score: number;
  parts: { key: "sleep" | "hrv" | "restingHr"; label: string; score: number; detail: string }[];
};

const clamp = (n: number) => Math.max(0, Math.min(100, n));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Basic readiness: the plain average of up to three parts.
 *  - sleep: last night against 8 hours
 *  - HRV: against my own average over the previous 28 days (higher is better)
 *  - resting HR: against my own 28-day average (lower is better)
 * At my baseline, HRV and resting HR each score 70. Nothing proprietary.
 */
export function readiness(day: DayMetrics | undefined, history: DayMetrics[]): Readiness | null {
  if (!day) return null;
  const parts: Readiness["parts"] = [];
  if (day.sleepMinutes != null) {
    parts.push({ key: "sleep", label: "Sleep", score: clamp((day.sleepMinutes / 480) * 100), detail: "vs 8 h" });
  }
  const base = (metric: string) => {
    const xs = history.map((h) => h[metric]).filter((v): v is number => v != null && v > 0);
    return xs.length >= 5 ? mean(xs) : null;
  };
  const hrvBase = base("hrv");
  if (day.hrv != null && hrvBase) {
    parts.push({ key: "hrv", label: "HRV", score: clamp(70 + 100 * (day.hrv / hrvBase - 1)), detail: `baseline ${Math.round(hrvBase)} ms` });
  }
  const rhrBase = base("restingHr");
  if (day.restingHr != null && rhrBase) {
    parts.push({ key: "restingHr", label: "Resting HR", score: clamp(70 - 300 * (day.restingHr / rhrBase - 1)), detail: `baseline ${Math.round(rhrBase)} bpm` });
  }
  if (parts.length === 0) return null;
  return { score: Math.round(mean(parts.map((p) => p.score))), parts: parts.map((p) => ({ ...p, score: Math.round(p.score) })) };
}
