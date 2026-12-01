"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, ImagePlus, Sparkles, X } from "lucide-react";
import { analyseMeal, logEstimate } from "@/app/(app)/food/ai-actions";
import { Segmented, Sheet } from "@/components/client";
import { Button, Textarea, cx, fmt } from "@/components/ui";
import { kcalToKj, kjToKcal } from "@/lib/energy";

type Item = { name: string; grams: string; kj: string; protein: string; carbs: string; fat: string; confidence: string };
type Stage = "capture" | "thinking" | "review";

const MEALS = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snacks", label: "Snacks" },
] as const;

const num = (s: string) => parseFloat(s.replace(",", ".")) || 0;
const r1 = (n: number) => String(Math.round(n * 10) / 10);
const r0 = (n: number) => String(Math.round(n));

/** Shrink a photo in the browser so uploads are quick and well under the request limit. */
async function shrink(file: File, max = 1568): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

/**
 * Snap a meal: take or choose a photo (or describe it), Claude estimates the
 * foods and macros, I check it and log it. The meal is picked from the time of day.
 */
export function SnapMeal({ date, enabled, variant = "pill" }: { date: string; enabled: boolean; variant?: "pill" | "icon" }) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("capture");
  const [image, setImage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [meal, setMeal] = useState<string>("snacks");
  const [time, setTime] = useState("");
  const [title, setTitle] = useState("");
  const [assumptions, setAssumptions] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setStage("capture");
    setImage(null);
    setNote("");
    setItems([]);
    setError(null);
  };
  const close = () => {
    setOpen(false);
    reset();
  };

  const analyse = (img: string | null, text: string) => {
    setError(null);
    setStage("thinking");
    start(async () => {
      const res = await analyseMeal({ image: img ?? undefined, note: text });
      if (!res.ok) {
        setError(res.error);
        setStage("capture");
        return;
      }
      const { estimate } = res.data;
      setItems(estimate.items.map((i) => ({ name: i.name, grams: r1(i.grams), kj: r0(kcalToKj(i.kcal)), protein: r1(i.protein), carbs: r1(i.carbs), fat: r1(i.fat), confidence: i.confidence })));
      setTitle(estimate.title);
      setAssumptions(estimate.assumptions);
      setMeal(res.data.meal);
      setTime(res.data.time);
      setStage("review");
    });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const img = await shrink(file);
      setImage(img);
      analyse(img, note); // one tap from photo to estimate
    } catch {
      setError("That file could not be read as an image.");
    }
  };

  const total = items.reduce((a, i) => ({ kj: a.kj + num(i.kj), protein: a.protein + num(i.protein), carbs: a.carbs + num(i.carbs), fat: a.fat + num(i.fat) }), { kj: 0, protein: 0, carbs: 0, fat: 0 });
  const update = (idx: number, patch: Partial<Item>) => setItems((list) => list.map((it, j) => (j === idx ? { ...it, ...patch } : it)));
  // Changing the weight scales the macros with it, so fixing a portion is one edit.
  const setGrams = (idx: number, value: string) =>
    setItems((list) =>
      list.map((it, j) => {
        if (j !== idx) return it;
        const k = num(it.grams) > 0 && num(value) > 0 ? num(value) / num(it.grams) : 1;
        return { ...it, grams: value, kj: r0(num(it.kj) * k), protein: r1(num(it.protein) * k), carbs: r1(num(it.carbs) * k), fat: r1(num(it.fat) * k) };
      }),
    );

  return (
    <>
      {variant === "pill" ? (
        <Button variant="primary" onClick={() => setOpen(true)}>
          <Camera size={17} strokeWidth={2.4} aria-hidden /> Snap a meal
        </Button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Snap a meal"
          className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-raised text-fg transition hover:bg-hover active:scale-95"
        >
          <Camera size={21} />
        </button>
      )}

      <Sheet open={open} onClose={close} title={stage === "review" ? title || "Your meal" : "Snap a meal"}>
        {!enabled ? (
          <div className="space-y-3 text-[15px] text-muted">
            <p className="text-fg">Photo logging uses Claude, which needs an API key.</p>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>Create a key at console.anthropic.com (Settings, API keys).</li>
              <li>In Vercel, open the project, then Settings, Environment Variables.</li>
              <li>
                Add <code className="rounded bg-raised px-1.5 py-0.5 text-[13px] text-fg">ANTHROPIC_API_KEY</code> and redeploy.
              </li>
            </ol>
            <p className="text-[13px] text-faint">The key stays on the server. It is never sent to your phone.</p>
          </div>
        ) : stage === "capture" ? (
          <div className="space-y-4">
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <input ref={libraryRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => cameraRef.current?.click()} className="flex h-28 flex-col items-center justify-center gap-2 rounded-2xl bg-accent text-[15px] font-semibold text-[#1c1100] transition hover:bg-accent-soft active:scale-[0.98]">
                <Camera size={26} aria-hidden /> Take photo
              </button>
              <button type="button" onClick={() => libraryRef.current?.click()} className="flex h-28 flex-col items-center justify-center gap-2 rounded-2xl bg-raised text-[15px] font-semibold transition hover:bg-hover active:scale-[0.98]">
                <ImagePlus size={26} aria-hidden /> Choose photo
              </button>
            </div>
            <div>
              <label htmlFor="snap-note" className="mb-1.5 block text-[13px] font-medium text-muted">
                Or describe it (also helps with a photo)
              </label>
              <Textarea id="snap-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 2 eggs on sourdough with avocado, flat white" className="!min-h-20" />
            </div>
            {error && (
              <p role="alert" className="rounded-xl bg-accent/12 px-3.5 py-2.5 text-[14px] text-accent-soft">
                {error}
              </p>
            )}
            <Button variant="soft" size="lg" className="w-full" disabled={!note.trim()} onClick={() => analyse(null, note)}>
              <Sparkles size={17} aria-hidden /> Estimate from description
            </Button>
          </div>
        ) : stage === "thinking" ? (
          <div className="flex flex-col items-center gap-4 py-8 text-center" role="status">
            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="Your meal" className="h-40 w-40 rounded-3xl object-cover" />
            )}
            <div className="flex items-center gap-2 text-[15px] font-medium">
              <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
              Working out what is on the plate
            </div>
            <p className="text-[13px] text-faint">Usually 5 to 20 seconds.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              {image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="Your meal" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
              )}
              <div className="min-w-0">
                <div className="num text-[28px] font-semibold leading-none">
                  {fmt(total.kj)}
                  <span className="font-sans text-[13px] font-medium text-muted">{` kJ`}</span>
                </div>
                <div className="num mt-1.5 text-[13px] text-muted">
                  <span className="text-protein">P {fmt(total.protein)}</span> · <span className="text-carbs">C {fmt(total.carbs)}</span> · <span className="text-fat">F {fmt(total.fat)}</span>
                </div>
              </div>
            </div>

            <ul className="space-y-2">
              {items.map((it, idx) => (
                <li key={idx} className="rounded-2xl bg-raised p-3">
                  <div className="flex items-center gap-2">
                    <input value={it.name} onChange={(e) => update(idx, { name: e.target.value })} aria-label="Food name" className="min-w-0 flex-1 bg-transparent text-[15px] font-medium focus:outline-none" />
                    {it.confidence === "low" && <span className="shrink-0 rounded-full bg-white/8 px-2 py-0.5 text-[11px] font-medium text-muted">Rough guess</span>}
                    <button type="button" onClick={() => setItems((l) => l.filter((_, j) => j !== idx))} aria-label={`Remove ${it.name}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-faint hover:bg-white/8 hover:text-fg">
                      <X size={15} />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    {(
                      [
                        ["grams", "g"],
                        ["kj", "kJ"],
                        ["protein", "P"],
                        ["carbs", "C"],
                        ["fat", "F"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="block">
                        <span className={cx("mb-0.5 block text-center text-[11px] font-medium", key === "protein" ? "text-protein" : key === "carbs" ? "text-carbs" : key === "fat" ? "text-fat" : "text-faint")}>{label}</span>
                        <input
                          inputMode="decimal"
                          value={it[key]}
                          onChange={(e) => (key === "grams" ? setGrams(idx, e.target.value) : update(idx, { [key]: e.target.value }))}
                          onFocus={(e) => e.target.select()}
                          className="num h-10 w-full rounded-lg bg-white/7 px-1 text-center text-[15px] focus:outline-none focus:ring-1 focus:ring-accent/70"
                        />
                      </label>
                    ))}
                  </div>
                </li>
              ))}
            </ul>

            {assumptions && <p className="text-[13px] leading-snug text-faint">{assumptions}</p>}

            <div>
              <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                <span className="font-medium text-muted">Meal</span>
                <span className="num text-faint">picked from the time, {time}</span>
              </div>
              <Segmented label="Meal" className="w-full" value={meal} onChange={setMeal} options={[...MEALS]} />
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-accent/12 px-3.5 py-2.5 text-[14px] text-accent-soft">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button variant="soft" size="lg" onClick={reset} disabled={pending}>
                Retake
              </Button>
              <Button
                variant="primary"
                size="lg"
                className="flex-1"
                disabled={pending || items.length === 0}
                onClick={() =>
                  start(async () => {
                    try {
                      await logEstimate({
                        date,
                        meal,
                        time,
                        source: image ? "photo" : "text",
                        items: items.map((i) => ({ name: i.name, grams: num(i.grams), kcal: kjToKcal(num(i.kj)), protein: num(i.protein), carbs: num(i.carbs), fat: num(i.fat) })),
                      });
                      close();
                    } catch {
                      setError("Could not save that. Please try again.");
                    }
                  })
                }
              >
                {pending ? "Logging…" : `Log ${fmt(total.kj)} kJ`}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
