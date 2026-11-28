import { NextResponse } from "next/server";
import { hasDatabase } from "@/lib/db";
import { syncAll } from "@/lib/wearables/registry";

export const dynamic = "force-dynamic";

// Daily wearable sync, called by Vercel Cron (see vercel.json). Vercel sends
// "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is set on the project.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  if (!hasDatabase()) return NextResponse.json({ ok: false, summary: "No database configured" });
  const { results, summary } = await syncAll();
  return NextResponse.json({ ok: true, summary, results });
}
