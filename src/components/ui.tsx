// Shared UI kit. Server-component safe (no state here).
import Link from "next/link";
import { useId, type ComponentProps, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** Page title block: optional small eyebrow, a large title, one line of context. */
export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-faint">{eyebrow}</p>}
        <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.025em] sm:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-xl text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Section heading between groups of cards. */
/**
 * Section heading between groups of cards. These are the landmarks the eye
 * hops between when skimming, so every screen is built as heading, group, gap.
 */
export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("mb-3 mt-9 flex min-h-8 items-center justify-between gap-3 first:mt-0", className)}>
      <h2 className="text-[20px] font-bold tracking-[-0.02em]">{children}</h2>
      {action}
    </div>
  );
}

/**
 * Secondary content that stays folded until asked for: a one-line row that
 * opens in place. Works without JavaScript, and any fields inside still submit.
 */
export function Disclosure({
  title,
  hint,
  icon,
  children,
  open,
  plain,
  className,
}: {
  title: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  open?: boolean;
  /** No card surface: for use inside another card. */
  plain?: boolean;
  className?: string;
}) {
  return (
    <details open={open} className={cx("group/d", !plain && "card", className)}>
      <summary className={cx("flex min-h-[52px] cursor-pointer select-none list-none items-center gap-2.5 rounded-[inherit] text-[15px] font-semibold [&::-webkit-details-marker]:hidden", !plain && "px-4 sm:px-5")}>
        {icon && <span className="shrink-0 text-muted">{icon}</span>}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {hint && <span className="num shrink-0 text-[13px] font-normal text-faint">{hint}</span>}
        <ChevronDown size={18} aria-hidden className="shrink-0 text-faint transition-transform duration-200 group-open/d:rotate-180" />
      </summary>
      <div className={cx(!plain && "px-4 pb-4 sm:px-5 sm:pb-5")}>{children}</div>
    </details>
  );
}

export function Card({
  title,
  action,
  children,
  className,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("card p-4 sm:p-5", className)}>
      {(title || action) && (
        <div className="mb-3.5 flex min-h-6 items-center justify-between gap-3">
          {title && <h2 className="text-[13px] font-semibold text-muted">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Compact metric tile for dashboards: a coloured label row, then the figure.
 * Modelled on health-summary tiles: the label names it, the number answers it.
 */
export function Tile({
  label,
  icon,
  color = "var(--color-muted)",
  href,
  action,
  sub,
  children,
  className,
}: {
  label: string;
  icon?: ReactNode;
  color?: string;
  href?: string;
  action?: ReactNode;
  /** A few words of context under the figure. Kept to one line. */
  sub?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const head = (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold" style={{ color }}>
        {icon}
        <span className="truncate">{label}</span>
      </span>
      {action ?? (href && <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden />)}
    </div>
  );
  const body = (
    <>
      {head}
      {children}
      {sub && <p className="mt-1.5 truncate text-[12px] text-faint">{sub}</p>}
    </>
  );
  return href ? (
    <Link href={href} className={cx("card block p-4 transition-colors hover:bg-raised sm:p-5", className)}>
      {body}
    </Link>
  ) : (
    <section className={cx("card p-4 sm:p-5", className)}>{body}</section>
  );
}

/** A big figure with its unit, for tiles and stats. */
export function Figure({ value, unit, size = "md" }: { value: ReactNode; unit?: string; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "text-[20px]", md: "text-[26px]", lg: "text-[40px]" };
  return (
    <div className={cx("num font-semibold leading-none", sizes[size])}>
      {value}
      {unit && <span className="font-sans text-[13px] font-medium tracking-normal text-muted">{` ${unit}`}</span>}
    </div>
  );
}

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none select-none whitespace-nowrap";
const btnVariants = {
  primary: "bg-accent text-[#1c1100] hover:bg-accent-soft",
  soft: "bg-raised text-fg hover:bg-hover",
  ghost: "text-muted hover:text-fg hover:bg-white/6",
};
const btnSizes = { sm: "h-9 px-3.5 text-[13px]", md: "h-11 px-5 text-[15px]", lg: "h-[52px] px-6 text-[17px]" };

type BtnStyle = { variant?: keyof typeof btnVariants; size?: keyof typeof btnSizes };

export const btn = ({ variant = "soft", size = "md" }: BtnStyle = {}, className?: string) =>
  cx(btnBase, btnVariants[variant], btnSizes[size], className);

export function Button({ variant, size, className, ...props }: ComponentProps<"button"> & BtnStyle) {
  return <button className={btn({ variant, size }, className)} {...props} />;
}

export function LinkButton({ variant, size, className, ...props }: ComponentProps<typeof Link> & BtnStyle) {
  return <Link className={btn({ variant, size }, className)} {...props} />;
}

/** Round icon-only button with a 44px touch target. Always pass aria-label. */
export function IconButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted transition hover:bg-white/8 hover:text-fg active:scale-95 disabled:opacity-40", className)}
      {...props}
    />
  );
}

export const inputCls =
  "w-full h-11 rounded-xl border border-transparent bg-raised px-3.5 text-fg placeholder:text-faint transition hover:bg-hover focus:border-accent/70 focus:bg-hover focus:outline-none";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(inputCls, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(inputCls, "select-chevron appearance-none pr-9", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cx(inputCls, "h-auto min-h-24 py-3", className)} {...props} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-faint">{hint}</span>}
    </label>
  );
}

export function Stat({ label, value, unit, sub }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-[13px] text-muted">{label}</div>
      <div className="num mt-1 text-[26px] font-semibold leading-none">
        {value}
        {unit && <span className="font-sans text-[13px] font-medium tracking-normal text-muted">{` ${unit}`}</span>}
      </div>
      {sub && <div className="mt-1.5 text-xs text-faint">{sub}</div>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "cool" }) {
  const tones = {
    neutral: "bg-white/8 text-muted",
    accent: "bg-accent/15 text-accent-soft",
    cool: "bg-protein/12 text-protein",
  };
  return <span className={cx("inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center">
      <p className="text-[17px] font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1.5 max-w-sm text-[15px] text-muted">{children}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/** Horizontal progress bar. Going past 100% just fills it: no alarm colours. */
export function Bar({ value, max, color = "var(--color-accent)", className }: { value: number; max: number; color?: string; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-white/8", className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemax={Math.round(max)}>
      <div className="h-full rounded-full transition-[width] duration-300 ease-out" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

/** Empty part of every ring. White at this strength is about 3:1 against a card, which a tinted 16% was not. */
export const RING_TRACK = "rgb(255 255 255 / 0.2)";
const MIN_ARC = 0.035;

/** Progress ring with a gradient stroke and a soft glow, in the spirit of activity rings. */
export function Ring({
  value,
  max,
  size = 132,
  stroke = 12,
  from = "#ff9f0a",
  to = "#ffcb52",
  children,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  from?: string;
  to?: string;
  children?: ReactNode;
}) {
  const id = useId();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const raw = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  // Anything above zero gets at least a short arc: a rounded cap alone reads as a speck, not progress.
  const pct = raw > 0 ? Math.max(raw, MIN_ARC) : 0;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        </defs>
        {/* Track: neutral and light enough to read as a ring when it is empty, with a hint of the ring's colour. */}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={RING_TRACK} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={from} strokeOpacity={0.14} strokeWidth={stroke} />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#${id})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            style={{ filter: `drop-shadow(0 0 5px ${from}55)` }}
            className="transition-[stroke-dashoffset] duration-300 ease-out"
          />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Link-based segmented control for switching between sub-pages. */
/** Tabs are preloaded so switching is instant; pass `preload: false` for a tab that is heavy to fetch. */
export function Tabs({ tabs, current }: { tabs: { href: string; label: string; preload?: boolean }[]; current: string }) {
  return (
    <nav className="scroll-thin -mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Sections">
      <div className="inline-flex gap-0.5 rounded-full bg-raised p-1">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            prefetch={t.preload === false ? null : true}
            aria-current={t.href === current ? "page" : undefined}
            className={cx(
              "flex h-9 items-center whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition",
              t.href === current ? "bg-white/14 text-fg shadow-[0_1px_2px_rgb(0_0_0/0.4)]" : "text-muted hover:text-fg",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export const fmt = (n: number, digits = 0) =>
  n.toLocaleString("en-AU", { minimumFractionDigits: digits, maximumFractionDigits: digits });
