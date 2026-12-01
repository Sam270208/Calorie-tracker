"use client";

import { useState, useTransition } from "react";
import { saveFood } from "@/app/(app)/food/actions";
import { Segmented } from "@/components/client";
import { Button, Field, Input } from "@/components/ui";
import { kcalToKj, kjToKcal } from "@/lib/energy";

export type FoodRow = {
  id: number;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  servingGrams: number | null;
  servingLabel: string | null;
};

const r1 = (n: number) => String(Math.round(n * 10) / 10);

/** Add or edit one of my foods. Numbers can be typed per 100 g or per serving. */
export function FoodForm({ food, initialName = "", onSaved, onCancel }: { food?: FoodRow; initialName?: string; onSaved?: (f: FoodRow) => void; onCancel?: () => void }) {
  const [basis, setBasis] = useState<"100g" | "serving">("100g");
  const initialKj = food ? String(Math.round(kcalToKj(food.kcal))) : "";
  const [v, setV] = useState({
    name: food?.name ?? initialName,
    kj: initialKj,
    protein: food ? r1(food.protein) : "",
    carbs: food ? r1(food.carbs) : "",
    fat: food ? r1(food.fat) : "",
    servingGrams: food?.servingGrams ? r1(food.servingGrams) : "",
    servingLabel: food?.servingLabel ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  const p = (s: string) => parseFloat(s.replace(",", ".")) || 0;

  // Editing a saved food: its numbers are shown per 100 g, so switching to "per serving"
  // converts them (and back), instead of relabelling them and saving them scaled wrongly.
  // For a new food the switch only says what the typed numbers mean.
  const changeBasis = (next: "100g" | "serving") => {
    const g = p(v.servingGrams);
    if (food && next !== basis && g > 0) {
      const k = next === "serving" ? g / 100 : 100 / g;
      const scale = (s: string, round: (n: number) => string) => (s.trim() === "" ? s : round(p(s) * k));
      setV({ ...v, kj: scale(v.kj, (n) => String(Math.round(n))), protein: scale(v.protein, r1), carbs: scale(v.carbs, r1), fat: scale(v.fat, r1) });
    }
    setBasis(next);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      try {
        const saved = await saveFood({
          id: food?.id,
          name: v.name,
          basis,
          // Typed in kJ, stored in kcal. An untouched value keeps its exact stored kcal.
          kcal: food && basis === "100g" && v.kj === initialKj ? food.kcal : kjToKcal(p(v.kj)),
          protein: p(v.protein),
          carbs: p(v.carbs),
          fat: p(v.fat),
          servingGrams: p(v.servingGrams) || null,
          servingLabel: v.servingLabel,
        });
        onSaved?.(saved);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save");
      }
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Name">
        <Input value={v.name} onChange={set("name")} required autoFocus={!food} placeholder="e.g. Greek yoghurt" />
      </Field>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-muted">Values are</span>
        <Segmented
          label="Values basis"
          value={basis}
          onChange={changeBasis}
          options={[
            { value: "100g", label: "per 100 g" },
            { value: "serving", label: "per serving" },
          ]}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`Serving size (g)${basis === "serving" ? "" : ", optional"}`}>
          <Input inputMode="decimal" value={v.servingGrams} onChange={set("servingGrams")} required={basis === "serving"} placeholder="170" />
        </Field>
        <Field label="Serving label, optional">
          <Input value={v.servingLabel} onChange={set("servingLabel")} placeholder="1 tub" />
        </Field>
      </div>
      <div className="grid grid-cols-4 gap-2">
        <Field label="kJ">
          <Input inputMode="decimal" value={v.kj} onChange={set("kj")} required />
        </Field>
        <Field label="Protein">
          <Input inputMode="decimal" value={v.protein} onChange={set("protein")} />
        </Field>
        <Field label="Carbs">
          <Input inputMode="decimal" value={v.carbs} onChange={set("carbs")} />
        </Field>
        <Field label="Fat">
          <Input inputMode="decimal" value={v.fat} onChange={set("fat")} />
        </Field>
      </div>
      {error && <p className="text-sm text-accent-soft">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={pending} className="flex-1">
          {pending ? "Saving…" : food ? "Save changes" : "Save food"}
        </Button>
        {onCancel && (
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
