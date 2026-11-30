"use client";

// Small motion helpers. Everything respects "reduce motion".
import { motion, useReducedMotion } from "framer-motion";
import { useSyncExternalStore, type ReactNode } from "react";

// Uneven on purpose: an even stagger reads as mechanical.
const STAGGER = [0, 0.05, 0.09, 0.12];

const never = () => () => {};
/**
 * False while React is bringing server-sent HTML to life, true when a
 * component is created in the browser (opening a screen from inside the app).
 * React answers with the server value during hydration, whatever order the
 * parts of the page wake up in.
 */
const useCreatedInBrowser = () => useSyncExternalStore(never, () => true, () => false);

/**
 * Card entrance: a short rise and fade, staggered by position in the row.
 *
 * On a first load the cards are simply there. The server sends them fully
 * visible, because an entrance that starts at opacity 0 leaves a blank gap
 * until the JavaScript arrives, and on a slow phone that can be many seconds.
 * The entrance plays when a screen is opened from inside the app, where the
 * code is already running.
 */
export function Reveal({ index = 0, className, children }: { index?: number; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  const fresh = useCreatedInBrowser();
  return (
    <motion.div
      className={className}
      initial={fresh && !reduce ? { opacity: 0, y: 8, scale: 0.97 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.26, delay: STAGGER[Math.min(index, STAGGER.length - 1)], ease: [0.23, 1, 0.32, 1] }}
    >
      {children}
    </motion.div>
  );
}
