# Handoff: UX-6, the Food page and names

> Done on 2026-12-22. Kept for reference; the next handoff is UX-7.md.

Written 2026-12-22 after UX-5. Use the job-handoff skill when the job is done.

## Status

- UX-1 to UX-5 are done and checked. See docs/TASKS.md for what changed and the test counts.
- Local `main` holds merge commit `c1a44de`. It is **not pushed**.
- Everything else from UX-1 to UX-5 is **not committed** unless the user has since said yes. Check `git status` first and never discard those changes.
- The untracked `.claude/skills/*` folders stay local. The user said "Keep local".
- The phone app was looked at in a 390 px browser, not on a device or emulator.

## Next job

UX-6: Food with one main button, and the menu's names everywhere (report issues U6, U7, rest of U22).

1. Food shows one main button, **Add food**, like Today.
2. The "Plan" tab becomes **Upcoming**, and Plan meals moves inside it. Browse foods and Food settings go into a small, quiet menu or links.
3. Pages, links and messages use the five menu names: Today, Food, Train, Progress, Me. Old names still on screen: "Back to Meals", "Back to Workouts", "Back to Dashboard", "on your Dashboard", "in Profile", "Profile and targets".
4. On the Food page, the meal's name ticks the meal, and Edit, Delete and Copy get a 44 px tap area.
5. Same changes on the phone app.

This plan is not approved yet. Send it as 3–5 lines and ask first.

## Decisions by the user

- "same everyday": one calorie target every day.
- UX-5 plan approved: "Not now" lasts 7 days on that device, and someone who already logs meals keeps the full Today page without a training plan.
- Still open: letting people add their own foods. Advice so far: add common foods first (UX-8).

## Files and facts that matter

- Report with evidence: https://claude.ai/artifact/R124GbsBHnxraMenPFzapH (private to the user; read it with the artifacts read tool).
- `src/components/meal-days-view.tsx`, `src/app/meals/page.tsx`, `src/app/meals/plan/page.tsx`, `mobile/src/app/(tabs)/food.tsx`.
- `MealEatenToggle` (web and phone) makes the whole row the tap target when it gets children.
- URLs stay as they are (`/dashboard`, `/meals`, `/workouts`, `/profile`). Only words change.
- The landing page previews and `src/lib/landing-content.ts` also say "Profile and targets".
- e2e tests share one user, and earlier tests change that user's target. Read it with `savedTarget()`.
- A web form that calls a server action needs `.catch(...)`, or it freezes offline (src/lib/not-sent.ts).
- `npm run build` only with the dev server stopped. Local Supabase needs Docker Desktop. Never `supabase db reset`. Throwaway users only.
- The full e2e suite takes about 4 minutes: run it in the background. Python is not installed. The default `node` is older than 22.
- Some files use CRLF.

## Model and effort

Opus 5.5, medium: a multi-file layout and wording job on web and phone, with no database change.

## First steps

Read `CLAUDE.md`, this file, the UX section of `docs/TASKS.md`, and the 2026-12-22 note in `docs/PLAN.md`.

## Do not

- Do not push to `main` without asking: Vercel may redeploy the live site.
- Do not restyle: keep the colours, type and cards.
- Do not reshape the meal form itself. That is UX-7.
