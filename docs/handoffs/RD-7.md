# Handoff: RD-7, finish screen, tick feedback, week strip and Monday recap

Read `docs/handoffs/redesign.md` first (how the run works, watch-outs, tools), then `docs/REDESIGN.md` ("Direction", "Making
people come back" and "Today mockup") and the shared facts in `docs/handoffs/autopilot.md`. Suggested: Opus 5.6, high.
This is the last redesign job.

## Status

RD-1 to RD-6 are done and committed. RD-6 added a user's own foods (rules in `docs/PHASE2.md`, "Own foods"). Use the shared
classes and phone pieces in `docs/UI-REFRESH.md`; do not add new sizes. RD-7 should need no database change: everything it
shows is already saved.

## The job, on web and phone

- **Finish screen** after saving a new workout: sets done, what went up since last time, workouts this week.
- **Tick feedback:** ticking a meal says what it did, for example "+32 g protein, 10 g to go".
- **Week strip** on Today, Monday to Sunday: days logged and workouts done. A missed day is blank.
- **Monday recap**, short: "4 days logged, 3 workouts, squat up 2.5 kg".

Put the rules and words in one new shared file in `src/lib`, with unit tests, so web and phone say the same.

## What is there now

- **Workout save:** the form opens `/workouts?saved=new` (phone: `/train?saved=new`), which shows "Workout saved. Nice work." The
  finish screen replaces that. An edit (`saved=updated`) and a delete keep their one line. Forms:
  `src/components/workout-log-form.tsx`, `mobile/src/features/workout-log-form.tsx`.
- Ticks in the workout log are never saved, so count the saved sets. A retry after a lost reply returns the same workout.
- `bestSetText` (`src/lib/workouts/strength.ts`) puts a workout's best set in words. `loadStrengthLogs`
  (`src/lib/overview-data.ts`) has every set by workout, newest first. `src/lib/workouts/progression.ts` compares workouts.
- **Meal tick:** `src/components/meal-eaten-toggle.tsx` and `mobile/src/features/meal-eaten-toggle.tsx`, used on Today and Food.
  The page totals reload after a tick.
- **Week:** `loadWeek` (`src/lib/week-data.ts`) has each day's meals and workouts; `weekRow` (`src/lib/week-row.ts`) has the words
  for one day.
- **Today:** `src/components/dashboard-view.tsx`, `mobile/src/app/(tabs)/today.tsx`, `src/lib/dashboard-data.ts`.

## Watch for

- **Never:** streaks, scores, badges, notifications, praise for eating less, or red for going over. Nothing resets to zero. No
  guilt about a missed day. Past the protein target, say it plainly, with no praise and no warning.
- "What went up" compares the same exercise with the last workout that has it. A first workout has nothing to compare: say what
  was done. Never call a lower number a failure; leave it out. On `assisted-pull-up-machine` more weight means more help, and no
  code treats it differently yet: leave it out of "went up", or say it the right way round.
- Weights show in the user's own units (kg or lb).
- The strip goes in Today's title row, where "This week" is now, not in a new card. Leave it out on a first visit and beside
  "Your plan is ready": both have nothing to show. Colour is never the only sign: give each day words for screen readers.
- Today must stay under 1,266 px at 390 x 844 (tested). RD-6's pictures measured 1,261 px on the test account when a meal name takes
  two lines, so there is almost no room for a new row.
- One solid green button per page (tests on Today and Food). Every control at least 44 px, no sideways scroll at 360 px.
- "Today" and "this week" follow the user's time zone (`requestClock` on the web, `clockNow` on the phone), and weeks start on
  Monday. Decide when the recap shows and when it goes away, and what it says after an empty week. Write the choice down.
- The serif accent from the landing page may be used once, on the finish screen. Motion must respect "reduce motion".
- `docs/PHASE4.md` lists streaks and notifications as out of scope. Only these three additions are allowed.

## Then

Update the docs as the other jobs did. There is no RD-8: instead of a next handoff, end `autopilot.md` with what is left before a
public launch: the expert review, beginner tests, a real phone, a staging site, and the hosted databases' migrations and seed.
