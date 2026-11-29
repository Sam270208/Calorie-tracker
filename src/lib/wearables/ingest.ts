// Parsing for the iPhone Shortcut endpoint. Shortcuts hands values over in
// loose shapes (numbers, text with units, one value per line), so this is
// deliberately forgiving. Pure functions, no database.
import { addDays, toDay } from "@/lib/dates";
import { METRIC_UNITS } from "./types";

type Agg = "sum" | "avg" | "last";

// Accepted field names → normalised metric and how several samples combine.
const FIELDS: Record<string, { metric: string; agg: Agg; scale?: (n: number) => number }> = {
  steps: { metric: "steps", agg: "sum" },
  active_kcal: { metric: "activeKcal", agg: "sum" },
  active_energy: { metric: "activeKcal", agg: "sum" },
  hrv: { metric: "hrv", agg: "avg" },
  resting_hr: { metric: "restingHr", agg: "avg" },
  resting_heart_rate: { metric: "restingHr", agg: "avg" },
  spo2: { metric: "spo2", agg: "avg", scale: (n) => (n <= 1 ? n * 100 : n) }, // Health stores 0.97, I want 97
  blood_oxygen: { metric: "spo2", agg: "avg", scale: (n) => (n <= 1 ? n * 100 : n) },
  respiratory_rate: { metric: "respiratoryRate", agg: "avg" },
  wrist_temp: { metric: "skinTemp", agg: "avg" },
  skin_temp: { metric: "skinTemp", agg: "avg" },
  sleep_score: { metric: "sleepScore", agg: "last" },
  strain: { metric: "strain", agg: "last" },
};

/** Every number in a loose value: 8432, "8,432", "62 ms", "61\n64\n58", [61, 64]. */
export function numbers(value: unknown): number[] {
  if (value == null) return [];
  if (typeof value === "number") return Number.isFinite(value) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(numbers);
  if (typeof value === "object") return numbers((value as { value?: unknown }).value);
  return String(value)
    .split(/[\n;]+/)
    .map((line) => {
      const cleaned = line.trim().replace(/(\d),(\d{3})(?!\d)/g, "$1$2"); // thousands separators
      const m = /-?\d+(?:[.,]\d+)?/.exec(cleaned);
      return m ? parseFloat(m[0].replace(",", ".")) : NaN;
    })
    .filter((n) => Number.isFinite(n));
}

/** Sleep as minutes from "7.4" (hours), "444" (minutes), "7:24" / "7:24:00", "7h 24m", or several of those summed. */
export function sleepMinutes(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parts = Array.isArray(value) ? value : String(value).split(/[\n;]+/);
  let total = 0;
  let found = false;
  for (const raw of parts) {
    const s = String(raw).trim();
    if (!s) continue;
    const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
    const hm = /(\d+(?:[.,]\d+)?)\s*h(?:\D+(\d+)\s*m)?/i.exec(s);
    let minutes: number | null = null;
    if (clock) minutes = Number(clock[1]) * 60 + Number(clock[2]);
    else if (hm) minutes = parseFloat(hm[1].replace(",", ".")) * 60 + Number(hm[2] ?? 0);
    else {
      const [n] = numbers(s);
      if (n != null) minutes = n <= 24 ? n * 60 : n > 3600 ? n / 60 : n; // hours, seconds or minutes
    }
    if (minutes != null && minutes > 0) {
      total += minutes;
      found = true;
    }
  }
  return found ? Math.round(total) : null;
}

const combine = (xs: number[], agg: Agg) => (agg === "sum" ? xs.reduce((a, b) => a + b, 0) : agg === "avg" ? xs.reduce((a, b) => a + b, 0) / xs.length : xs[xs.length - 1]);

export function parseIngest(body: Record<string, unknown>, today: string) {
  const rawDate = String(body.date ?? "today").trim().toLowerCase();
  const date = rawDate === "yesterday" ? addDays(today, -1) : /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : today;
  const src = String(body.source ?? body.provider ?? "apple_health").toLowerCase();
  const provider = src.includes("luna") || src.includes("noise") ? "luna" : src.includes("hume") ? "hume" : "apple_health";

  const metrics: { date: string; provider: string; metric: string; value: number; unit: string }[] = [];
  const add = (metric: string, value: number) => {
    if (Number.isFinite(value) && !metrics.some((m) => m.metric === metric)) metrics.push({ date, provider, metric, value: Math.round(value * 100) / 100, unit: METRIC_UNITS[metric] ?? "" });
  };
  for (const [key, raw] of Object.entries(body)) {
    const field = FIELDS[key.toLowerCase()];
    if (!field) continue;
    const xs = numbers(raw).map((n) => (field.scale ? field.scale(n) : n));
    if (xs.length) add(field.metric, combine(xs, field.agg));
  }
  const sleep = sleepMinutes(body.sleep_minutes) ?? sleepMinutes(body.sleep_hours ?? body.sleep);
  if (sleep != null && sleep < 24 * 60) add("sleepMinutes", sleep);
  const deep = sleepMinutes(body.deep_sleep);
  if (deep != null) add("sleepDeepMinutes", deep);
  const rem = sleepMinutes(body.rem_sleep);
  if (rem != null) add("sleepRemMinutes", rem);

  const w = numbers(body.weight_kg ?? body.weight);
  const weights = w.length ? [{ date, weightKg: w[w.length - 1] }] : [];
  return { date, provider, metrics, weights };
}

// ───────────── Health Auto Export (App Store app) ─────────────
// The app's REST API automation posts { data: { metrics: [{ name, units, data: [...] }] } }.
// Shapes follow the developer's own receiver (github.com/HealthyApps/health-auto-export-server).

type HaeEntry = Record<string, unknown>;
type HaeMetric = { name?: unknown; units?: unknown; data?: unknown };

const HAE_FIELDS: Record<string, { metric: string; agg: Agg }> = {
  step_count: { metric: "steps", agg: "sum" },
  active_energy: { metric: "activeKcal", agg: "sum" },
  heart_rate_variability: { metric: "hrv", agg: "avg" },
  resting_heart_rate: { metric: "restingHr", agg: "avg" },
  blood_oxygen_saturation: { metric: "spo2", agg: "avg" },
  respiratory_rate: { metric: "respiratoryRate", agg: "avg" },
  apple_sleeping_wrist_temperature: { metric: "skinTemp", agg: "avg" },
};

export function isHealthAutoExport(body: Record<string, unknown>): boolean {
  const data = body.data as { metrics?: unknown; workouts?: unknown } | undefined;
  return Boolean(data && typeof data === "object" && (Array.isArray(data.metrics) || Array.isArray(data.workouts)));
}

/** The phone sends local timestamps ("2026-11-29 07:10:00 +1100"), so the first ten characters are my calendar day. */
function haeDay(value: unknown): string | null {
  const s = String(value ?? "").trim();
  if (/Z$/i.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : toDay(d);
  }
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : NaN);

export function parseHealthAutoExport(body: Record<string, unknown>) {
  const list = ((body.data as { metrics?: unknown } | undefined)?.metrics ?? []) as HaeMetric[];
  const provider = "apple_health";
  const samples = new Map<string, { metric: string; agg: Agg; date: string; values: number[] }>();
  const push = (metric: string, agg: Agg, date: string, value: number) => {
    if (!Number.isFinite(value)) return;
    const key = `${date}|${metric}`;
    if (!samples.has(key)) samples.set(key, { metric, agg, date, values: [] });
    samples.get(key)!.values.push(value);
  };
  const weightByDay = new Map<string, number>();

  for (const m of Array.isArray(list) ? list : []) {
    const name = String(m?.name ?? "").toLowerCase();
    const units = String(m?.units ?? "").toLowerCase();
    const entries = (Array.isArray(m?.data) ? m.data : []) as HaeEntry[];

    if (name === "sleep_analysis") {
      const toMin = (v: unknown) => (Number.isFinite(num(v)) ? num(v) * (units.startsWith("min") ? 1 : 60) : 0);
      for (const e of entries) {
        if (typeof e.value === "string") {
          // One entry per sleep stage (aggregation off).
          const stage = e.value.toLowerCase();
          const date = haeDay(e.endDate ?? e.date);
          if (!date || stage.includes("awake") || stage.includes("bed")) continue;
          push("sleepMinutes", "sum", date, toMin(e.qty));
          if (stage.includes("deep")) push("sleepDeepMinutes", "sum", date, toMin(e.qty));
          if (stage.includes("rem")) push("sleepRemMinutes", "sum", date, toMin(e.qty));
          continue;
        }
        // One entry per night. The night belongs to the day I woke up.
        const date = haeDay(e.sleepEnd ?? e.date);
        if (!date) continue;
        const [core, deep, rem, asleep, total] = [e.core, e.deep, e.rem, e.asleep, e.totalSleep].map(toMin);
        const stages = core + deep + rem;
        // "asleep" is the whole night on some versions and only the unstaged part on others.
        const minutes = total > 0 ? total : asleep >= stages * 0.95 ? asleep : asleep + stages;
        if (minutes > 0) push("sleepMinutes", "sum", date, minutes);
        if (deep > 0) push("sleepDeepMinutes", "sum", date, deep);
        if (rem > 0) push("sleepRemMinutes", "sum", date, rem);
      }
      continue;
    }

    if (name === "weight_body_mass") {
      for (const e of entries) {
        const date = haeDay(e.date);
        const kg = num(e.qty) * (units.startsWith("lb") ? 0.45359237 : 1);
        if (date && Number.isFinite(kg)) weightByDay.set(date, Math.round(kg * 100) / 100); // last reading of the day wins
      }
      continue;
    }

    const field = HAE_FIELDS[name];
    if (!field) continue;
    for (const e of entries) {
      const date = haeDay(e.date);
      let v = num(e.qty);
      if (!date || !Number.isFinite(v)) continue;
      if (field.metric === "activeKcal" && units === "kj") v /= 4.184;
      if (field.metric === "spo2" && v <= 1) v *= 100;
      if (field.metric === "skinTemp" && units.includes("f")) v = ((v - 32) * 5) / 9;
      push(field.metric, field.agg, date, v);
    }
  }

  const metrics = [...samples.values()]
    .map((s) => ({ date: s.date, provider, metric: s.metric, value: Math.round(combine(s.values, s.agg) * 100) / 100, unit: METRIC_UNITS[s.metric] ?? "" }))
    .filter((m) => m.value > 0 && !(m.metric.startsWith("sleep") && m.value >= 24 * 60));
  const weights = [...weightByDay].map(([date, weightKg]) => ({ date, weightKg }));
  const days = [...new Set([...metrics.map((m) => m.date), ...weights.map((w) => w.date)])].sort();
  return { provider, metrics, weights, days };
}
