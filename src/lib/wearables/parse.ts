// Browser-side parsers. Files are read on the device and reduced to daily
// values before anything is uploaded: an Apple Health export.xml is often
// hundreds of MB, far beyond what a serverless request can carry.
import { addDays } from "@/lib/dates";
import { METRIC_UNITS, type MetricRow, type ParsedImport, type WeightRow, type WorkoutRow } from "./types";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

// ───────────────────────── Apple Health export.xml ─────────────────────────

/** Which device wrote a record, judged by the Apple Health source name. */
export function providerForSource(sourceName: string): string {
  const s = sourceName.toLowerCase();
  if (s.includes("hume")) return "hume";
  if (s.includes("luna") || s.includes("noise")) return "luna";
  return "apple_health";
}

const SUM_TYPES: Record<string, string> = {
  HKQuantityTypeIdentifierStepCount: "steps",
  HKQuantityTypeIdentifierActiveEnergyBurned: "activeKcal",
};
const AVG_TYPES: Record<string, string> = {
  HKQuantityTypeIdentifierRestingHeartRate: "restingHr",
  HKQuantityTypeIdentifierHeartRateVariabilitySDNN: "hrv",
  HKQuantityTypeIdentifierOxygenSaturation: "spo2",
  HKQuantityTypeIdentifierRespiratoryRate: "respiratoryRate",
  HKQuantityTypeIdentifierAppleSleepingWristTemperature: "skinTemp",
  HKQuantityTypeIdentifierBodyTemperature: "skinTemp",
};
const SLEEP_TYPE = "HKCategoryTypeIdentifierSleepAnalysis";
const WEIGHT_TYPE = "HKQuantityTypeIdentifierBodyMass";

const attrCache = new Map<string, RegExp>();
function attr(tag: string, name: string): string | null {
  let re = attrCache.get(name);
  if (!re) attrCache.set(name, (re = new RegExp(`\\s${name}="([^"]*)"`)));
  const m = re.exec(tag);
  return m ? m[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&apos;/g, "'") : null;
}

/** "2026-05-01 07:12:33 +1000" → epoch ms */
function stamp(s: string): number {
  const iso = `${s.slice(0, 10)}T${s.slice(11, 19)}${s.slice(20, 23)}:${s.slice(23, 25)}`;
  return Date.parse(iso);
}

/** The night a sleep segment belongs to: anything ending from 6 pm counts toward the next morning. */
function wakeDate(end: string): string {
  const day = end.slice(0, 10);
  return Number(end.slice(11, 13)) >= 18 ? addDays(day, 1) : day;
}

function workoutType(raw: string): string {
  return raw
    .replace(/^HKWorkoutActivityType/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim() || "Workout";
}

export type AppleProgress = { bytes: number; total: number; records: number };

/**
 * Stream an Apple Health export.xml and reduce it to daily values.
 * Memory stays flat: only per-day aggregates are kept, never the records.
 */
export async function parseAppleHealth(file: File, onProgress?: (p: AppleProgress) => void): Promise<ParsedImport> {
  // Sum-type metrics are kept per source app/device first, then the largest
  // source per day wins. That stops the phone and a band double counting steps.
  const sums = new Map<string, number>(); // provider|source|date|metric
  const avgs = new Map<string, { sum: number; n: number }>(); // provider|date|metric
  const weights = new Map<string, { at: string; kg: number }>();
  const workouts: WorkoutRow[] = [];
  let current: WorkoutRow | null = null;
  let records = 0;

  const addSum = (provider: string, source: string, date: string, metric: string, v: number) => {
    const k = `${provider}|${source}|${date}|${metric}`;
    sums.set(k, (sums.get(k) ?? 0) + v);
  };
  const addAvg = (provider: string, date: string, metric: string, v: number) => {
    const k = `${provider}|${date}|${metric}`;
    const cur = avgs.get(k);
    if (cur) {
      cur.sum += v;
      cur.n++;
    } else avgs.set(k, { sum: v, n: 1 });
  };

  const handleRecord = (tag: string) => {
    const type = attr(tag, "type");
    if (!type) return;
    const isSum = type in SUM_TYPES;
    const isAvg = type in AVG_TYPES;
    if (!isSum && !isAvg && type !== SLEEP_TYPE && type !== WEIGHT_TYPE) return;
    const start = attr(tag, "startDate");
    const end = attr(tag, "endDate") ?? start;
    if (!start || !end || !DAY_RE.test(start.slice(0, 10))) return;
    const source = attr(tag, "sourceName") ?? "";
    const provider = providerForSource(source);
    const rawValue = attr(tag, "value") ?? "";
    const unit = attr(tag, "unit") ?? "";
    records++;

    if (type === SLEEP_TYPE) {
      if (!rawValue.includes("Asleep")) return; // skip InBed / Awake
      const minutes = (stamp(end) - stamp(start)) / 60000;
      if (!(minutes > 0) || minutes > 24 * 60) return;
      const date = wakeDate(end);
      addSum(provider, source, date, "sleepMinutes", minutes);
      if (rawValue.endsWith("AsleepDeep")) addSum(provider, source, date, "sleepDeepMinutes", minutes);
      if (rawValue.endsWith("AsleepREM")) addSum(provider, source, date, "sleepRemMinutes", minutes);
      return;
    }

    const value = Number(rawValue);
    if (!Number.isFinite(value)) return;
    const date = start.slice(0, 10);

    if (type === WEIGHT_TYPE) {
      const kg = unit === "lb" ? value * 0.45359237 : unit === "g" ? value / 1000 : value;
      const cur = weights.get(date);
      if (kg > 20 && kg < 400 && (!cur || start > cur.at)) weights.set(date, { at: start, kg });
      return;
    }
    if (isSum) {
      const metric = SUM_TYPES[type];
      const v = metric === "activeKcal" && unit === "kJ" ? value / 4.184 : value;
      addSum(provider, source, date, metric, v);
      return;
    }
    const metric = AVG_TYPES[type];
    let v = value;
    if (metric === "spo2" && v <= 1) v *= 100;
    if (metric === "skinTemp" && unit === "degF") v = ((v - 32) * 5) / 9;
    addAvg(provider, date, metric, v);
  };

  const handleWorkoutOpen = (tag: string) => {
    const start = attr(tag, "startDate");
    if (!start) return;
    let duration = Number(attr(tag, "duration") ?? "");
    const dUnit = attr(tag, "durationUnit") ?? "min";
    if (!Number.isFinite(duration)) {
      const end = attr(tag, "endDate");
      duration = end ? (stamp(end) - stamp(start)) / 60000 : 0;
    } else if (dUnit === "s") duration /= 60;
    else if (dUnit === "hr") duration *= 60;
    let calories: number | null = Number(attr(tag, "totalEnergyBurned") ?? "");
    if (!Number.isFinite(calories) || calories === 0) calories = null;
    else if (attr(tag, "totalEnergyBurnedUnit") === "kJ") calories /= 4.184;
    current = {
      provider: providerForSource(attr(tag, "sourceName") ?? ""),
      date: start.slice(0, 10),
      startAt: start,
      type: workoutType(attr(tag, "workoutActivityType") ?? ""),
      durationMinutes: round(duration, 1),
      calories,
      avgHr: null,
    };
    if (tag.endsWith("/>")) closeWorkout();
  };
  const handleWorkoutStat = (tag: string) => {
    if (!current) return;
    const type = attr(tag, "type");
    if (type === "HKQuantityTypeIdentifierActiveEnergyBurned") {
      const sum = Number(attr(tag, "sum") ?? "");
      if (Number.isFinite(sum)) current.calories = attr(tag, "unit") === "kJ" ? sum / 4.184 : sum;
    } else if (type === "HKQuantityTypeIdentifierHeartRate") {
      const avg = Number(attr(tag, "average") ?? "");
      if (Number.isFinite(avg)) current.avgHr = avg;
    }
  };
  function closeWorkout() {
    if (current) {
      workouts.push({
        ...current,
        calories: current.calories != null ? Math.round(current.calories) : null,
        avgHr: current.avgHr != null ? Math.round(current.avgHr) : null,
      });
    }
    current = null;
  }

  const TAG = /<(Record|Workout|WorkoutStatistics)\s[^>]*>|<\/Workout>/g;
  const reader = file.stream().getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let bytes = 0;
  let lastReport = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (value) {
      bytes += value.byteLength;
      buffer += decoder.decode(value, { stream: true });
    }
    TAG.lastIndex = 0;
    let m: RegExpExecArray | null;
    let consumed = 0;
    while ((m = TAG.exec(buffer))) {
      consumed = TAG.lastIndex;
      const tag = m[0];
      if (m[1] === "Record") handleRecord(tag);
      else if (m[1] === "Workout") handleWorkoutOpen(tag);
      else if (m[1] === "WorkoutStatistics") handleWorkoutStat(tag);
      else closeWorkout();
    }
    // Keep only a possibly unfinished tag at the end of the buffer.
    const lastOpen = buffer.lastIndexOf("<");
    buffer = lastOpen >= consumed && buffer.indexOf(">", lastOpen) === -1 ? buffer.slice(lastOpen) : "";
    if (onProgress && (done || bytes - lastReport > 4_000_000)) {
      lastReport = bytes;
      onProgress({ bytes, total: file.size, records });
      await new Promise((r) => setTimeout(r)); // let the UI repaint
    }
    if (done) break;
  }
  closeWorkout();

  const best = new Map<string, number>(); // provider|date|metric → largest source total
  for (const [k, v] of sums) {
    const [provider, , date, metric] = k.split("|");
    const key = `${provider}|${date}|${metric}`;
    if (v > (best.get(key) ?? -Infinity)) best.set(key, v);
  }
  const metrics: MetricRow[] = [];
  for (const [k, v] of best) {
    const [provider, date, metric] = k.split("|");
    metrics.push({ provider, date, metric, value: Math.round(v), unit: METRIC_UNITS[metric] ?? "" });
  }
  for (const [k, v] of avgs) {
    const [provider, date, metric] = k.split("|");
    metrics.push({ provider, date, metric, value: round(v.sum / v.n, metric === "skinTemp" || metric === "spo2" ? 2 : 1), unit: METRIC_UNITS[metric] ?? "" });
  }
  metrics.sort((a, b) => a.date.localeCompare(b.date));
  const weightRows: WeightRow[] = [...weights].map(([date, w]) => ({ date, weightKg: round(w.kg, 2) })).sort((a, b) => a.date.localeCompare(b.date));
  return { metrics, weights: weightRows, workouts };
}

// ───────────────────────────────── CSV ─────────────────────────────────

export type CsvTable = { headers: string[]; rows: string[][] };

export function parseCsv(text: string): CsvTable {
  text = text.replace(/^﻿/, "");
  const firstLine = text.slice(0, text.indexOf("\n") === -1 ? text.length : text.indexOf("\n"));
  const delim = [",", ";", "\t"].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      cell = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some((x) => x !== "")) rows.push(row);
  const [headers = [], ...body] = rows;
  return { headers, rows: body };
}

/** Column roles: "ignore", "date", "weight", or a normalised metric id. */
export const CSV_TARGETS: { value: string; label: string }[] = [
  { value: "ignore", label: "Ignore" },
  { value: "date", label: "Date" },
  { value: "steps", label: "Steps" },
  { value: "activeKcal", label: "Active energy (kcal)" },
  { value: "strain", label: "Strain" },
  { value: "sleepMinutes", label: "Sleep duration" },
  { value: "sleepDeepMinutes", label: "Deep sleep" },
  { value: "sleepRemMinutes", label: "REM sleep" },
  { value: "sleepScore", label: "Sleep score" },
  { value: "restingHr", label: "Resting HR (bpm)" },
  { value: "hrv", label: "HRV (ms)" },
  { value: "spo2", label: "SpO₂ (%)" },
  { value: "skinTemp", label: "Skin temp (°C)" },
  { value: "respiratoryRate", label: "Respiratory rate" },
  { value: "weight", label: "Body weight (kg)" },
];

const HEADER_RULES: [RegExp, string][] = [
  [/sleep.*score|score.*sleep/, "sleepScore"],
  [/deep/, "sleepDeepMinutes"],
  [/\brem\b|rem.?sleep/, "sleepRemMinutes"],
  [/sleep|asleep/, "sleepMinutes"],
  [/rest.*(hr|heart|bpm)|\brhr\b/, "restingHr"],
  [/hrv|variab/, "hrv"],
  [/spo2|oxygen|o2/, "spo2"],
  [/temp/, "skinTemp"],
  [/resp|breath/, "respiratoryRate"],
  [/strain/, "strain"],
  [/step/, "steps"],
  [/active.*(cal|energy|kcal)|calories|kcal/, "activeKcal"],
  [/weight|body.?mass/, "weight"],
  [/date|day|timestamp|time/, "date"],
];

/** First guess at what each column holds, from its header. Each role is used once. */
export function suggestMapping(headers: string[]): string[] {
  const used = new Set<string>();
  return headers.map((h) => {
    const key = h.toLowerCase();
    for (const [re, target] of HEADER_RULES) {
      if (re.test(key) && !used.has(target)) {
        used.add(target);
        return target;
      }
    }
    return "ignore";
  });
}

export type SleepUnit = "hours" | "minutes" | "seconds";

/** Guess the unit of the sleep column from its header and typical size. */
export function guessSleepUnit(table: CsvTable, mapping: string[]): SleepUnit {
  const i = mapping.indexOf("sleepMinutes");
  if (i === -1) return "hours";
  const h = table.headers[i].toLowerCase();
  if (/hour|hrs|\(h\)/.test(h)) return "hours";
  if (/sec/.test(h)) return "seconds";
  if (/min/.test(h)) return "minutes";
  const vals = table.rows.map((r) => parseNumber(r[i])).filter((v): v is number => v != null);
  const mid = vals.sort((a, b) => a - b)[Math.floor(vals.length / 2)] ?? 0;
  return mid <= 24 ? "hours" : mid > 1500 ? "seconds" : "minutes";
}

function parseNumber(s: string | undefined): number | null {
  if (s == null || s === "") return null;
  // "7:45" style durations → decimal
  const hm = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (hm) return Number(hm[1]) + Number(hm[2]) / 60 + Number(hm[3] ?? 0) / 3600;
  const n = Number(s.replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) && /\d/.test(s) ? n : null;
}

/** Accepts 2026-05-01…, 2026/05/01, and day-first 01/05/2026 (month-first when unambiguous). */
export function parseCsvDate(s: string): string | null {
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s);
  if (m) {
    let d = Number(m[1]);
    let mo = Number(m[2]);
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${m[3]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  return null;
}

const CSV_SUM = new Set(["steps", "activeKcal"]);
const SLEEP_COLS = new Set(["sleepMinutes", "sleepDeepMinutes", "sleepRemMinutes"]);

export function csvToImport(table: CsvTable, mapping: string[], provider: string, sleepUnit: SleepUnit): ParsedImport & { skippedRows: number } {
  const dateCol = mapping.indexOf("date");
  const acc = new Map<string, { sum: number; n: number }>(); // date|target
  let skippedRows = 0;
  for (const row of table.rows) {
    const date = dateCol === -1 ? null : parseCsvDate(row[dateCol] ?? "");
    if (!date) {
      skippedRows++;
      continue;
    }
    mapping.forEach((target, i) => {
      if (target === "ignore" || target === "date") return;
      let v = parseNumber(row[i]);
      if (v == null) return;
      if (SLEEP_COLS.has(target)) v = sleepUnit === "hours" ? v * 60 : sleepUnit === "seconds" ? v / 60 : v;
      if (target === "spo2" && v <= 1) v *= 100;
      const k = `${date}|${target}`;
      const cur = acc.get(k);
      if (cur) {
        cur.sum += v;
        cur.n++;
      } else acc.set(k, { sum: v, n: 1 });
    });
  }
  const metrics: MetricRow[] = [];
  const weights: WeightRow[] = [];
  for (const [k, a] of acc) {
    const [date, target] = k.split("|");
    const v = CSV_SUM.has(target) ? a.sum : a.sum / a.n;
    if (target === "weight") {
      if (v > 20 && v < 400) weights.push({ date, weightKg: round(v, 2) });
    } else if (v > 0 || target === "skinTemp") {
      metrics.push({ provider, date, metric: target, value: round(v, 2), unit: METRIC_UNITS[target] ?? "" });
    }
  }
  metrics.sort((a, b) => a.date.localeCompare(b.date));
  weights.sort((a, b) => a.date.localeCompare(b.date));
  return { metrics, weights, workouts: [], skippedRows };
}

// ─────────────────────────────── Preview ───────────────────────────────

export type ImportSummary = {
  from: string | null;
  to: string | null;
  byProvider: { provider: string; metrics: { metric: string; days: number }[] }[];
  weights: number;
  workouts: number;
};

export function summarise(p: ParsedImport): ImportSummary {
  const dates = [...p.metrics.map((m) => m.date), ...p.weights.map((w) => w.date), ...p.workouts.map((w) => w.date)].sort();
  const counts = new Map<string, Map<string, number>>();
  for (const m of p.metrics) {
    if (!counts.has(m.provider)) counts.set(m.provider, new Map());
    const c = counts.get(m.provider)!;
    c.set(m.metric, (c.get(m.metric) ?? 0) + 1);
  }
  return {
    from: dates[0] ?? null,
    to: dates[dates.length - 1] ?? null,
    byProvider: [...counts].map(([provider, c]) => ({ provider, metrics: [...c].map(([metric, days]) => ({ metric, days })) })),
    weights: p.weights.length,
    workouts: p.workouts.length,
  };
}

export function filterSince(p: ParsedImport, since: string | null): ParsedImport {
  if (!since) return p;
  return {
    metrics: p.metrics.filter((m) => m.date >= since),
    weights: p.weights.filter((w) => w.date >= since),
    workouts: p.workouts.filter((w) => w.date >= since),
  };
}
