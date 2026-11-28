import { NextResponse } from "next/server";
import { authToken, safeEqual } from "@/lib/auth";
import { db, hasDatabase } from "@/lib/db";
import { today } from "@/lib/dates";
import { parseIngest } from "@/lib/wearables/ingest";
import { writeImport } from "@/lib/wearables/store";

export const dynamic = "force-dynamic";

// Endpoint for my iPhone Shortcut: it reads Apple Health (where the Luna Ring
// and Hume Band write) and posts the day's numbers here. Authenticated with a
// personal token created on the Devices page; the password gate lets this
// one path through so the Shortcut does not need a browser session.
export async function POST(request: Request) {
  if (!hasDatabase()) return NextResponse.json({ ok: false, error: "No database configured" }, { status: 503 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : (request.headers.get("x-ember-token") ?? "").trim();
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

  const { date, provider, metrics, weights } = parseIngest(body, today());
  if (metrics.length === 0 && weights.length === 0) {
    return NextResponse.json({ ok: false, error: "No recognised values. Use keys like steps, sleep_hours, hrv, resting_hr, spo2, weight_kg." }, { status: 400 });
  }
  const counts = await writeImport({ source: "api", metrics, weights });
  await db.wearableRawImport.create({ data: { provider, source: "api", fileName: "iPhone Shortcut", payload: body as object } });
  await db.wearableProvider.updateMany({ where: { id: provider }, data: { status: provider === "luna" ? undefined : "connected", lastSyncAt: new Date(), lastSyncStatus: `Shortcut sent ${counts.metrics} values for ${date}` } });
  return NextResponse.json({ ok: true, date, provider, saved: metrics.map((m) => m.metric), weight: weights[0]?.weightKg ?? null });
}
