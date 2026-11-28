import { Submit } from "@/components/client";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { EQUIPMENT, MUSCLES } from "@/lib/seed";
import { PATTERNS } from "@/lib/training";
import { saveExercise } from "./actions";

type Ex = { id: number; name: string; muscleGroup: string; equipment: string; pattern: string; isCompound: boolean; unilateral: boolean; notes: string };

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function ExerciseForm({ exercise }: { exercise?: Ex }) {
  return (
    <form action={saveExercise} className="grid gap-4 sm:grid-cols-2">
      {exercise && <input type="hidden" name="id" value={exercise.id} />}
      <Field label="Name" className="sm:col-span-2">
        <Input name="name" defaultValue={exercise?.name} required placeholder="e.g. Incline Dumbbell Press" />
      </Field>
      <Field label="Primary muscle group">
        <Select name="muscleGroup" defaultValue={exercise?.muscleGroup ?? "chest"}>
          {MUSCLES.map((m) => (
            <option key={m} value={m}>
              {cap(m)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Equipment">
        <Select name="equipment" defaultValue={exercise?.equipment ?? "barbell"}>
          {EQUIPMENT.map((m) => (
            <option key={m} value={m}>
              {cap(m)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Movement type" hint="Lets Smart Generation place it in programs." className="sm:col-span-2">
        <Select name="pattern" defaultValue={exercise?.pattern ?? ""}>
          <option value="">Not set</option>
          {PATTERNS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
      <label className="flex h-11 cursor-pointer items-center gap-3 rounded-xl bg-raised px-3.5 text-[15px]">
        <input type="checkbox" name="isCompound" defaultChecked={exercise?.isCompound} className="h-5 w-5" /> Compound lift
      </label>
      <label className="flex h-11 cursor-pointer items-center gap-3 rounded-xl bg-raised px-3.5 text-[15px]">
        <input type="checkbox" name="unilateral" defaultChecked={exercise?.unilateral} className="h-5 w-5" /> One side at a time
      </label>
      <Field label="Notes and form cues" className="sm:col-span-2">
        <Textarea name="notes" rows={2} className="!min-h-[4.5rem]" defaultValue={exercise?.notes} placeholder="Optional" />
      </Field>
      <div className="sm:col-span-2">
        <Submit>{exercise ? "Save changes" : "Add exercise"}</Submit>
      </div>
    </form>
  );
}
