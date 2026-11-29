"use client";

// Small motion helpers. Everything respects "reduce motion".
import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

/** Card entrance: a short rise and fade, staggered by position in the row. */
export function Reveal({ index = 0, className, children }: { index?: number; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay: 0.05 + index * 0.06, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
