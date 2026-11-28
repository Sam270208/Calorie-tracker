"use client";

import { useState, useTransition } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { applyCoachPlan, decideProgramChange, replanNow, runReview } from "@/app/(app)/coach/actions";
import { Sheet } from "@/components/client";
import { Button } from "@/components/ui";

type Result = { ok: true; message?: string } | { ok: false; error: string };

function useAction() {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const run = (fn: () => Promise<Result>) =>
    start(async () => {
      setNote(null);
      const r = await fn();
      if (!r.ok) setNote({ text: r.error, ok: false });
      else if (r.message) setNote({ text: r.message, ok: true });
    });
  return { pending, note, run };
}

const Note = ({ note }: { note: { text: string; ok: boolean } | null }) =>
  note ? (
    <p role={note.ok ? "status" : "alert"} className="mt-3 rounded-xl bg-white/6 px-3.5 py-2.5 text-[14px] text-muted">
      {note.text}
    </p>
  ) : null;

/** "Review my week": asks Claude for a review. Explains the setup if no key is connected. */
export function ReviewButton({ enabled, hasReport }: { enabled: boolean; hasReport: boolean }) {
  const { pending, note, run } = useAction();
  const [setup, setSetup] = useState(false);
  return (
    <>
      <Button variant="primary" disabled={pending} onClick={() => (enabled ? run(runReview) : setSetup(true))}>
        <Sparkles size={16} aria-hidden /> {pending ? "Reviewing…" : hasReport ? "Review again" : "Review my week"}
      </Button>
      {pending && (
        <p role="status" className="w-full text-[13px] text-faint">
          Reading your training, food, weight and sleep. This takes up to a minute.
        </p>
      )}
      {note && !note.ok && <div className="w-full"><Note note={note} /></div>}
      <Sheet open={setup} onClose={() => setSetup(false)} title="Connect Claude">
        <div className="space-y-3 text-[15px] text-muted">
          <p className="text-fg">The coach uses Claude, which needs an API key. The planner below works without it.</p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Create a key at console.anthropic.com (Settings, API keys).</li>
            <li>In Vercel, open the project, then Settings, Environment Variables.</li>
            <li>
              Add <code className="rounded bg-raised px-1.5 py-0.5 text-[13px] text-fg">ANTHROPIC_API_KEY</code> and redeploy.
            </li>
          </ol>
          <p className="text-[13px] text-faint">The key stays on the server. Each review costs a few cents of API usage.</p>
        </div>
      </Sheet>
    </>
  );
}

export function ReplanButton() {
  const { pending, note, run } = useAction();
  return (
    <div>
      <Button size="sm" disabled={pending} onClick={() => run(replanNow)}>
        {pending ? "Replanning…" : "Replan the rest of the week"}
      </Button>
      <Note note={note} />
    </div>
  );
}

export function ApplyPlanButton({ reportId, applied }: { reportId: number; applied: boolean }) {
  const { pending, note, run } = useAction();
  if (applied)
    return (
      <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-carbs">
        <Check size={16} aria-hidden /> In your planner
      </span>
    );
  return (
    <div>
      <Button variant="primary" disabled={pending} onClick={() => run(() => applyCoachPlan(reportId))}>
        {pending ? "Updating…" : "Use this plan"}
      </Button>
      <Note note={note} />
    </div>
  );
}

export function ChangeButtons({ reportId, index, state }: { reportId: number; index: number; state: "open" | "applied" | "skipped" }) {
  const { pending, note, run } = useAction();
  if (state === "applied")
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-carbs">
        <Check size={15} aria-hidden /> Applied
      </span>
    );
  if (state === "skipped") return <span className="text-[13px] text-faint">Skipped</span>;
  return (
    <div>
      <div className="flex gap-2">
        <Button size="sm" variant="primary" disabled={pending} onClick={() => run(() => decideProgramChange(reportId, index, true))}>
          {pending ? "…" : "Apply"}
        </Button>
        <Button size="sm" disabled={pending} onClick={() => run(() => decideProgramChange(reportId, index, false))}>
          <X size={14} aria-hidden /> Skip
        </Button>
      </div>
      <Note note={note} />
    </div>
  );
}
