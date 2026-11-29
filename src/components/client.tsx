"use client";

// Interactive shared pieces: segmented control, sheet, submit button.
import { useEffect, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { X } from "lucide-react";
import { btn, cx } from "./ui";

/** Segmented control with a sliding thumb. Options share the width equally. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" aria-label={label} className={cx("relative inline-grid auto-cols-fr grid-flow-col rounded-full bg-raised p-1", className)}>
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-full bg-white/14 shadow-[0_1px_2px_rgb(0_0_0/0.4)] transition-transform duration-300 ease-[var(--ease-out-quint)]"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "relative z-10 h-8 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors",
            o.value === value ? "text-fg" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Modal that is a bottom sheet on phones and a centred dialog on larger screens. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="animate-fade absolute inset-0 cursor-default bg-black/60" onClick={onClose} />
      <div className="animate-sheet scroll-thin relative max-h-[90dvh] w-full overflow-y-auto rounded-t-[28px] border border-white/9 bg-ink-2 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-20px_60px_-20px_rgb(0_0_0/0.8)] sm:max-w-lg sm:rounded-[28px] sm:pt-5">
        <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-white/20 sm:hidden" />
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold tracking-[-0.02em]">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-raised text-muted transition hover:bg-hover hover:text-fg">
            <X size={17} strokeWidth={2.4} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Submit button that shows a pending state for the enclosing <form action>. */
export function Submit({
  children,
  variant = "primary",
  size = "md",
  className,
  pendingText,
}: {
  children: ReactNode;
  variant?: "primary" | "soft" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={btn({ variant, size }, className)}>
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}

/** A whole row that submits its form: dims while the action runs. */
export function RowSubmit({ className, children, ...props }: ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cx(className, pending && "opacity-50")} {...props}>
      {children}
    </button>
  );
}
