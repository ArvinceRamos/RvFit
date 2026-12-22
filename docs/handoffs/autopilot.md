# Autopilot status: redesign, RD-1 to RD-7

Started 2026-12-22. The plan is docs/REDESIGN.md; the shared brief is docs/handoffs/redesign.md; each job has its own docs/handoffs/RD-<n>.md.

- Done: RD-1 to RD-7 (see git log). The redesign run is finished. Nothing is pushed or deployed.
- Next: no more redesign jobs. What is left needs people: see "Left before a public launch" at the end.
- Blocked: nothing.

## Rules for each job session

- The job is approved and the user is away. Ask nothing, decide yourself, report each choice with its reason.
- Do not push, deploy, or run `supabase db push`, `config push` or `db reset`. Throwaway local users only; delete them after.
- Do not commit, edit docs/TASKS.md or start other sessions.
- Keep the colours, the same calories every day, and the 18+ and account-deletion confirmations. Add nothing outside the job.
- Up to three fixes for a failing check. Never weaken a test; change one only when its behaviour was meant to change.
- Stop any servers you started.

## Shared facts

- Report with evidence: https://claude.ai/artifact/R124GbsBHnxraMenPFzapH (private; use the artifacts read tool). It is long: read only your issues.
- Screen words are Today, Food, Train, Progress, Me. Addresses stay `/dashboard`, `/meals`, `/workouts`, `/progress`, `/profile`. `mobile/src/lib/routes.ts` maps web addresses to phone screens.
- Web and phone share `src/lib`. A new signed-in web page must be in the matcher in `src/proxy.ts` (a test checks).
- A web form that calls a server action needs `.catch(...)` (src/lib/not-sent.ts).
- Use Node 22: `%LOCALAPPDATA%/nvm/v22.23.4`. The default `node` is older. No Python. Most files use CRLF; `globals.css` uses LF.
- `npm run build` and the full checks only with no dev server running. Local Supabase needs Docker.
- e2e: after one build, run `E2E_PORT=3101 npx playwright test --project=phone --output=<folder>` and `E2E_PORT=3102 ... --project=desktop` side by side (about 5 minutes). Never four at once. If log-ins take over 10 seconds (little free memory), run one size after the other: 3 minutes each. Tests share one user; a click before the page is live is lost, so use `toPass`.
- Sizes and classes (RD-2): see "Text and gaps" and "Taps" in docs/UI-REFRESH.md. Phone twins are in `mobile/src/components/ui.tsx`: `Txt` variants (`metricMain`, `title`, `h1`, `section`, `small` for side notes, `xs` for charts only), `IconButton`, `Badge`, `Card`.
- Phone app pictures: `SCREENS_APP=1 node scripts/screens.mjs <folder> [today,food]` with the preview on 8081 running.
- When copying the repo for a build, exclude the root `data` folder by its full path. `/XD data` also drops `node_modules/caniuse-lite/data`, and the build fails.
- Phone preview: launch config `mobile` (port 8081) at 390 px. Start it when no tests run; the first load takes over a minute.
- Meals (RD-3): a meal is named after its foods with `mealName` (src/lib/meal-name.ts). It lowercases names after the first, except Greek and Brussels and the user's own foods. `usualMeals` (src/lib/usual-meals.ts) picks "Log again" on Today and must never offer a food the user avoids or is allergic to; a meal with an own food is offered only while no allergy is saved.
- Own foods (RD-6): rows of `public.foods` with `owner_id`; rules in docs/PHASE2.md, "Own foods". Every read that lists foods needs `.eq("deleted", false)`, or must keep hidden foods for the meals that have them (`loadMealContext` returns them with `deleted`). A list of the catalog only needs `.is("owner_id", null)`. Saves are in `src/lib/own-foods-service.ts`, form rules in `src/lib/own-food.ts`.
- New phone screens: after adding a route file, run `npx expo customize tsconfig.json` in `mobile` to refresh the route types (it leaves tsconfig.json as it is), or `tsc` says the route does not exist. A phone preview that is running can write the old types back when a file changes, so run it right before `tsc`.
- Fiber (RD-3): totals keep the known sum and `fiber_incomplete`; show them only with `describeFiber`. Four foods have no value: Coconut milk (canned), Pancakes (plain), Tempeh, Vinegar (balsamic).
- Today must stay under 1,266 px at 390 x 844 (tested). With the strip it is 1,243 px on the test account, and 20 px more with a saved name.
- Small rewards (RD-7): rules in docs/PHASE4.md, "Small rewards"; words in `src/lib/rewards.ts` and `tickText` (src/lib/remaining-format.ts, apart because it runs in the browser). The finish screen is `/workouts/log/[id]/done` (phone: `/workout/done?id=`), read by `loadFinish` (src/lib/finish-data.ts). A new workout no longer opens `/workouts?saved=new`.
- To see the Monday recap on another day, open Today with a browser time zone where it is Monday now (Pacific/Pago_Pago or Pacific/Kiritimati). An e2e test checks it only on Mondays; unit tests always do.
- `scripts/screens.mjs` also takes `finish`, `finish-first` and `finish-light` (web: `finish-desk`, `finish-phone`, `finish-first-phone`, `finish-light`, `finish-phone-light`).
- Workout log (RD-4): `src/lib/workouts/log-sets.ts` holds the tick, hint and Use last time rules for web and phone. Hints are placeholders only. Ticks live in the draft and are never saved. `bestSetText` (src/lib/workouts/strength.ts) puts a workout's best set in words. Delete is on `/workouts/log/[id]` and opens `/workouts?saved=deleted`.
- Progress (RD-5): Training and Activity are closed; an e2e test opens them with `openPart`. They start open when one of their reads failed. The check-in stays outside, because links jump to `#check-in`. `weekRow` (src/lib/week-row.ts) holds the words of a Week row for web and phone.
- "Your plan is ready" (RD-5): `planReady` in `loadDashboard` (rule: `isPlanReady`, src/lib/setup-steps.ts). It replaces Today's blocks from the end of setup until the first meal or workout is saved. An e2e test that needs "kcal left" on Today must save a meal first.
- `scripts/screens.mjs` has a third user who just finished setup: `ready-phone`, `ready-desk`, `progress-empty`; also `progress-open`, `progress-phone-light`, `progress-tablet`, `week-light` (app: `ready`, `progress-open`, `progress-light`, `progress-empty`, `week-light`).
- `scripts/screens.mjs` also takes `log-hints`, `log-edit`, `train-light`, `log-light` (web: also `train-phone-light`, `log-phone-light`). In the phone app's browser preview `accessibilityState` does not become `aria-checked`, so check ticks by eye there.
- Keep error text outside the `<label>`.
- Hosted databases still need: the food seed, and migrations `20261104010000_rv_safety_checks.sql`, `20261222010000_ux11_optional_training_answers.sql`, `20261222020000_ux15_tofu_mayonnaise_name.sql`, `20261222030000_rd3_fiber_values.sql` and `20261222040000_rd6_own_foods.sql`, before the new code goes live (`docs/RUNBOOK.md`).

## Earlier run: UX-11 to UX-15

Run 2026-12-22. Finished. One session per job; each was checked again in the coordinator chat, then committed locally. Nothing pushed or deployed.

- UX-11 5942bf9, UX-12 ee3f545, UX-13 0bb3ad9, UX-14 c320f6a, UX-15 (see git log). UX-1 to UX-9 b5605e7, UX-10 3b67adc.
- UX-15 stays unchecked: it needs 3 to 5 beginners (docs/BEGINNER-TEST.md), an expert review (docs/REVIEW-SHEET.md), a real phone, a screen reader and the hosted site.
- Before the new code goes live, each hosted database needs migrations 20261222010000_ux11_optional_training_answers and 20261222020000_ux15_tofu_mayonnaise_name, and supabase/seed.sql (260 foods).
- Ideas found, not built: fold Steps and Sleep on Progress and cut its main buttons to one (rest of U3); fewer places for the week's workout count (rest of U10); the open Recent workouts list on Train; Peanut butter and Tahini tagged dairy.

## Left before a public launch

None of this can be done by a coding session alone.

1. **Expert review** of every health number and sentence (docs/REVIEW-SHEET.md). RD-7 added words to check: the answer to a tick, "Up since last time", and the Monday recap.
2. **Beginner tests** with 3 to 5 people (docs/BEGINNER-TEST.md). Watch whether they understand the week strip (filled circle, dot, ring) and what they do after the finish screen.
3. **A real phone**, with a screen reader too (TalkBack or VoiceOver). The phone app was only checked in its browser preview: haptics, the answer read aloud after a tick, and reduced motion are untested on a device.
4. **A staging site** with its own Supabase project (docs/RUNBOOK.md): real emails, Google sign-in, time zones, and the build on Vercel. A public launch needs Vercel Pro.
5. **Hosted databases**, each one, before the new code goes live: migrations `20261104010000_rv_safety_checks`, `20261222010000_ux11_optional_training_answers`, `20261222020000_ux15_tofu_mayonnaise_name`, `20261222030000_rd3_fiber_values` and `20261222040000_rd6_own_foods`, and `supabase/seed.sql` (260 foods). RD-7 needs no migration. Checked steps: docs/handoffs/go-live.md.

Still open, not required: a weekly count of how many people come back (docs/REDESIGN.md, "The bigger risk"), once the privacy page covers it.
