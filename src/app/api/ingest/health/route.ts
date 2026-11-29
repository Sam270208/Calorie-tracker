import { NextResponse } from "next/server";
import { authToken, safeEqual } from "@/lib/auth";
import { db, hasDatabase } from "@/lib/db";
import { addDays, today } from "@/lib/dates";
import { kcalToKj } from "@/lib/energy";
import { SHORTCUT_PARSER, isHealthAutoExport, isShortcutSamples, parseHealthAutoExport, parseIngest, parseShortcutSamples } from "@/lib/wearables/ingest";
import { fmtSleep } from "@/lib/wearables/read";
import { writeImport } from "@/lib/wearables/store";

export const dynamic = "force-dynamic";

export const maxDuration = 120;

const APP_SYNC = "Health Auto Export";

// Totals that only grow during a day. The Shortcut looks back over a rolling
// window, so its oldest day is partial and must never replace a fuller total.
const ONLY_GROWS = new Set(["steps", "activeKcal", "sleepMinutes"]);

// Endpoint for my iPhone, which reads Apple Health (where the Luna Ring and
// Hume Band write) and posts the numbers here. Three senders are understood:
// the downloadable "Sync to Ember" Shortcut, the Health Auto Export app, and a
// hand-built Shortcut. All authenticate with a personal token created on the
// Devices page (the downloadable Shortcut carries it in its sync link).
export async function POST(request: Request) {
  if (!hasDatabase()) return NextResponse.json({ ok: false, error: "No database configured" }, { status: 503 });
  const header = request.headers.get("authorization") ?? "";
  const token = (header.startsWith("Bearer ") ? header.slice(7) : (request.headers.get("x-ember-token") ?? new URL(request.url).searchParams.get("token") ?? "")).trim();
  const settings = await db.userSettings.findUnique({ where: { id: 1 }, select: { ingestTokenHash: true } });
  if (!token || !settings?.ingestTokenHash || !safeEqual(await authToken(`ingest:${token}`), settings.ingestTokenHash)) {
    return NextResponse.json({ ok: false, error: "Unauthorised" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Send a JSON object, e.g. {\"steps\": 8432, \"sleep_hours\": 7.4}" }, { status: 400 });
  }

  if (isShortcutSamples(body)) {
    const day = today();
    const parsed = parseShortcutSamples(body, day);
    const part = String(body.part ?? "core").slice(0, 20);
    const fileName = `Sync to Ember (${part})`;

    // The reading rules changed since this part last synced: clear what the old
    // rules saved for the past week, so corrected numbers are not held back.
    const last = await db.wearableRawImport.findFirst({ where: { fileName }, orderBy: { id: "desc" }, select: { payload: true } });
    const lastParser = Number((last?.payload as { _parser?: unknown } | null)?._parser ?? 1);
    if (last && lastParser < SHORTCUT_PARSER && part === "core") {
      await db.wearableMetric.deleteMany({
        where: { provider: parsed.provider, source: "api", date: { gte: addDays(day, -7) }, metric: { in: ["sleepMinutes", "sleepDeepMinutes", "sleepRemMinutes", "activeKcal"] } },
      });
    }

    // Drop any running total that is lower than what is already saved for that day.
    const existing = await db.wearableMetric.findMany({ where: { provider: parsed.provider, date: { in: parsed.days }, metric: { in: [...ONLY_GROWS] } } });
    const saved = new Map(existing.map((e) => [`${e.date}|${e.metric}`, e.value]));
    const lower = (date: string, metric: string, value: number) => (saved.get(`${date}|${metric}`) ?? 0) > value;
    const shorterNights = new Set(parsed.metrics.filter((m) => m.metric === "sleepMinutes" && lower(m.date, m.metric, m.value)).map((m) => m.date));
    const metrics = parsed.metrics.filter((m) => (m.metric.startsWith("sleep") ? !shorterNights.has(m.date) : !(ONLY_GROWS.has(m.metric) && lower(m.date, m.metric, m.value))));
    await writeImport({ source: "api", metrics, weights: parsed.weights });

    // One small receipt per part, with the raw text trimmed, so a misread can be diagnosed later.
    const trimmed = { ...Object.fromEntries(Object.entries(body).map(([k, v]) => [k, String(v ?? "").slice(0, 1500)])), _parser: SHORTCUT_PARSER };
    await db.$transaction([
      db.wearableRawImport.deleteMany({ where: { fileName } }),
      db.wearableRawImport.create({ data: { provider: parsed.provider, source: "api", fileName, payload: trimmed } }),
    ]);
    if (parsed.days.length) {
      await db.wearableProvider.updateMany({ where: { id: parsed.provider }, data: { status: "connected", lastSyncAt: new Date(), lastSyncStatus: `Shortcut sent ${part} data` } });
    }

    // The Shortcut shows this reply as a notification, so it is one plain sentence.
    const latest = (metric: string) => parsed.metrics.filter((m) => m.metric === metric).sort((a, b) => b.date.localeCompare(a.date))[0];
    const [steps, sleep, active] = [latest("steps"), latest("sleepMinutes"), latest("activeKcal")];
    const bits = [
      steps && `${Math.round(steps.value).toLocaleString("en-AU")} steps`,
      sleep && `${fmtSleep(sleep.value)} sleep`,
      active && `${Math.round(kcalToKj(active.value)).toLocaleString("en-AU")} kJ active`,
      ...(part === "core" ? [] : [`${parsed.metrics.length + parsed.weights.length} ${part} readings`]),
    ].filter(Boolean);
    const message =
      (bits.length ? `Synced: ${bits.join(", ")}.` : "Connected, but there was no new health data to save.") +
      (parsed.hints.length ? ` Could not read ${parsed.hints.join("; ")}. Send Claude a screenshot of this.` : "");
    return new NextResponse(message, { headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  if (isHealthAutoExport(body)) {
    const { provider, metrics, weights, days } = parseHealthAutoExport(body);
    const counts = await writeImport({ source: "api", metrics, weights });
    // The app syncs many times a day, so keep one small receipt rather than every payload.
    const summary = { days, saved: [...new Set(metrics.map((m) => m.metric))], weights: weights.length };
    await db.$transaction([
      db.wearableRawImport.deleteMany({ where: { fileName: APP_SYNC } }),
      db.wearableRawImport.create({ data: { provider, source: "api", fileName: APP_SYNC, payload: summary } }),
    ]);
    if (days.length) {
      await db.wearableProvider.updateMany({ where: { id: provider }, data: { status: "connected", lastSyncAt: new Date(), lastSyncStatus: `${APP_SYNC} sent ${counts.metrics} values` } });
    }
    return NextResponse.json({ ok: true, ...summary });
  }

  const { date, provider, metrics, weights } = parseIngest(body, today());
  if (metrics.length === 0 && weights.length === 0) {
    return NextResponse.json({ ok: false, error: "No recognised values. Use keys like steps, sleep_hours, hrv, resting_hr, spo2, weight_kg." }, { status: 400 });
  }
  const counts = await writeImport({ source: "api", metrics, weights });
  await db.wearableRawImport.create({ data: { provider, source: "api", fileName: "iPhone Shortcut", payload: body as object } });
  await db.wearableProvider.updateMany({ where: { id: provider }, data: { status: provider === "luna" ? undefined : "connected", lastSyncAt: new Date(), lastSyncStatus: `Shortcut sent ${counts.metrics} values for ${date}` } });
  return NextResponse.json({ ok: true, date, provider, saved: metrics.map((m) => m.metric), weight: weights[0]?.weightKg ?? null });
}
