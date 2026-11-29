"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Copy, MoreHorizontal, Plus, Search, Trash2, X } from "lucide-react";
import { copyEntries, deleteEntry, logItems, logRecipe, logWeight, saveMealAsRecipe, updateEntry } from "@/app/(app)/food/actions";
import { Segmented, Sheet } from "@/components/client";
import { Bar, Button, Input, Ring, cx, fmt } from "@/components/ui";
import { addDays, relativeDay } from "@/lib/dates";
import type { Targets } from "@/lib/nutrition";
import { FoodForm, type FoodRow } from "./FoodForm";
import { SnapMeal } from "./SnapMeal";

type Entry = { id: number; meal: string; name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number; foodId: number | null; source: string; eatenAt: string | null };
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
  week,
  aiEnabled,
}: {
  date: string;
  today: string;
  entries: Entry[];
  foods: FoodRow[];
  recipes: RecipeRow[];
  recents: { foodId: number; grams: number }[];
  targets: Targets;
  weight: number | null;
  week: { date: string; label: string; num: number; logged: boolean }[];
  aiEnabled: boolean;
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

  const left = targets.calories - total.kcal;

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Week strip */}
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">{relativeDay(date)}</h1>
            {date !== today && (
              <Link href="/food" className="text-[13px] font-medium text-accent-soft hover:underline">
                Back to today
              </Link>
            )}
          </div>
          <div className="flex items-center">
            <span className="mr-1">
              <SnapMeal date={date} enabled={aiEnabled} />
            </span>
            <Link href={`/food?date=${addDays(date, -7)}`} aria-label="Previous week" className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-white/8 hover:text-fg">
              <ChevronLeft size={20} />
            </Link>
            <Link href={`/food?date=${addDays(date, 7)}`} aria-label="Next week" className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-white/8 hover:text-fg">
              <ChevronRight size={20} />
            </Link>
          </div>
        </div>
        <nav aria-label="Days this week" className="grid grid-cols-7 gap-1.5">
          {week.map((d) => {
            const selected = d.date === date;
            return (
              <Link
                key={d.date}
                href={`/food?date=${d.date}`}
                aria-current={selected ? "date" : undefined}
                aria-label={relativeDay(d.date)}
                className={cx(
                  "flex h-[60px] flex-col items-center justify-center rounded-2xl transition-colors",
                  selected ? "bg-accent text-[#1c1100]" : "bg-surface text-fg hover:bg-raised",
                )}
              >
                <span className={cx("text-[11px] font-semibold", selected ? "opacity-70" : d.date === today ? "text-accent-soft" : "text-faint")}>{d.label}</span>
                <span className="num text-[17px] font-semibold leading-tight">{d.num}</span>
                <span className={cx("mt-0.5 h-1 w-1 rounded-full", d.logged ? (selected ? "bg-[#1c1100]/60" : "bg-accent") : "bg-transparent")} />
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Day summary */}
      <section className="card-hero p-4 sm:p-5">
        <div className="flex items-center gap-4">
          <Ring value={total.kcal} max={targets.calories} size={68} stroke={8} />
          <div className="min-w-0 flex-1">
            <div className="num text-[34px] font-semibold leading-none">
              {fmt(total.kcal)}
              <span className="ml-1.5 font-sans text-[13px] font-medium tracking-normal text-muted">of {fmt(targets.calories)} kcal</span>
            </div>
            <div className="num mt-1.5 text-[13px] text-muted">
              {fmt(Math.abs(left))} kcal {left < 0 ? "over target" : "left"}
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-4">
          {(
            [
              ["Protein", total.protein, targets.protein, "var(--color-protein)"],
              ["Carbs", total.carbs, targets.carbs, "var(--color-carbs)"],
              ["Fat", total.fat, targets.fat, "var(--color-fat)"],
            ] as const
          ).map(([label, v, t, color]) => (
            <div key={label} className="min-w-0">
              <div className="text-[12px] font-semibold" style={{ color }}>
                {label}
              </div>
              <div className="num mb-2 mt-0.5 text-[17px] font-semibold leading-tight">
                {fmt(v)}
                <span className="font-sans text-[12px] font-normal tracking-normal text-faint"> / {t} g</span>
              </div>
              <Bar value={v} max={t} color={color} />
            </div>
          ))}
        </div>
      </section>

      {/* Meals */}
      <h2 className="!mt-7 text-[20px] font-bold tracking-[-0.02em]">Meals</h2>
      {MEALS.map((meal) => {
        const rows = entries.filter((e) => e.meal === meal.id);
        const t = sum(rows);
        return (
          <section key={meal.id} className="card overflow-hidden">
            <div className="flex items-center gap-1 py-1.5 pl-4 pr-2 sm:pl-5">
              <h2 className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.01em]">{meal.label}</h2>
              {rows.length > 0 && (
                <span className="num mr-1 text-[17px] font-semibold">
                  {fmt(t.kcal)}
                  <span className="ml-1 font-sans text-[12px] font-normal tracking-normal text-faint">kcal</span>
                </span>
              )}
              <button onClick={() => setMenuMeal(meal.id)} aria-label={`${meal.label} options`} className="grid h-11 w-9 place-items-center rounded-full text-faint transition hover:bg-white/8 hover:text-fg">
                <MoreHorizontal size={20} />
              </button>
              <button
                onClick={() => setPlateMeal(meal.id)}
                aria-label={`Add food to ${meal.label}`}
                className="grid h-10 w-10 place-items-center rounded-full bg-accent/15 text-accent-soft transition hover:bg-accent/25 active:scale-95"
              >
                <Plus size={20} strokeWidth={2.4} />
              </button>
            </div>
            {rows.length > 0 && (
              <>
                <ul className="rows border-t border-line">
                  {rows.map((e) => (
                    <li key={e.id}>
                      <button onClick={() => setEditing(e)} className="flex min-h-11 w-full items-baseline gap-2 px-4 py-2.5 text-left transition hover:bg-white/4 sm:px-5">
                        <span className="min-w-0 truncate text-[15px]">{e.name}</span>
                        <span className="num min-w-0 flex-1 truncate text-[12px] text-faint">
                          {fmt(e.grams)} g{e.eatenAt ? ` · ${e.eatenAt}` : ""}
                          {e.source !== "manual" ? " · est." : ""}
                        </span>
                        <span className="num shrink-0 text-[15px] text-muted">{fmt(e.kcal)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="num border-t border-line px-4 py-2 text-[12px] text-faint sm:px-5">
                  <span className="text-protein">P</span> {fmt(t.protein)} g <span className="mx-1 opacity-50">·</span> <span className="text-carbs">C</span> {fmt(t.carbs)} g{" "}
                  <span className="mx-1 opacity-50">·</span> <span className="text-fat">F</span> {fmt(t.fat)} g
                </p>
              </>
            )}
          </section>
        );
      })}

      {/* Weight + copy day */}
      <h2 className="!mt-7 text-[20px] font-bold tracking-[-0.02em]">Also today</h2>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <WeightInput key={`${date}-${weight}`} date={date} weight={weight} />
        <Button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const n = await copyEntries(addDays(date, -1), date);
              say(n ? `Copied ${n} items from the day before` : "Nothing was logged the day before");
            })
          }
          className="!h-[60px] !justify-start !rounded-[22px] border border-line !bg-surface !px-4 hover:!bg-raised sm:!px-5"
        >
          <Copy size={16} aria-hidden /> Copy the day before
        </Button>
      </div>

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
        <div role="status" className="glass animate-sheet fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-1/2 z-[80] -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2.5 text-[14px] font-medium lg:bottom-8">
          {toast}
        </div>
      )}
    </div>
  );
}

export function WeightInput({ date, weight, bare }: { date: string; weight: number | null; bare?: boolean }) {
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
      className={cx("flex items-center gap-2.5", !bare && "card py-2.5 pl-4 pr-2.5 sm:pl-5")}
    >
      <label htmlFor={`weight-${date}`} className="min-w-0 flex-1 truncate text-[15px] font-medium">
        Morning weight
      </label>
      <div className="flex h-10 items-center rounded-xl bg-raised pr-3 transition focus-within:ring-1 focus-within:ring-accent/70">
        <input
          id={`weight-${date}`}
          inputMode="decimal"
          placeholder="0.0"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="num h-full w-[4.5rem] bg-transparent pl-3 pr-1.5 text-right text-[17px] font-semibold placeholder:text-faint focus:outline-none"
        />
        <span className="text-[13px] text-muted">kg</span>
      </div>
      <Button type="submit" size="sm" variant={dirty ? "primary" : "soft"} disabled={pending || !dirty} className="!h-10 min-w-[4.25rem]">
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
            <label className="flex h-11 items-center gap-2.5 rounded-xl bg-raised px-3.5 transition focus-within:ring-1 focus-within:ring-accent/70">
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
                      className={cx("flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition", on ? "opacity-40" : "hover:bg-white/6")}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px]">{f.name}</span>
                        <span className="block text-xs tabular-nums text-faint">
                          {fmt(f.kcal)} kcal · P {fmt(f.protein)} · C {fmt(f.carbs)} · F {fmt(f.fat)} per 100 g
                        </span>
                      </span>
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/15 text-accent-soft"><Plus size={16} strokeWidth={2.6} aria-hidden /></span>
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
              <li key={r.id} className="flex min-h-[56px] items-center gap-2 rounded-xl px-3 py-2">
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
        {tab !== "new" && plate.length > 0 && (
          <div className="rounded-2xl bg-accent/10 p-3.5">
            <div className="mb-2.5 text-[13px] font-semibold text-accent-soft">On your plate</div>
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
                    <Input inputMode="decimal" value={i.amount} onChange={(e) => update({ amount: e.target.value })} onFocus={(e) => e.target.select()} className="!h-10 !w-20 !bg-white/8 text-right tabular-nums" aria-label={`Amount of ${f.name}`} />
                    {f.servingGrams ? (
                      <button
                        type="button"
                        onClick={() =>
                          update(i.unit === "g" ? { unit: "serving", amount: String(Math.round((p(i.amount) / f.servingGrams!) * 100) / 100) } : { unit: "g", amount: String(Math.round(p(i.amount) * f.servingGrams!)) })
                        }
                        className="h-10 w-16 truncate rounded-xl bg-white/8 px-2 text-xs font-medium text-muted hover:text-fg"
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

        {tab !== "new" && (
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
        )}
      </div>
    </Sheet>
  );
}
