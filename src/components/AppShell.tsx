"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { Suspense, use, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronLeft, Dumbbell, HeartPulse, LayoutDashboard, Menu, Moon, PanelLeft, Plus, Scale, Search, UtensilsCrossed, X } from "lucide-react";
import { Logo } from "./Logo";
import { NAV } from "./nav";
import { Sheet } from "./client";
import { WeightInput } from "./food/WeightInput";
import { useHealthSync } from "./wearables/HealthSyncButton";
import { cx } from "./ui";
import { today } from "@/lib/dates";

export type SidebarData = {
  name: string;
  goal: string;
  week: { key: string; label: string; sub: string; href: string; done: boolean }[];
  recovery: { sleep: string | null; hrv: string | null; when: string } | null;
  /** The Apple Health Shortcut is set up, so it can be run from here. */
  healthSync: boolean;
};

// The sidebar details arrive after the first paint, so the navigation never waits for them.
type SidebarPromise = Promise<SidebarData | null>;
const EMPTY: SidebarData = { name: "", goal: "", week: [], recovery: null, healthSync: false };

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

// Phone tab bar: two screens either side of the + button, then the full menu.
const TABS_LEFT = [
  { href: "/", label: "Today", icon: LayoutDashboard },
  { href: "/food", label: "Food", icon: UtensilsCrossed },
];
const TABS_RIGHT = [{ href: "/workouts", label: "Train", icon: Dumbbell }];
const TABS = [...TABS_LEFT, ...TABS_RIGHT];

// What the + button offers. "weigh" opens a sheet in place; the rest go to the screen that logs it.
const QUICK = [
  { id: "sleep", label: "Log sleep", icon: Moon, href: "/devices?log=sleep#by-hand", tint: "125 122 255" },
  { id: "workout", label: "Log workout", icon: Dumbbell, href: "/workouts", tint: "48 209 88" },
  { id: "weigh", label: "Weigh in", icon: Scale, href: null, tint: "100 210 255" },
  { id: "food", label: "Log food", icon: UtensilsCrossed, href: "/food", tint: "255 159 10" },
] as const;

// Screens with their own bottom action bar run without the tab bar.
const FOCUS = /^\/(workouts|programs)\/\d+/;

function SidebarPanel({
  data,
  expanded,
  onToggle,
  onNavigate,
  mobile,
}: {
  data: SidebarPromise;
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
  // The dashboard already shows the training week and last night's recovery,
  // so the sidebar leaves them out there rather than repeating them.
  const onDashboard = pathname === "/";

  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-[26px] text-[15px]">
      {/* Brand + toggle */}
      <div className={cx("flex items-center gap-3 px-4 pb-3 pt-4", !expanded && "flex-col px-0")}>
        <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-3 rounded-xl" aria-label="Ember home">
          <Logo size={36} />
          {expanded && <span className="truncate text-[17px] font-bold tracking-[-0.02em]">Ember</span>}
        </Link>
        <button
          type="button"
          onClick={onToggle}
          aria-label={mobile ? "Close menu" : expanded ? "Collapse sidebar" : "Expand sidebar"}
          aria-expanded={expanded}
          aria-controls="sidebar-nav"
          className={cx("grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-white/8 hover:text-fg", expanded && "ml-auto")}
        >
          {mobile ? <X size={19} /> : <PanelLeft size={19} />}
        </button>
      </div>

      {/* Search */}
      <div className="px-3">
        {expanded ? (
          <label className="flex h-10 items-center gap-2.5 rounded-xl bg-white/6 px-3 text-muted transition focus-within:bg-white/10 focus-within:ring-1 focus-within:ring-accent/60 hover:bg-white/9">
            <Search size={16} aria-hidden />
            <span className="sr-only">Search navigation</span>
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full bg-transparent text-[15px] text-fg placeholder:text-faint focus:outline-none"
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
            className="mx-auto grid h-11 w-11 place-items-center rounded-xl text-muted transition hover:bg-white/8 hover:text-fg"
          >
            <Search size={19} />
          </button>
        )}
      </div>

      <div className="scroll-thin mt-3 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3">
        <nav id="sidebar-nav" aria-label="Main">
          <ul className="space-y-0.5">
            {items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    prefetch
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={expanded ? undefined : item.label}
                    className={cx(
                      "flex h-11 items-center gap-3 rounded-full transition-colors",
                      expanded ? "px-3.5" : "mx-auto w-11 justify-center",
                      active ? "nav-active font-semibold" : "font-medium text-muted hover:bg-white/7 hover:text-fg",
                    )}
                  >
                    <Icon size={19} strokeWidth={active ? 2.2 : 1.9} aria-hidden className="shrink-0" />
                    {expanded ? <span className="truncate">{item.label}</span> : <span className="sr-only">{item.label}</span>}
                  </Link>
                </li>
              );
            })}
            {items.length === 0 && <li className="px-3.5 py-2 text-[13px] text-faint">Nothing matches “{query}”</li>}
          </ul>
        </nav>

        {expanded && !onDashboard && (
          <>
            <h2 className="mb-1 mt-6 px-3.5 text-[12px] font-semibold text-faint">This week</h2>
            <Suspense fallback={<Placeholder className="mx-3.5 mt-2 h-24" />}>
              <WeekList data={data} onNavigate={onNavigate} />
            </Suspense>
          </>
        )}
      </div>

      {/* Recovery card */}
      {onDashboard ? null : expanded ? (
        <Suspense fallback={<Placeholder className="mx-3 mb-3 h-[86px]" />}>
          <RecoveryCard data={data} onNavigate={onNavigate} />
        </Suspense>
      ) : (
        <Link href="/devices" title="Recovery" className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-xl text-sleep transition hover:bg-white/8">
          <Moon size={19} />
          <span className="sr-only">Recovery</span>
        </Link>
      )}

      {/* Profile */}
      <Suspense fallback={<div className="h-[61px] border-t border-white/7" />}>
        <Profile data={data} expanded={expanded} onNavigate={onNavigate} />
      </Suspense>
    </div>
  );
}

const Placeholder = ({ className }: { className?: string }) => <div aria-hidden className={cx("rounded-2xl bg-white/5 motion-safe:animate-pulse", className)} />;

function WeekList({ data: promise, onNavigate }: { data: SidebarPromise; onNavigate?: () => void }) {
  const data = use(promise) ?? EMPTY;
  return (
    <ul>
      {data.week.length === 0 && (
        <li>
          <Link href="/programs" onClick={onNavigate} className="block rounded-xl px-3.5 py-2 text-[13px] text-muted transition hover:bg-white/7 hover:text-fg">
            No workouts yet. Set up a program
          </Link>
        </li>
      )}
      {data.week.map((w) => (
        <li key={w.key}>
          <Link href={w.href} onClick={onNavigate} className="flex items-center gap-3 rounded-xl px-3.5 py-1.5 transition hover:bg-white/7">
            <span
              className={cx(
                "grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full",
                w.done ? "bg-accent text-[#1c1100]" : "border-[1.5px] border-white/22",
              )}
            >
              {w.done && <Check size={11} strokeWidth={3.2} aria-label="Done" />}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-medium">{w.label}</span>
              <span className="block truncate text-[12px] text-faint">{w.sub}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function RecoveryCard({ data: promise, onNavigate }: { data: SidebarPromise; onNavigate?: () => void }) {
  const data = use(promise) ?? EMPTY;
  return (
    <Link href="/devices" onClick={onNavigate} className="mx-3 mb-3 block rounded-2xl bg-white/6 p-3.5 transition hover:bg-white/9">
      {data.recovery ? (
        <>
          <div className="mb-2.5 text-[12px] font-semibold text-faint">{`Recovery · ${data.recovery.when}`}</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-sleep">
                <Moon size={13} aria-hidden /> Sleep
              </div>
              <div className="num mt-0.5 text-[17px] font-semibold">{data.recovery.sleep ?? "–"}</div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-heart">
                <HeartPulse size={13} aria-hidden /> HRV
              </div>
              <div className="num mt-0.5 text-[17px] font-semibold">{data.recovery.hrv ?? "–"}</div>
            </div>
          </div>
        </>
      ) : (
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sleep/18 text-sleep">
            <Moon size={17} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold">Connect a device</div>
            <div className="truncate text-[12px] text-faint">Sleep and HRV show up here</div>
          </div>
        </div>
      )}
    </Link>
  );
}

function Profile({ data: promise, expanded, onNavigate }: { data: SidebarPromise; expanded: boolean; onNavigate?: () => void }) {
  const data = use(promise) ?? EMPTY;
  const initials = (data.name || "Me")
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <Link
    href="/settings"
    onClick={onNavigate}
    className={cx("flex items-center gap-3 border-t border-white/7 px-4 py-3 transition hover:bg-white/5", !expanded && "justify-center px-0")}
    title={expanded ? undefined : data.name || "Profile"}
  >
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/12 text-[13px] font-semibold">{initials}</span>
    {expanded && (
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold">{data.name || "Set up your profile"}</span>
        <span className="block truncate text-[12px] text-faint">{data.goal}</span>
      </span>
    )}
  </Link>
  );
}

/** "Sync from Health" in the + menu: only on an iPhone, and only once the Shortcut is set up. */
function HealthQuickAction({ data: promise, reduce, onRun }: { data: SidebarPromise; reduce: boolean; onRun: () => void }) {
  const data = use(promise) ?? EMPTY;
  const { available, run } = useHealthSync();
  if (!data.healthSync || !available) return null;
  return (
    <motion.li
      variants={reduce ? { open: { opacity: 1 }, closed: { opacity: 0 } } : { open: { opacity: 1, y: 0, scale: 1 }, closed: { opacity: 0, y: 28, scale: 0.9 } }}
      transition={{ type: "spring", stiffness: 520, damping: 34 }}
      style={{ transformOrigin: "50% 100%" }}
    >
      <button
        type="button"
        className="glass flex h-14 w-full items-center gap-3 rounded-full pl-2.5 pr-5 text-left active:scale-[0.98]"
        onClick={() => {
          onRun();
          run();
        }}
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: "rgb(255 100 130 / 0.2)", color: "rgb(255 100 130)" }}>
          <HeartPulse size={18} aria-hidden />
        </span>
        <span className="text-[16px] font-semibold">Sync from Health</span>
      </button>
    </motion.li>
  );
}

function TabLink({ tab, active, onClick }: { tab: (typeof TABS)[number]; active: boolean; onClick: () => void }) {
  const Icon = tab.icon;
  return (
    <Link
      href={tab.href}
      prefetch
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cx("flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-semibold transition-colors", active ? "bg-white/10 text-accent-soft" : "text-muted")}
    >
      <Icon size={21} strokeWidth={active ? 2.3 : 1.9} aria-hidden />
      {tab.label}
    </Link>
  );
}

export function AppShell({ data, initialCollapsed, children }: { data: SidebarPromise; initialCollapsed: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const [quick, setQuick] = useState(false);
  const [weighing, setWeighing] = useState(false);
  const reduce = useReducedMotion();
  const pathname = usePathname();
  const focus = FOCUS.test(pathname);
  const tabActive = TABS.some((t) => isActive(pathname, t.href));

  const router = useRouter();

  // Keep every main screen loaded in memory, so opening one is instant.
  // When the data behind one changes, Next tells us and it is fetched again.
  useEffect(() => {
    let active = true;
    const warm = (href: string) => {
      if (active && !document.hidden) router.prefetch(href, { kind: PrefetchKind.FULL, onInvalidate: () => warm(href) });
    };
    const warmAll = () => NAV.forEach((n) => warm(n.href));
    warmAll();

    // Coming back to the app after a while: show fresh numbers, not the ones from earlier.
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60_000) router.refresh();
      else warmAll();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router]);

  // A workout or program saves as I go without redrawing every other screen.
  // On the way out, drop what is held in memory so those screens show the new numbers.
  const wasFocus = useRef(focus);
  useEffect(() => {
    if (wasFocus.current && !focus) router.refresh();
    wasFocus.current = focus;
  }, [focus, router]);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    // Remembered in a cookie so the server renders the right width next time.
    document.cookie = `ember_sidebar=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  };

  useEffect(() => {
    if (!quick) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setQuick(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [quick]);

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
          "fixed bottom-4 left-4 top-4 z-30 hidden transition-[width] duration-[280ms] ease-[var(--ease-drawer)] lg:block",
          collapsed ? "w-[76px]" : "w-[272px]",
        )}
      >
        <SidebarPanel data={data} expanded={!collapsed} onToggle={toggle} />
      </aside>

      {/* Phone, focus screens: slim back bar instead of the tab bar */}
      {focus && (
        <div className="glass sticky top-0 z-20 flex h-12 items-center justify-between rounded-none border-x-0 border-t-0 px-2 pt-[env(safe-area-inset-top)] lg:hidden" style={{ height: "calc(3rem + env(safe-area-inset-top))" }}>
          <Link href={pathname.startsWith("/programs") ? "/programs" : "/workouts"} className="flex h-10 items-center gap-0.5 rounded-full pl-1 pr-3 text-[15px] font-medium text-accent-soft">
            <ChevronLeft size={22} aria-hidden />
            {pathname.startsWith("/programs") ? "Programs" : "Workouts"}
          </Link>
          <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} aria-controls="mobile-drawer" className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-white/8 hover:text-fg">
            <Menu size={21} />
          </button>
        </div>
      )}

      {/* Phone: floating glass tab bar with a + in the middle */}
      {!focus && (
        <>
          <AnimatePresence>
            {quick && (
              <motion.button
                key="scrim"
                type="button"
                aria-label="Close quick actions"
                className="fixed inset-0 z-30 cursor-default bg-black/55 lg:hidden"
                style={{ WebkitBackdropFilter: "blur(6px)", backdropFilter: "blur(6px)" }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setQuick(false)}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {quick && (
              <motion.ul
                key="quick"
                id="quick-actions"
                aria-label="Quick actions"
                className="fixed inset-x-0 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+5.25rem)] z-40 mx-auto flex w-[min(17rem,calc(100vw-3rem))] flex-col gap-2 lg:hidden"
                initial="closed"
                animate="open"
                exit="closed"
                variants={{ open: { transition: { staggerChildren: 0.045, staggerDirection: -1 } }, closed: { transition: { staggerChildren: 0.025 } } }}
              >
                <Suspense fallback={null}>
                  <HealthQuickAction data={data} reduce={Boolean(reduce)} onRun={() => setQuick(false)} />
                </Suspense>
                {QUICK.map((q) => {
                  const Icon = q.icon;
                  const inner = (
                    <>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: `rgb(${q.tint} / 0.2)`, color: `rgb(${q.tint})` }}>
                        <Icon size={18} aria-hidden />
                      </span>
                      <span className="text-[16px] font-semibold">{q.label}</span>
                    </>
                  );
                  const cls = "glass flex h-14 w-full items-center gap-3 rounded-full pl-2.5 pr-5 text-left active:scale-[0.98]";
                  return (
                    <motion.li
                      key={q.id}
                      variants={reduce ? { open: { opacity: 1 }, closed: { opacity: 0 } } : { open: { opacity: 1, y: 0, scale: 1 }, closed: { opacity: 0, y: 28, scale: 0.9 } }}
                      transition={{ type: "spring", stiffness: 520, damping: 34 }}
                      style={{ transformOrigin: "50% 100%" }}
                    >
                      {q.href ? (
                        <Link href={q.href} prefetch onClick={() => setQuick(false)} className={cls}>
                          {inner}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className={cls}
                          onClick={() => {
                            setQuick(false);
                            setWeighing(true);
                          }}
                        >
                          {inner}
                        </button>
                      )}
                    </motion.li>
                  );
                })}
              </motion.ul>
            )}
          </AnimatePresence>

          {/* A shelf of page colour under the bar: content fades out before it reaches the bar, so nothing reads through it. */}
          <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[calc(7rem+env(safe-area-inset-bottom))] bg-linear-to-t from-ink from-45% via-ink/90 via-70% to-transparent lg:hidden" />
          <nav
            aria-label="Primary"
            className="glass-solid fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto grid h-16 max-w-md grid-cols-5 items-center rounded-full px-1.5 lg:hidden"
          >
            {TABS_LEFT.map((t) => (
              <TabLink key={t.href} tab={t} active={!quick && isActive(pathname, t.href)} onClick={() => setQuick(false)} />
            ))}
            <div className="grid place-items-center">
              <motion.button
                type="button"
                onClick={() => setQuick((q) => !q)}
                aria-label={quick ? "Close quick actions" : "Quick actions"}
                aria-expanded={quick}
                aria-controls="quick-actions"
                whileTap={reduce ? undefined : { scale: 0.9 }}
                className="grid h-[52px] w-[52px] place-items-center rounded-full bg-accent text-[#1c1100] shadow-[0_6px_20px_-4px_rgb(255_159_10/0.7)]"
              >
                <motion.span animate={{ rotate: quick ? 45 : 0 }} transition={{ type: "spring", stiffness: 420, damping: 24 }} className="grid place-items-center">
                  <Plus size={26} strokeWidth={2.6} aria-hidden />
                </motion.span>
              </motion.button>
            </div>
            {TABS_RIGHT.map((t) => (
              <TabLink key={t.href} tab={t} active={!quick && isActive(pathname, t.href)} onClick={() => setQuick(false)} />
            ))}
            <button
              type="button"
              onClick={() => {
                setQuick(false);
                setDrawer(true);
              }}
              aria-label="Open menu"
              aria-expanded={drawer}
              aria-controls="mobile-drawer"
              className={cx(
                "flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-semibold transition-colors",
                !tabActive && !quick ? "bg-white/10 text-accent-soft" : "text-muted",
              )}
            >
              <Menu size={21} strokeWidth={!tabActive ? 2.3 : 1.9} aria-hidden />
              More
            </button>
          </nav>

          <Sheet open={weighing} onClose={() => setWeighing(false)} title="Weigh in">
            {/* Only mounted while open, so the date is today's each time. */}
            {weighing && <WeightInput date={today()} weight={null} bare onSaved={() => setTimeout(() => setWeighing(false), 700)} />}
          </Sheet>
        </>
      )}

      {/* Phone: overlay drawer with the full navigation */}
      <div
        className={cx("fixed inset-0 z-40 bg-black/60 backdrop-blur-[3px] transition-opacity duration-200 ease-out lg:hidden", drawer ? "opacity-100" : "pointer-events-none opacity-0")}
        onClick={() => setDrawer(false)}
        aria-hidden
      />
      <aside
        id="mobile-drawer"
        aria-hidden={!drawer}
        inert={!drawer}
        className={cx(
          "fixed bottom-2 left-2 top-2 z-50 w-[min(300px,calc(100vw-3.5rem))] pt-[env(safe-area-inset-top)] transition-transform duration-300 ease-[var(--ease-drawer)] lg:hidden",
          drawer ? "translate-x-0" : "-translate-x-[110%]",
        )}
      >
        <SidebarPanel data={data} expanded mobile onToggle={() => setDrawer(false)} onNavigate={() => setDrawer(false)} />
      </aside>

      <main
        className={cx(
          "px-4 transition-[padding] duration-[280ms] ease-[var(--ease-drawer)] sm:px-6 lg:pb-12 lg:pr-8 lg:pt-10",
          focus ? "pb-28 pt-4" : "pb-[calc(8rem+env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]",
          collapsed ? "lg:pl-[calc(76px+3rem)]" : "lg:pl-[calc(272px+3rem)]",
        )}
      >
        <div className="mx-auto max-w-[1040px]">
          {children}
          {!focus && (
            <footer className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-5 text-[13px] text-muted">
              <span className="flex items-center gap-2 font-semibold text-fg">
                <Logo size={20} /> Ember
              </span>
              <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1">
                <Link href="/devices" className="hover:text-fg">
                  Devices and sync
                </Link>
                <Link href="/settings" className="hover:text-fg">
                  Settings
                </Link>
                <a href="/api/export?format=json" className="hover:text-fg">
                  Download my data
                </a>
              </nav>
            </footer>
          )}
        </div>
      </main>
    </div>
  );
}
