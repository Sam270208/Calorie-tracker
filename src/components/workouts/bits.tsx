// Small presentational helpers shared by the workout, program and exercise screens.
import type { ReactNode } from "react";
import { cx } from "@/components/ui";

/** Category colour for everything training-related (matches the dashboard tile). */
export const TRAINING = "var(--color-carbs)";

/** Icon + label row in a category colour, used as a card heading. */
export function CatLabel({ icon, children, color = TRAINING, className }: { icon?: ReactNode; children: ReactNode; color?: string; className?: string }) {
  return (
    <h2 className={cx("flex min-w-0 items-center gap-1.5 text-[13px] font-semibold", className)} style={{ color }}>
      {icon}
      <span className="truncate">{children}</span>
    </h2>
  );
}

/** Fill-based choice chip. Selected state is tinted with the accent, never outlined. */
export const chipCls = (on: boolean, className?: string) =>
  cx(
    "inline-flex h-10 items-center justify-center whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition active:scale-[0.97] disabled:opacity-30",
    on ? "bg-accent/16 text-accent-soft" : "bg-raised text-muted hover:bg-hover hover:text-fg",
    className,
  );

/** Round icon button with a 44px touch target. */
export const iconBtnCls = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted transition hover:bg-white/8 hover:text-fg active:scale-95 disabled:opacity-25 disabled:pointer-events-none";

/** Small label above an inline control. */
export const miniLabel = "mb-1.5 block text-[12px] font-medium text-muted";
