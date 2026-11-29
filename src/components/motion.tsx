"use client";

// Small motion helpers. Everything respects "reduce motion".
import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

// Uneven on purpose: an even stagger reads as mechanical.
const STAGGER = [0, 0.05, 0.09, 0.12];

/** Card entrance: a short rise and fade, staggered by position in the row. */
export function Reveal({ index = 0, className, children }: { index?: number; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 8, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.26, delay: STAGGER[Math.min(index, STAGGER.length - 1)], ease: [0.23, 1, 0.32, 1] }}
    >
      {children}
    </motion.div>
  );
}
