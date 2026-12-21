# Handoff: UX-7, adding food quickly

Written 2026-12-22 after UX-6. Use the job-handoff skill when the job is done.

## Status

- UX-1 to UX-6 are done and checked. See docs/TASKS.md for what changed and the test counts.
- Local `main` holds merge commit `c1a44de`. It is **not pushed**.
- Everything else from UX-1 to UX-6 is **not committed** unless the user has since said yes. Check `git status` first and never discard those changes.
- The untracked `.claude/skills/*` folders stay local. The user said "Keep local".
- The phone app was looked at in a 390 px browser, not on a device or emulator.

## Next job

UX-7: one food search with defaults, a meal draft, and tappable suggestions (report issues U8, U13, T6). Read those three issues in the report first.

This plan is not written or approved yet. Send it as 3-5 lines and ask first.

## Decisions by the user

- "same everyday": one calorie target every day.
- UX-6 plan approved: Add food is Food's only main button, and Plan meals sits under Upcoming.
- Still open: letting people add their own foods. Advice so far: add common foods first (UX-8).

## Files and facts that matter

- Report with evidence: https://claude.ai/artifact/R124GbsBHnxraMenPFzapH (private to the user; read it with the artifacts read tool).
- `src/components/meal-builder.tsx`, `src/components/suggestions-panel.tsx`, `src/components/food-autocomplete.tsx`, `mobile/src/features/meal-builder.tsx`.
- The page behind Add food is still titled "New meal" on web and phone. Decide the title as part of this job.
- Screen words use Today, Food, Train, Progress, Me. Addresses stay `/dashboard`, `/meals`, `/workouts`, `/profile`.
- Phone: `TextLink` has a `tall` option for a 44 px tap area.
- The workout form already keeps a draft in the browser (`rvfit-workout-drafts`). Look there before writing a new one.
- A web form that calls a server action needs `.catch(...)`, or it freezes offline (src/lib/not-sent.ts).
- e2e: the test "a meal whose reply was lost" fills the date before the form is live, so it can fail on a busy computer. UX-7 changes this form, so fix it then (retry the fill, like `fillDuration`).
- e2e tests share one user, and earlier tests change that user's target. Read it with `savedTarget()`.
- `npm run build` only with the dev server stopped. Local Supabase needs Docker Desktop. Never `supabase db reset`. Throwaway users only.
- Use Node 22 (`%LOCALAPPDATA%/nvm/v22.23.4`); the default `node` is older. Python is not installed. Some files use CRLF.

## Model and effort

Opus 5.5, medium: a multi-file form job on web and phone that needs design judgment, with no database change expected.

## First steps

Read `CLAUDE.md`, this file, the UX section of `docs/TASKS.md`, and the 2026-12-22 note in `docs/PLAN.md`.

## Do not

- Do not push to `main` without asking: Vercel may redeploy the live site.
- Do not restyle: keep the colours, type and cards.
- Do not add new foods. That is UX-8.
