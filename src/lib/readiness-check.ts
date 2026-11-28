// Morning readiness: how recovered I look today and what that means for training.
// Rule-based and transparent; no Claude call, so it is instant and free.
import { db } from "./db";
import { addDays, rangeDays, today as todayFn } from "./dates";
import { fmtSleep, getDailyMetrics } from "./wearables/read";
import { readiness, type Readiness } from "./wearables/readiness";

export type Feel = 1 | 2 | 3; // rough | ok | great
export type Level = "ready" | "steady" | "easy" | "unknown";

export type MorningCheck = {
  day: string;
  level: Level;
  score: number | null;
  headline: string;
  advice: string;
  reasons: string[];
  feel: Feel | null;
  hasData: boolean;
  parts: Readiness["parts"];
};

const LEVELS: Level[] = ["easy", "steady", "ready"];

/** Combine the measured score with how I say I feel. Feeling rough always counts. */
export function decideLevel(score: number | null, feel: Feel | null): Level {
  if (score == null && feel == null) return "unknown";
  let i = score == null ? (feel === 1 ? 0 : 2) : score >= 70 ? 2 : score >= 50 ? 1 : 0;
  if (score != null) {
    if (feel === 1) i = Math.max(0, i - 1);
    if (feel === 3 && score >= 60) i = Math.min(2, i + 1);
  }
  return LEVELS[i];
}

const COPY: Record<Level, { headline: string; advice: string }> = {
  ready: { headline: "Good to go", advice: "Recovery looks solid. Train as planned." },
  steady: { headline: "Train, but leave a little in the tank", advice: "Recovery is a bit under your usual. Do the session, and stop a rep earlier than normal." },
  easy: { headline: "Take it easier today", advice: "Recovery is well under your usual. A lighter session or a rest day will serve you better than pushing." },
  unknown: { headline: "No recovery data yet", advice: "Tell me how you feel, or sync your sleep and heart data, and I will tailor today." },
};

export async function getMorningCheck(day = todayFn()): Promise<MorningCheck> {
  const [metrics, feelRow] = await Promise.all([
    getDailyMetrics(addDays(day, -28), day),
    db.wearableMetric.findUnique({ where: { provider_date_metric: { provider: "manual", date: day, metric: "feel" } } }),
  ]);
  const m = metrics.get(day);
  const history = rangeDays(addDays(day, -28), addDays(day, -1))
    .map((d) => metrics.get(d))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const r = readiness(m, history);
  const feel = feelRow && [1, 2, 3].includes(feelRow.value) ? (feelRow.value as Feel) : null;
  const level = decideLevel(r?.score ?? null, feel);

  // Say what moved, in my own units, against my own recent normal.
  const avg = (key: string) => {
    const xs = history.map((h) => h[key]).filter((v): v is number => v != null && v > 0);
    return xs.length >= 5 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const reasons: string[] = [];
  if (m?.sleepMinutes != null) {
    const usual = avg("sleepMinutes");
    const diff = usual != null ? Math.round(m.sleepMinutes - usual) : null;
    reasons.push(`Slept ${fmtSleep(m.sleepMinutes)}${diff != null && Math.abs(diff) >= 15 ? `, ${fmtSleep(Math.abs(diff))} ${diff < 0 ? "less" : "more"} than usual` : usual != null ? ", about your usual" : ""}`);
  }
  if (m?.hrv != null) {
    const base = avg("hrv");
    const pct = base ? Math.round((m.hrv / base - 1) * 100) : null;
    reasons.push(`HRV ${Math.round(m.hrv)} ms${pct != null ? (Math.abs(pct) < 5 ? ", at your baseline" : `, ${Math.abs(pct)}% ${pct < 0 ? "below" : "above"} baseline`) : ""}`);
  }
  if (m?.restingHr != null) {
    const base = avg("restingHr");
    const diff = base ? Math.round(m.restingHr - base) : null;
    reasons.push(`Resting HR ${Math.round(m.restingHr)} bpm${diff != null ? (Math.abs(diff) < 2 ? ", at your baseline" : `, ${Math.abs(diff)} ${diff > 0 ? "above" : "below"} baseline`) : ""}`);
  }
  if (feel) reasons.push(`You said you feel ${feel === 1 ? "rough" : feel === 2 ? "OK" : "great"}`);

  return { day, level, score: r?.score ?? null, ...COPY[level], reasons, feel, hasData: Boolean(r), parts: r?.parts ?? [] };
}
