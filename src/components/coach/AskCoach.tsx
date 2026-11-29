"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, MessageCircle, RotateCcw } from "lucide-react";
import { cx } from "@/components/ui";

type Turn = { role: "user" | "assistant"; content: string; error?: boolean };

const STORE = "ember_coach_chat";
const STARTERS = ["How am I tracking this week?", "What should I focus on today?", "Am I eating enough protein?", "Is any lift stalling?"];

/** Chat with the coach about my own data. Replies stream in as they are written. */
export function AskCoach({ enabled }: { enabled: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  // The conversation is kept on this device only, as a convenience.
  useEffect(() => {
    // Restored after the first paint, so the server and the browser render the same thing first.
    const id = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(STORE) ?? "[]");
        if (Array.isArray(saved)) setTurns(saved.filter((t) => t && typeof t.content === "string").slice(-30));
      } catch {}
      loaded.current = true;
    });
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    if (!loaded.current || busy) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(turns.filter((t) => !t.error).slice(-30)));
    } catch {}
  }, [turns, busy]);
  useEffect(() => {
    if (turns.length) endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    const history = [...turns.filter((t) => !t.error), { role: "user" as const, content: q }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    const setReply = (content: string, error = false) => setTurns([...history, { role: "assistant", content, error }]);
    try {
      const res = await fetch("/api/coach/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: history }) });
      if (!res.ok || !res.body) throw new Error(res.status === 401 ? "You have been signed out. Reload the page and unlock the app again." : "The coach could not be reached. Try again.");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        const at = text.indexOf("\u0000ERR:");
        if (at === -1) setReply(text);
        else if (at > 0) setReply(text.slice(0, at));
      }
      const at = text.indexOf("\u0000ERR:");
      if (at !== -1) setReply(text.slice(at + 5), true);
      else if (!text.trim()) setReply("No answer came back. Please try again.", true);
    } catch (e) {
      setReply(e instanceof Error ? e.message : "Something went wrong. Please try again.", true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card flex flex-col p-4 sm:p-5" aria-label="Ask the coach">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-accent-soft">
          <MessageCircle size={15} aria-hidden /> Ask the coach
        </h2>
        {turns.length > 0 && (
          <button type="button" onClick={() => setTurns([])} disabled={busy} className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-faint hover:bg-white/7 hover:text-fg disabled:opacity-40">
            <RotateCcw size={13} aria-hidden /> New chat
          </button>
        )}
      </div>

      {turns.length === 0 ? (
        <div>
          {!enabled && <p className="text-[15px] text-muted">Add an Anthropic API key in Vercel to turn this on.</p>}
          {enabled && (
            // One row that scrolls sideways: the suggestions never push the box down the page.
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="h-10 shrink-0 whitespace-nowrap rounded-full bg-raised px-3.5 text-[14px] font-medium transition hover:bg-hover active:scale-[0.98]">
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="scroll-thin -mr-2 max-h-[55dvh] space-y-3 overflow-y-auto pr-2" aria-live="polite">
          {turns.map((t, i) => (
            <div key={i} className={cx("flex", t.role === "user" ? "justify-end" : "justify-start")}>
              <div
                className={cx(
                  "max-w-[88%] whitespace-pre-wrap break-words rounded-[20px] px-4 py-2.5 text-[15px] leading-relaxed",
                  t.role === "user" ? "rounded-br-md bg-accent text-[#1c1100]" : t.error ? "rounded-bl-md bg-white/6 text-muted" : "rounded-bl-md bg-raised",
                )}
              >
                {t.content || (
                  <span className="flex h-6 items-center gap-1" role="status" aria-label="The coach is thinking">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${d * 180}ms` }} />
                    ))}
                  </span>
                )}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
      )}

      {enabled && (
        <form
          className="mt-3 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
        >
          <label htmlFor="coach-question" className="sr-only">
            Your question
          </label>
          <textarea
            id="coach-question"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(input);
              }
            }}
            rows={1}
            placeholder="Ask about your data"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-[22px] border border-transparent bg-raised px-4 py-2.5 text-fg placeholder:text-faint focus:border-accent/70 focus:outline-none"
          />
          <button type="submit" disabled={busy || !input.trim()} aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-[#1c1100] transition hover:bg-accent-soft active:scale-95 disabled:opacity-40">
            <ArrowUp size={20} strokeWidth={2.6} />
          </button>
        </form>
      )}
    </section>
  );
}
