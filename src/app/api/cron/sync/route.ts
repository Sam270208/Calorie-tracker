import { NextResponse } from "next/server";
import { hasAI } from "@/lib/ai/client";
import { runCoach } from "@/lib/ai/coach";
import { db, hasDatabase } from "@/lib/db";
import { weekday } from "@/lib/dates";
import { syncPlan } from "@/lib/planner-data";
import { syncAll } from "@/lib/wearables/registry";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Daily wearable sync, called by Vercel Cron (see vercel.json). Vercel sends
// "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is set on the project.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  if (!hasDatabase()) return NextResponse.json({ ok: false, summary: "No database configured" });
  const { results, summary } = await syncAll();

  // Morning coach check: keep the planner current, and when a planned session
  // was missed, have a proposal waiting (never applied automatically).
  let coach = "skipped";
  try {
    const plan = await syncPlan();
    const recent = await db.coachReport.findFirst({ where: { createdAt: { gte: new Date(Date.now() - 20 * 3600 * 1000) } } });
    const checkInDay = weekday(plan.day) === plan.settings.checkInDay;
    if (hasAI() && !recent && plan.program && (plan.missed.length > 0 || checkInDay)) {
      const out = await runCoach(plan);
      await db.coachReport.create({ data: { kind: plan.missed.length > 0 ? "replan" : "review", headline: out.headline.slice(0, 200), summary: out.summary, payload: out as object } });
      coach = "review created";
    } else {
      coach = !hasAI() ? "Claude not connected" : recent ? "already reviewed today" : "nothing to do";
    }
  } catch (e) {
    console.error(e);
    coach = "review failed";
  }
  return NextResponse.json({ ok: true, summary, results, coach });
}
