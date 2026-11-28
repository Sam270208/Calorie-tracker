import { cache } from "react";
import { db } from "@/lib/db";

// When several sources report the same metric for a day, prefer what I typed
// in, then the dedicated devices, then the generic Apple Health feed.
export const PROVIDER_PRIORITY = ["manual", "hume", "luna", "spike", "apple_health"];

export type DayMetrics = Record<string, number>;

/**
 * Normalised metrics per day ("YYYY-MM-DD" → { steps, sleepMinutes, … }), one value per metric.
 * cache() shares one read between the cards on a page that ask for the same range.
 */
export const getDailyMetrics = cache(async (from: string, to: string): Promise<Map<string, DayMetrics>> => {
  const rows = await db.wearableMetric.findMany({ where: { date: { gte: from, lte: to } } });
  const rank = (p: string) => {
    const i = PROVIDER_PRIORITY.indexOf(p);
    return i === -1 ? PROVIDER_PRIORITY.length : i;
  };
  const best = new Map<string, { rank: number; value: number }>();
  for (const r of rows) {
    const key = `${r.date}|${r.metric}`;
    const cur = best.get(key);
    if (!cur || rank(r.provider) < cur.rank) best.set(key, { rank: rank(r.provider), value: r.value });
  }
  const out = new Map<string, DayMetrics>();
  for (const [key, v] of best) {
    const [date, metric] = key.split("|");
    if (!out.has(date)) out.set(date, {});
    out.get(date)![metric] = v.value;
  }
  return out;
});

export const METRIC_INFO: Record<string, { label: string; unit: string; digits: number }> = {
  steps: { label: "Steps", unit: "steps", digits: 0 },
  activeKcal: { label: "Active energy", unit: "kcal", digits: 0 },
  strain: { label: "Strain", unit: "", digits: 1 },
  sleepMinutes: { label: "Sleep", unit: "min", digits: 0 },
  sleepScore: { label: "Sleep score", unit: "", digits: 0 },
  sleepDeepMinutes: { label: "Deep sleep", unit: "min", digits: 0 },
  sleepRemMinutes: { label: "REM sleep", unit: "min", digits: 0 },
  restingHr: { label: "Resting HR", unit: "bpm", digits: 0 },
  hrv: { label: "HRV", unit: "ms", digits: 0 },
  spo2: { label: "SpO₂", unit: "%", digits: 1 },
  skinTemp: { label: "Skin temp", unit: "°C", digits: 1 },
  respiratoryRate: { label: "Respiratory rate", unit: "br/min", digits: 1 },
};

export const fmtSleep = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(Math.round(minutes % 60)).padStart(2, "0")}m`;
