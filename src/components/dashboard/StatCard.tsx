import Link from "next/link";
import type { ReactNode } from "react";
import { Reveal } from "@/components/motion";
import { cx } from "@/components/ui";

/**
 * Glass card for the overview row: a coloured label, one figure, a few words.
 * `tone` colours the figure: amber for the primary value, green for a good state.
 */
export function StatCard({
  index,
  label,
  icon,
  color,
  value,
  unit,
  sub,
  subGood,
  tone = "plain",
  href,
}: {
  index: number;
  label: string;
  icon: ReactNode;
  color: string;
  value: ReactNode;
  unit?: string;
  sub?: ReactNode;
  subGood?: boolean;
  tone?: "plain" | "accent" | "good";
  href: string;
}) {
  return (
    <Reveal index={index}>
      <Link href={href} className="card-glass block h-full p-3.5 transition-colors hover:bg-white/8 sm:p-4">
        <div className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold" style={{ color }}>
          {icon}
          <span className="truncate">{label}</span>
        </div>
        <div className={cx("num whitespace-nowrap text-[28px] font-semibold leading-none", tone === "accent" && "text-accent", tone === "good" && "text-carbs")}>
          {value}
          {unit && <span className="font-sans text-[13px] font-medium tracking-normal text-muted">{` ${unit}`}</span>}
        </div>
        {sub && <div className={cx("mt-1.5 truncate text-[12px]", subGood ? "font-medium text-carbs" : "text-faint")}>{sub}</div>}
      </Link>
    </Reveal>
  );
}
