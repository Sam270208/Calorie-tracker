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

// ───────────── "Sync to Ember" Shortcut (version 2) ─────────────
// The downloadable Shortcut does no maths. For each health type it sends the
// raw details of every recent sample as text, one per line:
//   steps_v (values) · steps_d (start dates) · steps_s (sources) · sleep_e (end dates) …
// Everything below turns those lines into one number per day.

export const isShortcutSamples = (body: Record<string, unknown>) => String(body.v ?? "") === "2";

// Raise this when the reading rules below change. The first sync afterwards
// rewrites the recent days instead of only ever raising totals.
export const SHORTCUT_PARSER = 2;

const lines = (v: unknown): string[] =>
  String(v ?? "")
    .split(/\r?\n/)
    .map((s) => s.replace(/[  ]/g, " ").trim())
    .filter((s) => s !== "");

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A date as the iPhone writes it in text. The exact wording depends on the
 * phone's region ("29 Nov 2026 at 7:10 am", "Nov 29, 2026 at 7:10 AM",
 * "29/11/2026, 07:10", "2026-11-29T07:10:00+11:00"), so several are understood.
 * Returns my local calendar day and a wall-clock timestamp for measuring durations.
 */
export function parseWhen(raw: string): { day: string; at: number } | null {
  const s = raw.replace(/[  ]/g, " ").trim();
  let y = 0, mo = 0, d = 0, rest = s;
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]|$)/.exec(s);
  if (m) {
    [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    rest = s.slice(10);
  } else if ((m = /(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})/.exec(s))) {
    [d, mo, y] = [Number(m[1]), MONTHS.indexOf(m[2].toLowerCase()) + 1, Number(m[3])];
    rest = s.slice(m.index + m[0].length);
  } else if ((m = /([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s))) {
    [mo, d, y] = [MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2]), Number(m[3])];
    rest = s.slice(m.index + m[0].length);
  } else if ((m = /(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})/.exec(s))) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    [d, mo] = b > 12 ? [b, a] : [a, b]; // day first, as in Australia, unless that is impossible
    y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    rest = s.slice(m.index + m[0].length);
  } else return null;
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y >= 2000 && y < 2100)) return null;

  let [h, mi, sec] = [0, 0, 0];
  const t = /(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([ap])?\.?\s?(?:m\b)?/i.exec(rest);
  if (t) {
    [h, mi, sec] = [Number(t[1]), Number(t[2]), Number(t[3] ?? 0)];
    const ap = t[4]?.toLowerCase();
    if (ap === "p" && h < 12) h += 12;
    if (ap === "a" && h === 12) h = 0;
  }
  return { day: `${y}-${pad(mo)}-${pad(d)}`, at: Date.UTC(y, mo - 1, d, h, mi, sec) };
}

type DayValue = { date: string; value: number };

/** Add up a quantity per day. When two devices both count it (phone and ring), keep the larger, never both. */
function sumPerDay(values: number[], dates: string[], sources: string[]): DayValue[] | null {
  if (!values.length || values.length !== dates.length) return null;
  const bySource = new Map<string, number>();
  for (let i = 0; i < values.length; i++) {
    const when = parseWhen(dates[i]);
    if (!when) return null;
    const key = `${when.day}|${sources.length === values.length ? sources[i] : ""}`;
    bySource.set(key, (bySource.get(key) ?? 0) + values[i]);
  }
  const best = new Map<string, number>();
  for (const [key, total] of bySource) {
    const day = key.slice(0, 10);
    best.set(day, Math.max(best.get(day) ?? 0, total));
  }
  return [...best].map(([date, value]) => ({ date, value }));
}

function perDay(values: number[], dates: string[], how: "avg" | "last", today: string): DayValue[] {
  if (!values.length) return [];
  const groups = new Map<string, number[]>();
  const dated = values.length === dates.length ? dates.map(parseWhen) : null;
  values.forEach((v, i) => {
    const day = dated?.[i]?.day ?? today; // without readable dates, the reading counts for today
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day)!.push(v);
  });
  return [...groups].map(([date, xs]) => ({ date, value: how === "avg" ? xs.reduce((a, b) => a + b, 0) / xs.length : xs[xs.length - 1] }));
}

type Span = { from: number; to: number; stage: string };

/**
 * Two devices recording the same night give two overlapping timelines, and the
 * phone does not say which device a sleep sample came from. Each device's own
 * segments run end to end, so chaining every segment onto the timeline that
 * finished most recently before it started pulls the devices apart again.
 */
function timelines(spans: Span[]): Span[][] {
  const tracks: Span[][] = [];
  for (const span of [...spans].sort((x, y) => x.from - y.from || x.to - y.to)) {
    let best: Span[] | null = null;
    for (const t of tracks) {
      const end = t[t.length - 1].to;
      if (end <= span.from && (!best || end > best[best.length - 1].to)) best = t;
    }
    if (best) best.push(span);
    else tracks.push([span]);
  }
  return tracks;
}

/**
 * Sleep stages → minutes asleep per night, from the one device that saw the
 * most sleep that night. A night belongs to the day I woke up.
 */
function sleepPerNight(stages: string[], starts: string[], ends: string[]) {
  if (!stages.length || stages.length !== starts.length || stages.length !== ends.length) return null;
  const nights = new Map<string, Span[]>();
  for (let i = 0; i < stages.length; i++) {
    const [a, b] = [parseWhen(starts[i]), parseWhen(ends[i])];
    if (!a || !b) return null;
    const stage = stages[i].toLowerCase();
    // "In Bed" and "Awake" are not sleep (0 and 2 if the phone sends the raw codes).
    if (stage.includes("bed") || stage.includes("awake") || stage === "0" || stage === "2") continue;
    const minutes = (b.at - a.at) / 60000;
    if (!(minutes > 0 && minutes < 16 * 60)) continue;
    const night = new Date(b.at + 6 * 3600000).toISOString().slice(0, 10); // anything ending before 6 pm is that day's night
    if (!nights.has(night)) nights.set(night, []);
    nights.get(night)!.push({ from: a.at, to: b.at, stage });
  }
  const minutes = (spans: Span[], match?: (stage: string) => boolean) => spans.filter((x) => !match || match(x.stage)).reduce((sum, x) => sum + (x.to - x.from) / 60000, 0);
  return new Map(
    [...nights].map(([day, spans]) => {
      const best = timelines(spans).sort((x, y) => minutes(y) - minutes(x))[0];
      return [day, { total: minutes(best), deep: minutes(best, (st) => st.includes("deep") || st === "4"), rem: minutes(best, (st) => st.includes("rem") || st === "5") }];
    }),
  );
}

/**
 * Health hands energy over in the unit set on the phone, which in Australia is
 * kilojoules. Devices record whole calories, so kilojoule values are all
 * multiples of 4.184; that pattern (or an explicit unit) means convert.
 */
function energyToKcal(values: number[], units: string[]): number[] {
  const said = units.join(" ").toLowerCase();
  const looksKj = values.length >= 3 && values.filter((v) => Math.abs(v / 4.184 - Math.round(v / 4.184)) < 0.01).length >= values.length * 0.8 && values.some((v) => !Number.isInteger(v));
  const kj = said.includes("kj") || said.includes("kilojoule") || (!said.includes("cal") && looksKj);
  return kj ? values.map((v) => v / 4.184) : values;
}

export function parseShortcutSamples(body: Record<string, unknown>, today: string) {
  const provider = "apple_health";
  const metrics: { date: string; provider: string; metric: string; value: number; unit: string }[] = [];
  const unread: string[] = []; // what arrived but could not be understood, for the reply
  const add = (metric: string, rows: DayValue[] | null, label: string, got: number) => {
    if (rows === null) {
      if (got > 0) unread.push(label);
      return;
    }
    for (const r of rows) {
      if (r.date <= today && r.value > 0) metrics.push({ date: r.date, provider, metric, value: Math.round(r.value * 100) / 100, unit: METRIC_UNITS[metric] ?? "" });
    }
  };
  const vals = (key: string) => lines(body[key]).flatMap((l) => numbers(l).slice(0, 1));

  for (const [key, metric] of [["steps", "steps"], ["active", "activeKcal"]] as const) {
    const v = metric === "activeKcal" ? energyToKcal(vals(`${key}_v`), lines(body[`${key}_u`])) : vals(`${key}_v`);
    add(metric, sumPerDay(v, lines(body[`${key}_d`]), lines(body[`${key}_s`])), key, v.length);
  }

  const stages = lines(body.sleep_v);
  const nights = sleepPerNight(stages, lines(body.sleep_d), lines(body.sleep_e));
  if (nights === null && stages.length) unread.push("sleep");
  for (const [date, n] of nights ?? []) {
    if (date > today || n.total < 20 || n.total >= 24 * 60) continue;
    add("sleepMinutes", [{ date, value: n.total }], "sleep", 1);
    add("sleepDeepMinutes", [{ date, value: n.deep }], "sleep", 1);
    add("sleepRemMinutes", [{ date, value: n.rem }], "sleep", 1);
  }

  for (const [key, metric] of [["rhr", "restingHr"], ["hrv", "hrv"], ["spo2", "spo2"]] as const) {
    const v = vals(`${key}_v`).map((n) => (metric === "spo2" && n <= 1 ? n * 100 : n));
    add(metric, perDay(v, lines(body[`${key}_d`]), "avg", today), key, v.length);
  }

  const weightUnit = lines(body.weight_u).join(" ").toLowerCase();
  const toKg = weightUnit.includes("lb") || weightUnit.includes("pound") ? 0.45359237 : weightUnit.includes("st") ? 6.35029318 : 1;
  const weights = perDay(vals("weight_v"), lines(body.weight_d), "last", today)
    .filter((w) => w.date <= today)
    .map((w) => ({ date: w.date, weightKg: Math.round(w.value * toKg * 100) / 100 }));

  // Short hints I can read off a screenshot if something did not parse.
  const hints = unread.map((key) => {
    const d = lines(body[`${key}_d`]);
    return `${key}: ${lines(body[`${key}_v`]).length} values, ${d.length} dates${d[0] ? `, first "${d[0].slice(0, 40)}"` : ""}`;
  });
  const days = [...new Set([...metrics.map((m) => m.date), ...weights.map((w) => w.date)])].sort();
  return { provider, metrics, weights, days, unread, hints };
}
