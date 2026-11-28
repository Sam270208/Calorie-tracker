"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronsLeft, ChevronsRight, HeartPulse, Menu, Moon, Search, X } from "lucide-react";
import { Logo } from "./Logo";
import { NAV } from "./nav";
import { cx } from "./ui";

export type SidebarData = {
  name: string;
  goal: string;
  week: { key: string; label: string; sub: string; href: string; done: boolean }[];
  recovery: { sleep: string | null; hrv: string | null; when: string } | null;
};

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

function SidebarPanel({
  data,
  expanded,
  onToggle,
  onNavigate,
  mobile,
}: {
  data: SidebarData;
  expanded: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
  mobile?: boolean;
}) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const q = query.trim().toLowerCase();
  const items = q ? NAV.filter((n) => (n.label + " " + n.keywords).toLowerCase().includes(q)) : NAV;
  const initials = (data.name || "Me")
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-[28px] text-sm">
      {/* Brand + toggle */}
      <div className={cx("flex items-center gap-3 p-4", !expanded && "flex-col")}>
        <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-3" aria-label="Ember home">
          <Logo size={40} />
          {expanded && (
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold leading-tight">Ember</span>
              <span className="block truncate text-xs text-muted">Fuel &amp; training</span>
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={onToggle}
          aria-label={mobile ? "Close menu" : expanded ? "Collapse sidebar" : "Expand sidebar"}
          aria-expanded={expanded}
          aria-controls="sidebar-nav"
          className={cx("rounded-xl p-2 text-muted transition hover:bg-white/10 hover:text-fg", expanded && "ml-auto")}
        >
          {mobile ? <X size={20} /> : expanded ? <ChevronsLeft size={20} /> : <ChevronsRight size={20} />}
        </button>
      </div>

      {/* Search */}
      <div className="px-3">
        {expanded ? (
          <label className="flex items-center gap-2 rounded-xl border border-line bg-white/5 px-3 py-2 text-muted transition focus-within:border-accent/50 hover:border-white/20">
            <Search size={16} aria-hidden />
            <span className="sr-only">Search navigation</span>
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full bg-transparent text-sm text-fg placeholder:text-faint focus:outline-none"
            />
          </label>
        ) : (
          <button
            type="button"
            onClick={() => {
              onToggle();
              setTimeout(() => searchRef.current?.focus(), 320);
            }}
            aria-label="Search navigation"
            title="Search"
            className="mx-auto grid h-11 w-11 place-items-center rounded-xl text-muted transition hover:bg-white/10 hover:text-fg"
          >
            <Search size={18} />
          </button>
        )}
      </div>

      <div className="scroll-thin mt-3 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-2">
        <nav id="sidebar-nav" aria-label="Main">
          <ul className="space-y-1">
            {items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={expanded ? undefined : item.label}
                    className={cx(
                      "flex h-11 items-center gap-3 rounded-xl transition",
                      expanded ? "px-3" : "mx-auto w-11 justify-center",
                      active ? "nav-active font-medium" : "text-muted hover:bg-white/8 hover:text-fg",
                    )}
                  >
                    <Icon size={19} aria-hidden className="shrink-0" />
                    {expanded ? <span className="truncate">{item.label}</span> : <span className="sr-only">{item.label}</span>}
                  </Link>
                </li>
              );
            })}
            {items.length === 0 && <li className="px-3 py-2 text-faint">Nothing matches “{query}”</li>}
          </ul>
        </nav>

        {expanded && (
          <>
            <h2 className="mb-1.5 mt-5 px-3 text-[11px] font-semibold uppercase tracking-wider text-faint">This week</h2>
            <ul className="space-y-0.5">
              {data.week.length === 0 && (
                <li>
                  <Link href="/programs" onClick={onNavigate} className="block rounded-xl px-3 py-2 text-muted transition hover:bg-white/8 hover:text-fg">
                    No workouts yet. Set up a program
                  </Link>
                </li>
              )}
              {data.week.map((w) => (
                <li key={w.key}>
                  <Link href={w.href} onClick={onNavigate} className="flex items-center gap-3 rounded-xl px-3 py-2 text-muted transition hover:bg-white/8 hover:text-fg">
                    <span
                      className={cx(
                        "grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                        w.done ? "border-accent/60 bg-accent/20 text-accent-soft" : "border-white/20",
                      )}
                    >
                      {w.done && <Check size={12} aria-label="Done" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-fg/90">{w.label}</span>
                      <span className="block truncate text-xs text-faint">{w.sub}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {/* Recovery card */}
      {expanded ? (
        <Link href="/devices" onClick={onNavigate} className="mx-3 mb-2 block rounded-2xl border border-line bg-white/5 p-3 transition hover:bg-white/9">
          {data.recovery ? (
            <>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">Recovery · {data.recovery.when}</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-2">
                  <Moon size={16} className="text-indigo-200" aria-hidden />
                  <div>
                    <div className="font-semibold tabular-nums">{data.recovery.sleep ?? "–"}</div>
                    <div className="text-xs text-faint">Sleep</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <HeartPulse size={16} className="text-rose-200" aria-hidden />
                  <div>
                    <div className="font-semibold tabular-nums">{data.recovery.hrv ?? "–"}</div>
                    <div className="text-xs text-faint">HRV</div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/8 text-muted">
                <Moon size={17} aria-hidden />
              </span>
              <div>
                <div className="font-medium">Connect a device</div>
                <div className="text-xs text-faint">Sleep and HRV show up here</div>
              </div>
            </div>
          )}
        </Link>
      ) : (
        <Link href="/devices" title="Recovery" className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-xl text-muted transition hover:bg-white/10 hover:text-fg">
          <Moon size={18} />
          <span className="sr-only">Recovery</span>
        </Link>
      )}

      {/* Profile */}
      <Link
        href="/settings"
        onClick={onNavigate}
        className={cx("flex items-center gap-3 border-t border-line p-3 transition hover:bg-white/6", !expanded && "justify-center")}
        title={expanded ? undefined : data.name || "Profile"}
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-400/60 to-sky-300/40 text-sm font-semibold">{initials}</span>
        {expanded && (
          <span className="min-w-0">
            <span className="block truncate font-medium">{data.name || "Set up your profile"}</span>
            <span className="block truncate text-xs text-muted">{data.goal}</span>
          </span>
        )}
      </Link>
    </div>
  );
}

export function AppShell({ data, initialCollapsed, children }: { data: SidebarData; initialCollapsed: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  const current = NAV.find((n) => isActive(pathname, n.href));

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    // Remembered in a cookie so the server renders the right width next time.
    document.cookie = `ember_sidebar=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  };

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawer]);

  return (
    <div className="min-h-dvh">
      {/* Desktop: floating glass panel */}
      <aside
        className={cx(
          "fixed bottom-4 left-4 top-4 z-30 hidden transition-[width] duration-300 ease-in-out lg:block",
          collapsed ? "w-[76px]" : "w-[272px]",
        )}
      >
        <SidebarPanel data={data} expanded={!collapsed} onToggle={toggle} />
      </aside>

      {/* Mobile: top bar + overlay drawer */}
      <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-ink/70 px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur-xl lg:hidden">
        <button
          type="button"
          onClick={() => setDrawer(true)}
          aria-label="Open menu"
          aria-expanded={drawer}
          aria-controls="mobile-drawer"
          className="rounded-xl p-2 text-muted hover:bg-white/10 hover:text-fg"
        >
          <Menu size={22} />
        </button>
        <Logo size={28} />
        <span className="font-semibold">{current?.label ?? "Ember"}</span>
      </div>
      <div
        className={cx("fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300 lg:hidden", drawer ? "opacity-100" : "pointer-events-none opacity-0")}
        onClick={() => setDrawer(false)}
        aria-hidden
      />
      <aside
        id="mobile-drawer"
        aria-hidden={!drawer}
        inert={!drawer}
        className={cx(
          "fixed bottom-2 left-2 top-2 z-50 w-[min(300px,calc(100vw-3rem))] transition-transform duration-300 ease-in-out lg:hidden",
          drawer ? "translate-x-0" : "-translate-x-[110%]",
        )}
      >
        <SidebarPanel data={data} expanded mobile onToggle={() => setDrawer(false)} onNavigate={() => setDrawer(false)} />
      </aside>

      <main
        className={cx(
          "px-3 pb-24 pt-4 transition-[padding] duration-300 ease-in-out sm:px-5 lg:pb-10 lg:pr-6 lg:pt-6",
          collapsed ? "lg:pl-[calc(76px+2.5rem)]" : "lg:pl-[calc(272px+2.5rem)]",
        )}
      >
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
