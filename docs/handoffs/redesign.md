# Redesign jobs RD-1 to RD-7: shared brief

Every job session reads this, its own `docs/handoffs/RD-<n>.md`, and `docs/handoffs/autopilot.md` (rules and shared facts).

## How the run works

One new session per job, in order, on local `main`. A coordinator session starts each one. Each job session:

1. Reads its handoff, does only its job, on web and phone, and asks nothing.
2. Runs all checks (see Tools) and fixes failures. It looks at the pictures, not only the numbers.
3. When everything passes: marks the job `[x]` in `docs/TASKS.md` with the usual summary line, updates the top of
   `docs/handoffs/autopilot.md`, writes `docs/handoffs/RD-<n+1>.md` for the next job, and commits it all in one local
   commit named like the earlier ones ("RD-2: ..."). Add files by name.
4. Ends with a short report: what changed, choices with reasons, checks with results, what was not checked.
   It does not start the next session; the coordinator does.

If a check still fails after three tries, do not commit or tick the job. Write what failed in `autopilot.md` and stop.
Commits and task ticks by the job session replace the older "do not commit" rule in `autopilot.md`.

Never add the untracked `.claude/skills` folders: they are the user's.

## What the user said (2026-12-22)

- "make it more addicting to use it because i am planning to release this on public"
- On the Today mockup: "i like how you made a visual its really good"
- "you can decide what is the best for the app ... you can also continue the job without you asking me for permission"

- "always use new session for a new job then provide the new session a handoff job. until all the remaining jobs are finished"

So all of RD-2 to RD-7 is approved. Ask nothing. The choices already made are in `docs/REDESIGN.md` under "Decisions".
That file is the plan.

## Jobs

| Job | Main files (web; phone twin in `mobile/src`) | Done when |
|---|---|---|
| **RD-2** | `src/app/globals.css`, card and text classes across `src/components`; `mobile/src/components/ui.tsx`, `mobile/src/theme` | Reading text is 16 px and side notes 14 px. Only the listed gaps are used. `rounded-xl border border-line bg-card` is gone (5 places in the meal builder, suggestions and workout log). Page titles 28/32 px. Every control outside running text is at least 44 px (Train's Edit, Delete and Swap are about 20 px high today). Pages get no sideways scroll at 360 px. |
| **RD-3** | `dashboard-view.tsx`, `today-summary.tsx`, `meal-days-view.tsx`, `meal-builder.tsx`, `suggestions-panel.tsx`, `src/lib/dashboard-data.ts`, `glossary.ts`, `landing-content.ts` | Today matches "Today mockup" in the plan, without the week strip. Meals show food names. A usual meal is logged with one tap. Fiber follows the plan's five steps. |
| **RD-4** | `src/app/workouts/page.tsx`, `workout-log-form.tsx`, `swap-control.tsx` | Two columns on a computer. No red Delete in the list. The exercise name is a title. Last time's numbers are grey hints and are never saved unless typed or "Use last time" is pressed. |
| **RD-5** | `progress-view.tsx`, `week-view.tsx`, `setup-card.tsx` | Progress is under 3 phone screens with one main button. Chart text is at least 12 px on a phone and the last label is clear of the line. The calorie bars show the target. Week is seven slim rows. Setup ends with "Your plan is ready". |
| **RD-6** | New migration, `foods` reads, `food-autocomplete.tsx`, Add food | A user adds a food by name, calories and macros, and uses it in meals. Others can never see it (database tests). Suggestions and the planner never pick it. Account deletion removes it. |
| **RD-7** | Workout save flow, `meal-eaten-toggle.tsx`, Today, a new shared file in `src/lib` | Finish screen, tick feedback, week strip and Monday recap, as in "Making people come back". No streaks, scores, badges, notifications, praise for eating less, or red for going over. |

## Watch for

- **UX-6 rule:** one solid green button per page. An e2e test checks Today. RD-1 made the current page a soft tint for this reason; the `.segmented` tabs are still solid green, so soften them in RD-2.
- **Fiber:** 29 foods have a blank value. Fill one only from a USDA record for the same food and state, and list each source in the commit. Both full USDA releases are in `data/usda` (not in git). If no matching record has a value, leave it blank and list it for the user. Never write zero as a guess.
- **Allergies (RD-6):** own foods have no allergy tags. Say so where one is added, in one plain sentence.
- **Never change a health number.** The kcal floors, caps and check-in rules stay as they are. Keep the 18+ and account-deletion confirmations.
- **Same calories every day** is a user decision.
- **Possible bug, not checked:** on Add food at 1,024 px and up, the right column sticks 24 px from the top while the header is 57 px tall, so its top may hide under the header. Check it in RD-3.
- **Today stays short.** UX-5 cut it to four blocks because it was crowded. The week strip goes in the title row, not in a new card.
- New words on screen must be plain and in the same style as the rest.

## Tools

- `node scripts/screens.mjs <folder outside the repo> [today-phone,food-desk]` makes throwaway users, takes pictures and prints measurements. All screens take about 50 seconds. Run it before and after each job. Leave out the names for every screen.
- **The user may have a dev server on port 3000. Never stop it.** Do not build in the repo while it runs. Copy the working tree, without `.next`, `.git`, `.claude`, `mobile` and `test-results`, to a temporary folder (`robocopy /MT:16`), then run `npx next build` and the e2e tests there. Delete the copy afterwards: it holds `.env.local`.
- Quick checks can run side by side: `npx tsc --noEmit`, `npx eslint src e2e scripts`, `npx vitest run`, then the same three in `mobile/`.
- When only a test file changed since the build, rerun just the failed tests (`-g "name"`), with no new build. After an app change, build again and run all of them.
- In an e2e test that measures the page, wait for `header` to have count 1 first: while a page streams in, the loading screen is still there.
- e2e: at most two runs at once (phone on `E2E_PORT=3101`, desktop on 3102). Start them in the background.
- Phone app layouts: the `mobile` launch config on port 8081 at 390 px.

## Do not

Push, deploy, `supabase db push`, `config push` or `db reset`. Never edit or delete `CLAUDE.md` or `docs/PLAN.md`.
