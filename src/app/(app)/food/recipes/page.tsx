import { FOOD_TABS } from "@/components/food/tabs";
import { Submit } from "@/components/client";
import { Card, EmptyState, Tabs, fmt } from "@/components/ui";
import { db } from "@/lib/db";
import { fmtKj } from "@/lib/energy";
import { deleteRecipe } from "../actions";

export const metadata = { title: "Recipes" };

export default async function RecipesPage() {
  const recipes = await db.recipe.findMany({ include: { items: { include: { food: true } } }, orderBy: { name: "asc" } });
  return (
    <>
      <Tabs tabs={FOOD_TABS} current="/food/recipes" />
      {recipes.length === 0 ? (
        <EmptyState title="No recipes yet">Log a meal, then open its ⋯ menu and choose “Save this meal as a recipe”. After that you can log the whole bundle in one tap.</EmptyState>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          {recipes.map((r) => {
            const t = r.items.reduce(
              (a, i) => ({ kcal: a.kcal + (i.food.kcal * i.grams) / 100, protein: a.protein + (i.food.protein * i.grams) / 100, carbs: a.carbs + (i.food.carbs * i.grams) / 100, fat: a.fat + (i.food.fat * i.grams) / 100 }),
              { kcal: 0, protein: 0, carbs: 0, fat: 0 },
            );
            return (
              <Card
                key={r.id}
                title={<span className="text-[17px] text-fg">{r.name}</span>}
                action={
                  <form action={deleteRecipe.bind(null, r.id)}>
                    <Submit variant="ghost" size="sm" pendingText="…">
                      Delete
                    </Submit>
                  </form>
                }
              >
                <p className="num text-[13px] text-muted">
                  {fmtKj(t.kcal)} kJ · P {fmt(t.protein)} · C {fmt(t.carbs)} · F {fmt(t.fat)}
                </p>
                <ul className="mt-3 divide-y divide-white/7 text-[15px]">
                  {r.items.map((i) => (
                    <li key={i.id} className="flex justify-between gap-3 py-2">
                      <span className="truncate">{i.food.name}</span>
                      <span className="tabular-nums text-faint">{fmt(i.grams)} g</span>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
