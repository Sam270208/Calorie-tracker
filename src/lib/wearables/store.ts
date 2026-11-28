import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { isDay } from "@/lib/dates";
import { METRIC_UNITS, type MetricRow, type WeightRow, type WorkoutRow } from "./types";

const KNOWN_PROVIDERS = new Set(["apple_health", "hume", "luna", "spike", "manual"]);

export type WriteInput = {
  source: "import" | "api" | "manual";
  metrics?: MetricRow[];
  weights?: WeightRow[];
  workouts?: WorkoutRow[];
};

export type WriteCounts = { metrics: number; weights: number; workouts: number };

/**
 * The single write path for wearable data, shared by file import, manual
 * entry and (later) API adapters. Everything is idempotent:
 *  - metrics upsert on (provider, date, metric)
 *  - workouts are skipped when (provider, startAt, type) already exists
 *  - weights fill the shared WeightLog but never replace a manual weigh-in
 */
export async function writeImport(input: WriteInput): Promise<WriteCounts> {
  const metrics = (input.metrics ?? []).filter(
    (m) => KNOWN_PROVIDERS.has(m.provider) && isDay(m.date) && m.metric in METRIC_UNITS && Number.isFinite(m.value),
  );
  const weights = (input.weights ?? []).filter((w) => isDay(w.date) && Number.isFinite(w.weightKg) && w.weightKg > 20 && w.weightKg < 400);
  const workouts = (input.workouts ?? []).filter((w) => KNOWN_PROVIDERS.has(w.provider) && isDay(w.date) && Number.isFinite(w.durationMinutes));

  for (let i = 0; i < metrics.length; i += 500) {
    const part = metrics.slice(i, i + 500);
    await db.$executeRaw`
      INSERT INTO "WearableMetric" ("date", "provider", "metric", "value", "unit", "source")
      VALUES ${Prisma.join(part.map((m) => Prisma.sql`(${m.date}, ${m.provider}, ${m.metric}, ${m.value}, ${METRIC_UNITS[m.metric]}, ${input.source})`))}
      ON CONFLICT ("provider", "date", "metric")
      DO UPDATE SET "value" = EXCLUDED."value", "unit" = EXCLUDED."unit", "source" = EXCLUDED."source"`;
  }

  for (let i = 0; i < weights.length; i += 500) {
    const part = weights.slice(i, i + 500);
    await db.$executeRaw`
      INSERT INTO "WeightLog" ("date", "weightKg", "source")
      VALUES ${Prisma.join(part.map((w) => Prisma.sql`(${w.date}, ${w.weightKg}, ${input.source})`))}
      ON CONFLICT ("date")
      DO UPDATE SET "weightKg" = EXCLUDED."weightKg", "source" = EXCLUDED."source"
      WHERE "WeightLog"."source" <> 'manual'`;
  }

  let workoutCount = 0;
  if (workouts.length) {
    const res = await db.importedWorkout.createMany({
      data: workouts.map((w) => ({
        provider: w.provider,
        date: w.date,
        startAt: String(w.startAt).slice(0, 40),
        type: String(w.type).slice(0, 80),
        durationMinutes: w.durationMinutes,
        calories: w.calories,
        avgHr: w.avgHr,
      })),
      skipDuplicates: true,
    });
    workoutCount = res.count;
  }
  return { metrics: metrics.length, weights: weights.length, workouts: workoutCount };
}
