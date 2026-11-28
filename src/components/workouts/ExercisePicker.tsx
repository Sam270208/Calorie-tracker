"use client";

import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Sheet } from "@/components/client";

export type LibraryExercise = { id: number; name: string; muscleGroup: string; equipment: string; pattern: string };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Searchable exercise list in a sheet. Used for adding and swapping exercises. */
export function ExercisePicker({
  open,
  onClose,
  onPick,
  library,
  title = "Choose an exercise",
  allowedEquipment,
  preferPattern,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (exercise: LibraryExercise) => void;
  library: LibraryExercise[];
  title?: string;
  allowedEquipment?: string[] | null; // gym filter; null/undefined = everything
  preferPattern?: string; // when swapping, same movement type is listed first
}) {
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return library
      .filter((e) => showAll || !allowedEquipment || allowedEquipment.includes(e.equipment))
      .filter((e) => !needle || `${e.name} ${e.muscleGroup} ${e.equipment}`.toLowerCase().includes(needle))
      .sort((a, b) => Number(b.pattern === preferPattern && !!preferPattern) - Number(a.pattern === preferPattern && !!preferPattern) || a.name.localeCompare(b.name));
  }, [library, q, showAll, allowedEquipment, preferPattern]);

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <label className="flex h-11 items-center gap-2.5 rounded-xl bg-raised px-3.5 transition focus-within:ring-1 focus-within:ring-accent/70">
        <Search size={16} className="shrink-0 text-muted" aria-hidden />
        <span className="sr-only">Search exercises</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, muscle or equipment" className="w-full bg-transparent placeholder:text-faint focus:outline-none" />
      </label>
      {allowedEquipment && (
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-muted">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="h-5 w-5" />
          Include exercises this gym has no equipment for
        </label>
      )}
      <ul className="-mx-2 mt-2">
        {list.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => {
                onPick(e);
                onClose();
                setQ("");
              }}
              className="flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-white/6"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{e.name}</span>
                <span className="block truncate text-[12px] text-faint">
                  {cap(e.muscleGroup)} · {cap(e.equipment)}
                </span>
              </span>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/15 text-accent-soft">
                <Plus size={16} strokeWidth={2.6} aria-hidden />
              </span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="px-3 py-8 text-center text-[14px] text-faint">Nothing matches. Add it under Exercises first.</li>}
      </ul>
    </Sheet>
  );
}
