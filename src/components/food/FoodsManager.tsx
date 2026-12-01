"use client";

import { useState, useTransition } from "react";
import { ChevronRight, Plus, Search, Trash2 } from "lucide-react";
import { deleteFood } from "@/app/(app)/food/actions";
import { Sheet } from "@/components/client";
import { Button, EmptyState, fmt } from "@/components/ui";
import { fmtKj } from "@/lib/energy";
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
        <label className="flex h-11 flex-1 items-center gap-2.5 rounded-xl bg-raised px-3.5 transition focus-within:ring-1 focus-within:ring-accent/70">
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
          Add the foods you actually eat, with kilojoules and macros per 100 g or per serving. They are yours alone, with no external database.
        </EmptyState>
      ) : (
        <section className="card overflow-hidden">
          <p className="px-5 pb-1 pt-4 text-[12px] font-medium text-faint">Values per 100 g</p>
          <ul>
            {list.map((f, i) => (
              <li key={f.id}>
                <button onClick={() => setEditing(f)} className="flex w-full items-center px-5 text-left transition hover:bg-white/4" aria-label={`Edit ${f.name}`}>
                  <span className={`flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2 ${i > 0 ? "border-t border-line" : ""}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{f.name}</span>
                      <span className="block truncate text-[12px] tabular-nums text-faint">
                        P {fmt(f.protein, 1)} · C {fmt(f.carbs, 1)} · F {fmt(f.fat, 1)}
                        {f.servingGrams ? ` · ${f.servingLabel ?? "serving"} ${fmt(f.servingGrams)} g` : ""}
                      </span>
                    </span>
                    <span className="num text-[15px] font-semibold">
                      {fmtKj(f.kcal)}
                      <span className="font-sans text-[12px] font-normal text-faint">{` kJ`}</span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden />
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="px-5 py-8 text-center text-[14px] text-muted">No food matches “{query}”.</li>}
          </ul>
        </section>
      )}

      {editing && (
        <Sheet open onClose={() => setEditing(null)} title={editing === "new" ? "New food" : "Edit food"}>
          <FoodForm key={editing === "new" ? "new" : editing.id} food={editing === "new" ? undefined : editing} initialName={editing === "new" ? query : ""} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
          {editing !== "new" && (
            <Button
              variant="ghost"
              className="mt-2 w-full"
              disabled={pending}
              onClick={() => {
                const f = editing;
                if (confirm(`Delete ${f.name}? Past log entries keep their numbers.`))
                  start(async () => {
                    await deleteFood(f.id);
                    setEditing(null);
                  });
              }}
            >
              <Trash2 size={16} aria-hidden /> Delete food
            </Button>
          )}
        </Sheet>
      )}
    </div>
  );
}
