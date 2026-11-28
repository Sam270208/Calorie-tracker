import { FoodLog } from "@/components/food/FoodLog";
import { FOOD_TABS } from "@/components/food/tabs";
import { Card, Tabs } from "@/components/ui";
import { ManualMetrics } from "@/components/wearables/ManualMetrics";
import { hasAI } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { addDays, fmtDay, isDay, rangeDays, today, weekStart } from "@/lib/dates";
import { getDayTotals, getNutritionState } from "@/lib/nutrition-data";
import { getDailyMetrics } from "@/lib/wearables/read";

export const metadata = { title: "Food Log" };
export const maxDuration = 60; // photo estimates can take a little while

export default async function FoodPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date: q } = await searchParams;
  const now = today();
  const date = isDay(q) ? q : now;

  const monday = weekStart(date);
  const [weekTotals, entries, foods, recipes, recentRows, weight, state, metrics, manual] = await Promise.all([
    getDayTotals(monday, addDays(monday, 6)),
    db.foodLogEntry.findMany({ where: { date }, orderBy: { id: "asc" } }),
    db.food.findMany({ orderBy: { name: "asc" } }),
    db.recipe.findMany({ include: { items: { include: { food: true } } }, orderBy: { name: "asc" } }),
    db.foodLogEntry.findMany({ where: { foodId: { not: null } }, orderBy: { id: "desc" }, take: 150, select: { foodId: true, grams: true } }),
    db.weightLog.findUnique({ where: { date } }),
    getNutritionState(now),
    getDailyMetrics(date, date),
    db.wearableMetric.findMany({ where: { date, provider: "manual" } }),
  ]);

  // Most recently eaten foods, with the amount used last time.
  const seen = new Set<number>();
  const recents: { foodId: number; grams: number }[] = [];
  for (const r of recentRows) {
    if (r.foodId == null || seen.has(r.foodId)) continue;
    seen.add(r.foodId);
    recents.push({ foodId: r.foodId, grams: r.grams });
    if (recents.length >= 25) break;
  }

  // Show what I typed by hand, falling back to synced values.
  const values = { ...(metrics.get(date) ?? {}), ...Object.fromEntries(manual.map((m) => [m.metric, m.value])) };

  return (
    <>
      <Tabs tabs={FOOD_TABS} current="/food" />
      <FoodLog
        date={date}
        today={now}
        entries={entries}
        foods={foods}
        recipes={recipes.map((r) => ({
          id: r.id,
          name: r.name,
          kcal: r.items.reduce((a, i) => a + (i.food.kcal * i.grams) / 100, 0),
          items: r.items.map((i) => ({ foodId: i.foodId, grams: i.grams })),
        }))}
        recents={recents}
        targets={state.targets}
        weight={weight?.weightKg ?? null}
        aiEnabled={hasAI()}
        week={rangeDays(monday, addDays(monday, 6)).map((d) => ({
          date: d,
          label: fmtDay(d, { weekday: "short" }),
          num: Number(d.slice(8)),
          logged: (weekTotals.get(d)?.kcal ?? 0) > 0,
        }))}
      />
      <Card title="Sleep, recovery and steps" className="mt-3 sm:mt-4">
        <ManualMetrics key={date} date={date} values={values} />
      </Card>
    </>
  );
}
