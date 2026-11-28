"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Sparkles, X } from "lucide-react";
import { Button, Card, Textarea, cx } from "@/components/ui";
import type { ImportedProgram } from "@/lib/ai/program-import";
import { readPlan, saveImportedProgram } from "./actions";

/** Screenshots are shrunk in the browser: plenty for reading text, small enough to upload fast. */
async function shrink(file: File, max = 1568): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

export function ImportPlan({ enabled }: { enabled: boolean }) {
  const [images, setImages] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [program, setProgram] = useState<ImportedProgram | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    setError(null);
    try {
      const next = await Promise.all([...files].slice(0, 6 - images.length).map((f) => shrink(f)));
      setImages((cur) => [...cur, ...next].slice(0, 6));
    } catch {
      setError("One of those files could not be read as an image.");
    }
  };

  if (!enabled) {
    return (
      <Card>
        <div className="space-y-3 text-[15px] text-muted">
          <p className="text-fg">Reading your plan from screenshots uses Claude, which needs an API key.</p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Create a key at console.anthropic.com (Settings, API keys).</li>
            <li>In Vercel, open the project, then Settings, Environment Variables.</li>
            <li>
              Add <code className="rounded bg-raised px-1.5 py-0.5 text-[13px] text-fg">ANTHROPIC_API_KEY</code> and redeploy.
            </li>
          </ol>
          <p className="text-[13px] text-faint">Until then you can generate a program or build one by hand from the Programs page.</p>
        </div>
      </Card>
    );
  }

  if (program) {
    const total = program.days.reduce((a, d) => a + d.exercises.length, 0);
    return (
      <div className="space-y-3 sm:space-y-4">
        <Card>
          <p className="text-[22px] font-bold tracking-[-0.02em]">{program.name}</p>
          <p className="mt-1 text-[14px] text-muted">
            <span className="num">{program.days.length}</span> days · <span className="num">{total}</span> exercises · {program.goal === "strength" ? "Strength" : "Muscle growth"}
          </p>
          {program.notes && <p className="mt-3 rounded-xl bg-white/6 px-3.5 py-2.5 text-[13px] text-muted">{program.notes}</p>}
        </Card>
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
          {program.days.map((d, i) => (
            <section key={i} className="card overflow-hidden">
              <h2 className="px-5 pb-2 pt-4 text-[17px] font-semibold">{d.name}</h2>
              <ul>
                {d.exercises.map((e, j) => (
                  <li key={j} className="px-5">
                    <div className={cx("flex min-h-[52px] items-center justify-between gap-3 py-2", j > 0 && "border-t border-line")}>
                      <span className="min-w-0">
                        <span className="block truncate text-[15px]">{e.exercise.name}</span>
                        <span className="block text-[12px] capitalize text-faint">{e.exercise.muscleGroup}</span>
                      </span>
                      <span className="num shrink-0 text-right text-[14px] text-muted">
                        {e.sets} × {e.repMin === e.repMax ? e.repMin : `${e.repMin}-${e.repMax}`}
                        {e.weightKg != null && <span className="block text-[12px] text-faint">{e.weightKg} kg</span>}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {error && (
          <p role="alert" className="rounded-xl bg-accent/12 px-3.5 py-2.5 text-[14px] text-accent-soft">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            size="lg"
            disabled={pending}
            onClick={() =>
              start(async () => {
                try {
                  await saveImportedProgram(program);
                } catch (e) {
                  // A redirect is how a successful save ends; anything else is a real failure.
                  if (e && typeof e === "object" && "digest" in e) throw e;
                  setError("Could not save that program. Please try again.");
                }
              })
            }
          >
            {pending ? "Saving…" : "Save and make it my program"}
          </Button>
          <Button size="lg" disabled={pending} onClick={() => setProgram(null)}>
            Start over
          </Button>
        </div>
        <p className="text-[13px] text-faint">You can fix any exercise, sets or reps in the editor on the next screen.</p>
      </div>
    );
  }

  return (
    <Card>
      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files).then(() => (e.target.value = ""))} />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {images.map((img, i) => (
          <div key={i} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-raised">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt={`Screenshot ${i + 1}`} className="h-full w-full object-cover" />
            <button type="button" onClick={() => setImages((cur) => cur.filter((_, j) => j !== i))} aria-label={`Remove screenshot ${i + 1}`} className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-fg">
              <X size={14} />
            </button>
          </div>
        ))}
        {images.length < 6 && (
          <button type="button" onClick={() => fileRef.current?.click()} className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl bg-raised text-[13px] font-medium text-muted transition hover:bg-hover hover:text-fg">
            <ImagePlus size={24} aria-hidden />
            {images.length ? "Add more" : "Add screenshots"}
          </button>
        )}
      </div>
      <label htmlFor="plan-note" className="mb-1.5 mt-5 block text-[13px] font-medium text-muted">
        Anything to add? You can also type the whole plan here instead.
      </label>
      <Textarea id="plan-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Weights are in kg. I train Mon, Tue, Thu, Fri." />
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-accent/12 px-3.5 py-2.5 text-[14px] text-accent-soft">
          {error}
        </p>
      )}
      <Button
        variant="primary"
        size="lg"
        className="mt-5 w-full"
        disabled={pending || (images.length === 0 && !note.trim())}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await readPlan({ images, note });
            if (res.ok) setProgram(res.program);
            else setError(res.error);
          })
        }
      >
        <Sparkles size={18} aria-hidden /> {pending ? "Reading your plan…" : "Read my plan"}
      </Button>
      {pending && <p className="mt-2 text-center text-[13px] text-faint">This can take up to a minute.</p>}
    </Card>
  );
}
