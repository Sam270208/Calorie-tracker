# Ember memory: learned preferences and decisions

Loaded automatically through `@MEMORY.md` in CLAUDE.md. Add a dated line when Sam makes a new decision; correct a line when one changes. Facts only, no guesses.

## Targets
- Sam's calorie target is **1,700 kcal/day**. It is data, not code: it lives in the `WeeklyTarget` table (calories, protein, carbs, fat per week). Never hard-code 1,700 in the app.

## Readiness explains itself (decided)
- The Readiness score always shows *why*: its parts (sleep vs 8 h, HRV vs Sam's own 28-day baseline, resting HR vs 28-day baseline) and the reasons behind today's level. No black-box score. Code: `src/lib/wearables/readiness.ts`, `src/lib/readiness-check.ts`, `src/components/dashboard/MorningCheck.tsx`.
- It is rule-based and transparent, with no Claude call, so it's instant and free. Keep it that way.
- Colours stay calm on purpose: a low day is advice, not an alarm.

## Look and feel
- Dark theme, amber accent (`--color-accent: #ff9f0a`), Apple-style system fonts. Use the tokens in `src/app/globals.css`; don't add one-off hex colours.
- Macro colours: protein `--color-protein`, carbs `--color-carbs`, fat `--color-fat`.

## How Sam likes to work
- Single-user app: no multi-user auth, sign-up or billing flows.
- Claude features stay optional. The app must work fully without `ANTHROPIC_API_KEY`. Use `AI_MOCK=1` when developing.
- One system at a time. Show what changed and what it costs, then wait for "next".
- Use `/clear` between unrelated jobs, not `/compact`.
