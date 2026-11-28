"use client";

import { useMemo, useState } from "react";
import { Sheet } from "@/components/client";
import { inputCls } from "@/components/ui";

export type LibraryExercise = { id: number; name: string; muscleGroup: string; equipment: string; pattern: string };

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
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, muscle or equipment" aria-label="Search exercises" className={inputCls} />
      {allowedEquipment && (
        <label className="mt-2 flex items-center gap-2 text-xs text-muted">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="h-4 w-4 accent-amber-400" />
          Include exercises this gym has no equipment for
        </label>
      )}
      <ul className="mt-3 space-y-1">
        {list.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => {
                onPick(e);
                onClose();
                setQ("");
              }}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-white/8"
            >
              <span className="font-medium">{e.name}</span>
              <span className="shrink-0 text-xs text-faint">
                {e.muscleGroup} · {e.equipment}
              </span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-faint">Nothing matches. Add it under Exercises first.</li>}
      </ul>
    </Sheet>
  );
}
