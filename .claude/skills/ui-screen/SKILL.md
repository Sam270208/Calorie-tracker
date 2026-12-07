---
name: ui-screen
description: Build a new Ember screen or change an existing one so it matches Ember's dark, amber-accented look. Use for any page, card or component work in src/app or src/components.
---

# UI screen

1. **Wireframe first.** For a new screen, draw a rough plain-text wireframe (boxes, labels, what each number means) and wait for Sam's OK before writing code.
2. Reuse what exists: `src/components/ui.tsx`, `motion.tsx`, `charts.tsx`, `PageSkeleton.tsx`, and the dashboard cards in `src/components/dashboard/`.
3. Colours, radius and fonts come from the tokens in `src/app/globals.css` (`--color-accent` amber, `--color-surface` cards, `--radius-card`). No new hex values.
4. Any score or number Ember computes explains itself on screen, as Readiness does: show the parts and the reason.
5. Each route under `src/app/(app)/` has a `loading.tsx`. Add one for a new route.
6. Check it at phone width (about 390 px) and desktop. Sam uses it on an iPhone.
7. Run `/pre-pr-checks`, then add the "After launch" note.
