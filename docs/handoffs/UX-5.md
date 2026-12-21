# Handoff: UX-5, the new Today page

> Done on 2026-12-22. Kept for reference; the next handoff is UX-6.md.

Written 2026-12-22 after Phase 1 (UX-1 to UX-4). Use the job-handoff skill when the job is done.

## Status

- UX-1 to UX-4 are done and checked. See docs/TASKS.md for what changed and the test counts.
- Local `main` holds merge commit `c1a44de` (the old RV-9 branch). It is **not pushed**.
- Everything else from Phase 1 is **not committed** unless the user has since said yes. Check `git status` first.
- The untracked `.claude/skills/*` folders stay local. The user said "Keep local".
- The phone app was type-checked, linted and unit-tested, but not opened on an emulator.

## Next job

UX-5: make Today answer "what do I do now?" (report issues U1, U2, U9, U10, U22, U24).

1. Four blocks: calories left (macros in one line), today's meals with **Add food**, today's workout or rest day, and one "next step" slot.
2. The next-step slot shows one thing: a setup step, a ready check-in in plain words ("Your weight has been steady for 3 weeks. Want to try 1,900 kcal?" with Yes and Not now), or nothing.
3. A new account sees only the setup steps until a target and training plan exist.
4. Move burned calories, steps and sleep, and other activity to the end of Progress (UX-12 arranges them). Drop the 7-day card and Quick actions. Link Week from the day heading.
5. The whole meal row ticks the meal.

Done when, on a 390 px phone with a normal day of data: Today is at most 1.5 screens (it was 4.7), has one primary button, and Add food shows without scrolling; everything moved is within two taps.

This plan is not approved yet. Send it as 3–5 lines and ask first.

## Decisions by the user

- "same everyday": one calorie target every day. Done in UX-3.
- "Add them": the plateau fixes. Done in UX-4, except the plain message (this job) and stuck lifts (UX-13).
- Still open: letting people add their own foods. Advice so far: add common foods first (UX-8).

## Files and facts that matter

- Report with evidence and acceptance checks: https://claude.ai/artifact/R124GbsBHnxraMenPFzapH (private to the user; read it with the artifacts read tool).
- `src/components/dashboard-view.tsx`, `src/lib/dashboard-data.ts`, `setup-card.tsx`, `src/lib/setup-steps.ts`, `weekly-review-card.tsx`, `check-in-card.tsx`, `progress-view.tsx`, `mobile/src/app/(tabs)/today.tsx`.
- e2e tests for steps, sleep, burned calories and other activity open Today, so they move with the cards.
- e2e tests share one user, and earlier tests change that user's target. Read it with `savedTarget()`.
- A web form that calls a server action needs `.catch(notSent)` (src/lib/not-sent.ts), or it freezes offline.
- `npm run build` only with the dev server stopped. Local Supabase needs Docker Desktop. Never `supabase db reset`. Throwaway users only.
- Some files use CRLF.

## Model and effort

Opus 5.5, medium: a multi-file layout job that needs design judgment, with no database change.

## First steps

Read `CLAUDE.md`, this file, the UX section of `docs/TASKS.md`, and the 2026-12-22 note in `docs/PLAN.md`.

## Do not

- Do not push to `main` without asking: Vercel may redeploy the live site.
- Do not restyle: keep the colours, type and cards.
- Do not bring back rest-day calories.
