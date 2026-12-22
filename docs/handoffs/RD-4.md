# Handoff: RD-4, Train and the workout log

Read `docs/handoffs/redesign.md` first (how the run works, watch-outs, tools), then `docs/REDESIGN.md` ("Look", and Train and
Workout log under "Page by page"). Suggested: Opus 5.6, high.

## Status

RD-1 to RD-3 are done and committed. RD-3 rebuilt Today, Food and Add food. Use its pieces and the RD-2 classes; do not add
new sizes:

- Web: `.metric`, `.section-title`, `.side-note`, `.card`, `.card-grid`, `.tile`, `.choice`, `.btn-*`, `.btn-icon`, `.badge`,
  and new in RD-3 `.tick` (a 22 px check box) and the `chevron-right` icon. Notes are in `docs/UI-REFRESH.md`.
- Phone: `Txt` variants, `IconButton`, `Badge`, `Card` in `mobile/src/components/ui.tsx`.
- Today's Workout card is named after the next workout, lists its first two exercises with their sets (the user's swaps
  applied) and "Start workout", which opens `/workouts/log/new?day=<key>`.

## The job

- **Train** (`src/app/workouts/page.tsx`, `swap-control.tsx`; `mobile/src/app/(tabs)/train.tsx`): two columns on a computer,
  because the exercises fill a narrow left strip. Recent workouts show no Delete in the list: move it inside Edit
  (`/workouts/log/[id]`), with the same confirmation. Show the best set of each recent workout instead.
- **Workout log** (`workout-log-form.tsx`; `mobile/src/features/workout-log-form.tsx`): the exercise name is a title with a
  Swap button. On the web it is still a `<select>`; the phone app already has the name with Change. Last time's numbers are
  grey hints in the boxes. A tick per set.
- **Hints are never saved** unless typed or "Use last time" is pressed. Use placeholders, not values: an empty set is skipped
  by the save, and that must stay so. Test it. Decide what a tick on an empty set does, and write the choice down.

## Watch for

- One solid green button per page. "Log this workout" is the one on Train, and none on a rest day.
- The form keeps an unsaved draft (`src/lib/workout-draft.ts`) and one save key, so a lost reply is not saved twice. A new
  field, such as a tick, must survive an old draft that does not have it.
- "Use last time", the one suggestion under it (progression or stuck tip) and the kg/lb switch keep working. Hints must follow
  the switch.
- Save stays on screen, and a set can be removed. e2e tests look for "Save workout", "Remove set <n>", "Set <n> reps",
  "Duration (minutes)", "Edit" and "Delete". Keep those names, or change the tests with the behaviour.
- The finish screen after a workout is RD-7. Do not build it here.
- Never change a rep range, set count or other health number.
- `scripts/screens.mjs` names: `train`, `log` (web and app). The workout log was 3.2 phone screens on the web at the critique.

## Then

Write `docs/handoffs/RD-5.md` for Progress, Week, charts and the "Your plan is ready" step. For it: the Week page uses `Bar`
from `src/components/today-summary.tsx`; `loadMeals` now also returns each meal's foods, so `mealName` (`src/lib/meal-name.ts`)
works there; and what RD-4 adds for the best set may be useful on Progress.
