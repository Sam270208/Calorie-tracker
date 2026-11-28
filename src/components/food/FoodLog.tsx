"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Copy, MoreHorizontal, Plus, Search, Trash2, X } from "lucide-react";
import { copyEntries, deleteEntry, logItems, logRecipe, logWeight, saveMealAsRecipe, updateEntry } from "@/app/(app)/food/actions";
import { Segmented, Sheet } from "@/components/client";
import { Bar, Button, Card, Input, cx, fmt } from "@/components/ui";
import { addDays, relativeDay } from "@/lib/dates";
import type { Targets } from "@/lib/nutrition";
import { FoodForm, type FoodRow } from "./FoodForm";

type Entry = { id: number; meal: string; name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number; foodId: number | null };
type RecipeRow = { id: number; name: string; kcal: number; items: { foodId: number; grams: number }[] };
type PlateItem = { foodId: number; amount: string; unit: "g" | "serving" };

const MEALS = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
  { id: "snacks", label: "Snacks" },
] as const;

const p = (s: string) => parseFloat(s.replace(",", ".")) || 0;
const sum = (rows: { kcal: number; protein: number; carbs: number; fat: number }[]) =>
  rows.reduce((a, r) => ({ kcal: a.kcal + r.kcal, protein: a.protein + r.protein, carbs: a.carbs + r.carbs, fat: a.fat + r.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });

export function FoodLog({
  date,
  today,
  entries,
  foods,
  recipes,
  recents,
  targets,
  weight,
}: {
  date: string;
  today: string;
  entries: Entry[];
  foods: FoodRow[];
  recipes: RecipeRow[];
  recents: { foodId: number; grams: number }[];
  targets: Targets;
  weight: number | null;
}) {
  const [pending, start] = useTransition();
  const [plateMeal, setPlateMeal] = useState<string | null>(null);
  const [menuMeal, setMenuMeal] = useState<string | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const total = sum(entries);
  const say = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2500);
  };

  return (
    <div className="space-y-4">
      {/* Date navigation */}
      <div className="flex items-center justify-between gap-2">
        <Link href={`/food?date=${addDays(date, -1)}`} aria-label="Previous day" className="rounded-xl p-2.5 text-muted hover:bg-white/10 hover:text-fg">
          <ChevronLeft size={20} />
        </Link>
        <div className="text-center">
          <div className="text-lg font-semibold">{relativeDay(date)}</div>
          {date !== today && (
            <Link href="/food" className="text-xs text-accent-soft hover:underline">
              Jump to today
            </Link>
          )}
        </div>
        <Link href={`/food?date=${addDays(date, 1)}`} aria-label="Next day" className="rounded-xl p-2.5 text-muted hover:bg-white/10 hover:text-fg">
          <ChevronRight size={20} />
        </Link>
      </div>

      {/* Day summary */}
      <Card>
        <div className="flex items-baseline justify-between">
          <div>
            <span className="text-3xl font-semibold tabular-nums">{fmt(total.kcal)}</span>
            <span className="ml-1.5 text-sm text-muted">of {fmt(targets.calories)} kcal</span>
          </div>
          <span className="text-sm tabular-nums text-muted">{fmt(Math.abs(targets.calories - total.kcal))} {total.kcal > targets.calories ? "over" : "left"}</span>
        </div>
        <Bar value={total.kcal} max={targets.calories} className="mt-3" />
        <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
          {(
            [
              ["Protein", total.protein, targets.protein, "var(--color-protein)"],
              ["Carbs", total.carbs, targets.carbs, "var(--color-carbs)"],
              ["Fat", total.fat, targets.fat, "var(--color-fat)"],
            ] as const
          ).map(([label, v, t, color]) => (
            <div key={label}>
              <div className="mb-1 flex justify-between text-muted">
                <span>{label}</span>
                <span className="tabular-nums text-fg">
                  {fmt(v)}
                  <span className="text-faint"> / {t} g</span>
                </span>
              </div>
              <Bar value={v} max={t} color={color} className="h-1.5" />
            </div>
          ))}
        </div>
      </Card>

      {/* Weight + copy day */}
      <div className="grid gap-3 sm:grid-cols-2">
        <WeightInput key={`${date}-${weight}`} date={date} weight={weight} />
        <Button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const n = await copyEntries(addDays(date, -1), date);
              say(n ? `Copied ${n} items from the day before` : "Nothing was logged the day before");
            })
          }
          className="h-full min-h-12"
        >
          <Copy size={16} /> Copy the day before
        </Button>
      </div>

      {/* Meals */}
      {MEALS.map((meal) => {
        const rows = entries.filter((e) => e.meal === meal.id);
        const t = sum(rows);
        return (
          <Card key={meal.id} className="!p-0">
            <div className="flex items-center gap-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <h2 className="font-medium">{meal.label}</h2>
                {rows.length > 0 && (
                  <p className="text-xs tabular-nums text-muted">
                    {fmt(t.kcal)} kcal · P {fmt(t.protein)} · C {fmt(t.carbs)} · F {fmt(t.fat)}
                  </p>
                )}
              </div>
              <button onClick={() => setMenuMeal(meal.id)} aria-label={`${meal.label} options`} className="rounded-xl p-2.5 text-muted hover:bg-white/10 hover:text-fg">
                <MoreHorizontal size={20} />
              </button>
              <button
                onClick={() => setPlateMeal(meal.id)}
                aria-label={`Add food to ${meal.label}`}
                className="grid h-10 w-10 place-items-center rounded-xl bg-accent/15 text-accent-soft transition hover:bg-accent/25"
              >
                <Plus size={20} />
              </button>
            </div>
            {rows.length > 0 && (
              <ul className="divide-y divide-white/6 border-t border-white/6">
                {rows.map((e) => (
                  <li key={e.id}>
                    <button onClick={() => setEditing(e)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-white/5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{e.name}</span>
                        <span className="block text-xs tabular-nums text-faint">
                          {fmt(e.grams)} g · P {fmt(e.protein)} · C {fmt(e.carbs)} · F {fmt(e.fat)}
                        </span>
                      </span>
                      <span className="text-sm tabular-nums text-muted">{fmt(e.kcal)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}

      {plateMeal && (
        <Plate
          date={date}
          meal={plateMeal}
          foods={foods}
          recipes={recipes}
          recents={recents}
          onClose={() => setPlateMeal(null)}
          onLogged={(m) => {
            setPlateMeal(null);
            say(m);
          }}
        />
      )}

      {menuMeal && (
        <MealMenu
          date={date}
          today={today}
          meal={menuMeal}
          hasEntries={entries.some((e) => e.meal === menuMeal)}
          onClose={() => setMenuMeal(null)}
          onDone={(m) => {
            setMenuMeal(null);
            say(m);
          }}
        />
      )}

      {editing && <EditEntry entry={editing} onClose={() => setEditing(null)} />}

      {toast && (
        <div role="status" className="glass fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full px-4 py-2 text-sm">
          {toast}
        </div>
      )}
    </div>
  );
}

export function WeightInput({ date, weight }: { date: string; weight: number | null }) {
  const [value, setValue] = useState(weight != null ? String(weight) : "");
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const dirty = value.trim() !== (weight != null ? String(weight) : "");
  const save = () =>
    start(async () => {
      await logWeight(date, p(value) || null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="card flex items-center gap-3 px-4 py-2"
    >
      <label htmlFor={`weight-${date}`} className="flex-1 text-sm text-muted">
        Morning weight
      </label>
      <Input id={`weight-${date}`} inputMode="decimal" placeholder="0.0" value={value} onChange={(e) => setValue(e.target.value)} className="!w-24 text-right tabular-nums" />
      <span className="text-sm text-muted">kg</span>
      <Button type="submit" size="sm" variant={dirty ? "primary" : "soft"} disabled={pending || !dirty}>
        {pending ? "…" : saved ? "Saved" : "Save"}
      </Button>
    </form>
  );
}

function EditEntry({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const [grams, setGrams] = useState(String(Math.round(entry.grams * 10) / 10));
  const [pending, start] = useTransition();
  const k = entry.grams > 0 ? p(grams) / entry.grams : 0;
  return (
    <Sheet open onClose={onClose} title={entry.name}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            await updateEntry(entry.id, p(grams));
            onClose();
          });
        }}
        className="space-y-4"
      >
        <div className="flex items-center gap-3">
          <Input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} autoFocus className="text-lg tabular-nums" aria-label="Amount in grams" />
          <span className="text-muted">g</span>
        </div>
        <p className="text-sm tabular-nums text-muted">
          {fmt(entry.kcal * k)} kcal · P {fmt(entry.protein * k)} · C {fmt(entry.carbs * k)} · F {fmt(entry.fat * k)}
        </p>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={pending} className="flex-1">
            Save
          </Button>
          <Button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await deleteEntry(entry.id);
                onClose();
              })
            }
          >
            <Trash2 size={16} /> Remove
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function MealMenu({ date, today, meal, hasEntries, onClose, onDone }: { date: string; today: string; meal: string; hasEntries: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const [pending, start] = useTransition();
  const [to, setTo] = useState(date === today ? addDays(today, 1) : today);
  const [name, setName] = useState("");
  const label = MEALS.find((m) => m.id === meal)!.label;
  return (
    <Sheet open onClose={onClose} title={`${label} options`}>
      <div className="space-y-5">
        <Button
          className="w-full"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const n = await copyEntries(addDays(date, -1), date, meal);
              onDone(n ? `Copied ${n} items` : `No ${label.toLowerCase()} logged the day before`);
            })
          }
        >
          <Copy size={16} /> Copy {label.toLowerCase()} from the day before
        </Button>
        {hasEntries && (
          <>
            <div>
              <div className="mb-1 text-xs font-medium text-muted">Copy this meal to another day</div>
              <div className="flex gap-2">
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                <Button
                  disabled={pending || !to}
                  onClick={() =>
                    start(async () => {
                      await copyEntries(date, to, meal);
                      onDone(`Copied to ${relativeDay(to)}`);
                    })
                  }
                >
                  Copy
                </Button>
              </div>
            </div>
            <div>
              <div className="mb-1 text-xs font-medium text-muted">Save this meal as a recipe (log it again in one tap)</div>
              <div className="flex gap-2">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Usual breakfast" />
                <Button
                  variant="primary"
                  disabled={pending || !name.trim()}
                  onClick={() =>
                    start(async () => {
                      await saveMealAsRecipe(date, meal, name);
                      onDone(`Saved recipe “${name.trim()}”`);
                    })
                  }
                >
                  Save
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** The plate: search my foods, tap to add, adjust amounts, log everything at once. */
function Plate({
  date,
  meal,
  foods,
  recipes,
  recents,
  onClose,
  onLogged,
}: {
  date: string;
  meal: string;
  foods: FoodRow[];
  recipes: RecipeRow[];
  recents: { foodId: number; grams: number }[];
  onClose: () => void;
  onLogged: (m: string) => void;
}) {
  const [tab, setTab] = useState<"foods" | "recipes" | "new">(foods.length === 0 ? "new" : "foods");
  const [query, setQuery] = useState("");
  const [plate, setPlate] = useState<PlateItem[]>([]);
  const [extra, setExtra] = useState<FoodRow[]>([]);
  const [pending, start] = useTransition();
  const all = useMemo(() => [...extra.filter((e) => !foods.some((f) => f.id === e.id)), ...foods], [extra, foods]);
  const byId = useMemo(() => new Map(all.map((f) => [f.id, f])), [all]);
  const recentGrams = useMemo(() => new Map(recents.map((r) => [r.foodId, r.grams])), [recents]);
  const label = MEALS.find((m) => m.id === meal)!.label;

  const q = query.trim().toLowerCase();
  const list = useMemo(() => {
    if (q) return all.filter((f) => f.name.toLowerCase().includes(q));
    // No search: recently eaten first, then the rest alphabetically.
    const recent = recents.map((r) => byId.get(r.foodId)).filter((f): f is FoodRow => Boolean(f));
    const rest = all.filter((f) => !recentGrams.has(f.id)).sort((a, b) => a.name.localeCompare(b.name));
    return [...recent, ...rest];
  }, [q, all, recents, byId, recentGrams]);

  const gramsOf = (i: PlateItem) => {
    const f = byId.get(i.foodId);
    return i.unit === "serving" && f?.servingGrams ? p(i.amount) * f.servingGrams : p(i.amount);
  };
  const add = (f: FoodRow, grams?: number) => {
    if (plate.some((i) => i.foodId === f.id)) return;
    const g = grams ?? recentGrams.get(f.id);
    const item: PlateItem = g != null ? { foodId: f.id, amount: String(Math.round(g * 10) / 10), unit: "g" } : f.servingGrams ? { foodId: f.id, amount: "1", unit: "serving" } : { foodId: f.id, amount: "100", unit: "g" };
    setPlate((pl) => [...pl, item]);
  };
  const plateKcal = plate.reduce((a, i) => a + ((byId.get(i.foodId)?.kcal ?? 0) * gramsOf(i)) / 100, 0);

  return (
    <Sheet open onClose={onClose} title={`Add to ${label}`}>
      <div className="space-y-4">
        <Segmented
          label="Source"
          className="w-full [&>button]:flex-1"
          value={tab}
          onChange={setTab}
          options={[
            { value: "foods", label: "My foods" },
            { value: "recipes", label: "Recipes" },
            { value: "new", label: "New food" },
          ]}
        />

        {tab === "foods" && (
          <>
            <label className="flex items-center gap-2 rounded-xl border border-line bg-white/5 px-3 py-2.5 focus-within:border-accent/50">
              <Search size={16} className="text-muted" aria-hidden />
              <span className="sr-only">Search my foods</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search my foods" autoFocus className="w-full bg-transparent placeholder:text-faint focus:outline-none" />
            </label>
            <ul className="scroll-thin -mx-1 max-h-[34dvh] overflow-y-auto">
              {list.map((f) => {
                const on = plate.some((i) => i.foodId === f.id);
                return (
                  <li key={f.id}>
                    <button
                      onClick={() => add(f)}
                      disabled={on}
                      className={cx("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition", on ? "opacity-45" : "hover:bg-white/8")}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{f.name}</span>
                        <span className="block text-xs tabular-nums text-faint">
                          {fmt(f.kcal)} kcal · P {fmt(f.protein)} · C {fmt(f.carbs)} · F {fmt(f.fat)} per 100 g
                        </span>
                      </span>
                      <Plus size={18} className="text-accent-soft" aria-hidden />
                    </button>
                  </li>
                );
              })}
              {list.length === 0 && (
                <li className="px-3 py-6 text-center text-sm text-muted">
                  {all.length === 0 ? "You have not added any foods yet." : `No food matches “${query}”.`}{" "}
                  <button className="text-accent-soft hover:underline" onClick={() => setTab("new")}>
                    Add a new food
                  </button>
                </li>
              )}
            </ul>
          </>
        )}

        {tab === "recipes" && (
          <ul className="scroll-thin -mx-1 max-h-[40dvh] overflow-y-auto">
            {recipes.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-xl px-3 py-2.5 hover:bg-white/5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{r.name}</span>
                  <span className="block text-xs tabular-nums text-faint">
                    {r.items.length} foods · {fmt(r.kcal)} kcal
                  </span>
                </span>
                <Button
                  size="sm"
                  onClick={() => {
                    r.items.forEach((i) => {
                      const f = byId.get(i.foodId);
                      if (f) add(f, i.grams);
                    });
                    setTab("foods");
                  }}
                >
                  To plate
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      await logRecipe(date, meal, r.id);
                      onLogged(`Logged ${r.name}`);
                    })
                  }
                >
                  Log
                </Button>
              </li>
            ))}
            {recipes.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No recipes yet. Log a meal, then use its ⋯ menu to save it as a recipe.</li>}
          </ul>
        )}

        {tab === "new" && (
          <FoodForm
            initialName={query}
            onSaved={(f) => {
              setExtra((e) => [f, ...e]);
              setPlate((pl) => [...pl, f.servingGrams ? { foodId: f.id, amount: "1", unit: "serving" } : { foodId: f.id, amount: "100", unit: "g" }]);
              setQuery("");
              setTab("foods");
            }}
          />
        )}

        {/* Plate */}
        {plate.length > 0 && (
          <div className="rounded-2xl border border-accent/25 bg-accent/5 p-3">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-soft">Plate</div>
            <ul className="space-y-2">
              {plate.map((i, idx) => {
                const f = byId.get(i.foodId);
                if (!f) return null;
                const update = (patch: Partial<PlateItem>) => setPlate((pl) => pl.map((x, j) => (j === idx ? { ...x, ...patch } : x)));
                return (
                  <li key={i.foodId} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{f.name}</span>
                      <span className="block text-xs tabular-nums text-faint">{fmt((f.kcal * gramsOf(i)) / 100)} kcal</span>
                    </span>
                    <Input inputMode="decimal" value={i.amount} onChange={(e) => update({ amount: e.target.value })} onFocus={(e) => e.target.select()} className="!w-20 !py-2 text-right tabular-nums" aria-label={`Amount of ${f.name}`} />
                    {f.servingGrams ? (
                      <button
                        type="button"
                        onClick={() =>
                          update(i.unit === "g" ? { unit: "serving", amount: String(Math.round((p(i.amount) / f.servingGrams!) * 100) / 100) } : { unit: "g", amount: String(Math.round(p(i.amount) * f.servingGrams!)) })
                        }
                        className="w-16 truncate rounded-lg border border-line px-2 py-2 text-xs text-muted hover:text-fg"
                        aria-label="Switch between grams and servings"
                      >
                        {i.unit === "g" ? "g" : (f.servingLabel ?? "serve")}
                      </button>
                    ) : (
                      <span className="w-6 text-sm text-muted">g</span>
                    )}
                    <button onClick={() => setPlate((pl) => pl.filter((_, j) => j !== idx))} aria-label={`Remove ${f.name}`} className="rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-fg">
                      <X size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={pending || plate.length === 0}
          onClick={() =>
            start(async () => {
              await logItems(date, meal, plate.map((i) => ({ foodId: i.foodId, grams: gramsOf(i) })));
              onLogged(`Logged ${plate.length} ${plate.length === 1 ? "item" : "items"} to ${label.toLowerCase()}`);
            })
          }
        >
          {plate.length === 0 ? "Tap foods to build your plate" : pending ? "Logging…" : `Log ${plate.length} ${plate.length === 1 ? "item" : "items"} · ${fmt(plateKcal)} kcal`}
        </Button>
      </div>
    </Sheet>
  );
}
