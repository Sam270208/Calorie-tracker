import { NextResponse, type NextRequest } from "next/server";
import { BACKUP_TABLES, BACKUP_VERSION } from "@/lib/backup";
import { db } from "@/lib/db";
import { today } from "@/lib/dates";
import { trendWeights } from "@/lib/nutrition";

// Data export. Protected by the password gate in proxy.ts like every other route.
type Delegate = { findMany: () => Promise<unknown[]> };

const csv = (rows: (string | number | null | undefined)[][]) =>
  rows
    .map((r) =>
      r
        .map((c) => {
          const s = c == null ? "" : String(c);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n") + "\n";

const file = (body: string, name: string, type: string) =>
  new NextResponse(body, { headers: { "content-type": `${type}; charset=utf-8`, "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });

const r2 = (n: number) => Math.round(n * 100) / 100;

export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get("format") ?? "json";
  const stamp = today();

  if (format === "json") {
    const tables: Record<string, unknown[]> = {};
    for (const t of BACKUP_TABLES) tables[t] = await (db as unknown as Record<string, Delegate>)[t].findMany();
    return file(JSON.stringify({ app: "ember", version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tables }), `ember-backup-${stamp}.json`, "application/json");
  }

  if (format === "food") {
    const rows = await db.foodLogEntry.findMany({ orderBy: [{ date: "asc" }, { id: "asc" }] });
    return file(
      csv([["date", "meal", "food", "grams", "kcal", "protein_g", "carbs_g", "fat_g"], ...rows.map((r) => [r.date, r.meal, r.name, r2(r.grams), r2(r.kcal), r2(r.protein), r2(r.carbs), r2(r.fat)])]),
      `ember-food-log-${stamp}.csv`,
      "text/csv",
    );
  }

  if (format === "weight") {
    const rows = trendWeights(await db.weightLog.findMany({ orderBy: { date: "asc" } }));
    return file(csv([["date", "weight_kg", "trend_kg"], ...rows.map((r) => [r.date, r.weightKg, r2(r.trend)])]), `ember-weight-${stamp}.csv`, "text/csv");
  }

  if (format === "workouts") {
    const sets = await db.setLog.findMany({
      include: { sessionExercise: { include: { exercise: true, session: true } } },
      orderBy: [{ sessionExercise: { session: { date: "asc" } } }, { sessionExerciseId: "asc" }, { setNumber: "asc" }],
    });
    return file(
      csv([
        ["date", "workout", "exercise", "set", "weight_kg", "reps", "rir", "set_type", "side"],
        ...sets.map((s) => [s.sessionExercise.session.date, s.sessionExercise.session.name, s.sessionExercise.exercise.name, s.setNumber, s.weightKg, s.reps, s.rir, s.setType, s.side]),
      ]),
      `ember-workouts-${stamp}.csv`,
      "text/csv",
    );
  }

  return NextResponse.json({ error: "Unknown format" }, { status: 400 });
}
