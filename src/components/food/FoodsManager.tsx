"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { deleteFood } from "@/app/(app)/food/actions";
import { Sheet } from "@/components/client";
import { Button, Card, EmptyState, fmt } from "@/components/ui";
import { FoodForm, type FoodRow } from "./FoodForm";

export function FoodsManager({ foods }: { foods: FoodRow[] }) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<FoodRow | "new" | null>(null);
  const [pending, start] = useTransition();
  const q = query.trim().toLowerCase();
  const list = q ? foods.filter((f) => f.name.toLowerCase().includes(q)) : foods;

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-white/5 px-3 py-2.5 focus-within:border-accent/50">
          <Search size={16} className="text-muted" aria-hidden />
          <span className="sr-only">Search my foods</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search my foods" className="w-full bg-transparent placeholder:text-faint focus:outline-none" />
        </label>
        <Button variant="primary" onClick={() => setEditing("new")}>
          <Plus size={16} /> New food
        </Button>
      </div>

      {foods.length === 0 ? (
        <EmptyState title="Your food database is empty" action={<Button variant="primary" onClick={() => setEditing("new")}>Add your first food</Button>}>
          Add the foods you actually eat, with calories and macros per 100 g or per serving. They are yours alone, with no external database.
        </EmptyState>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-white/6">
            {list.map((f) => (
              <li key={f.id} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{f.name}</div>
                  <div className="text-xs tabular-nums text-faint">
                    {fmt(f.kcal)} kcal · P {fmt(f.protein, 1)} · C {fmt(f.carbs, 1)} · F {fmt(f.fat, 1)} per 100 g
                    {f.servingGrams ? ` · ${f.servingLabel ?? "serving"} = ${fmt(f.servingGrams)} g` : ""}
                  </div>
                </div>
                <button onClick={() => setEditing(f)} aria-label={`Edit ${f.name}`} className="rounded-xl p-2.5 text-muted hover:bg-white/10 hover:text-fg">
                  <Pencil size={16} />
                </button>
                <button
                  disabled={pending}
                  onClick={() => {
                    if (confirm(`Delete ${f.name}? Past log entries keep their numbers.`)) start(() => deleteFood(f.id));
                  }}
                  aria-label={`Delete ${f.name}`}
                  className="rounded-xl p-2.5 text-muted hover:bg-white/10 hover:text-fg"
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">No food matches “{query}”.</li>}
          </ul>
        </Card>
      )}

      {editing && (
        <Sheet open onClose={() => setEditing(null)} title={editing === "new" ? "New food" : "Edit food"}>
          <FoodForm key={editing === "new" ? "new" : editing.id} food={editing === "new" ? undefined : editing} initialName={editing === "new" ? query : ""} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
        </Sheet>
      )}
    </div>
  );
}
