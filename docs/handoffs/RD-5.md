# Handoff: RD-5, Progress, Week, charts and "Your plan is ready"

Read `docs/handoffs/redesign.md` first (how the run works, watch-outs, tools), then `docs/REDESIGN.md` ("Look", and Progress,
Week and First visit under "Page by page"). Suggested: Opus 5.6, medium.

## Status

RD-1 to RD-4 are done and committed. RD-4 rebuilt Train and the workout log. Use its pieces and the RD-2 and RD-3 classes; do
not add new sizes:

- Web: `.metric`, `.section-title`, `.side-note`, `.card`, `.card-grid`, `.tile`, `.btn-*`, `.btn-icon`, `.badge`, `.tick`.
  Notes are in `docs/UI-REFRESH.md`. A list inside one card uses `divide-y divide-line` with `py-3` rows (Recent workouts).
- Phone: `Txt` variants, `IconButton`, `Badge`, `Card` and, new in RD-4, `TickBox` in `mobile/src/components/ui.tsx`.
- `bestSetText(sets, units)` in `src/lib/workouts/strength.ts` puts one workout's best set in words:
  "Barbell back squat, 8 × 45 kg". It takes the rows of `workout_log_sets`.

## The job

- **Progress** (`src/components/progress-view.tsx`; `mobile/src/app/(tabs)/progress.tsx`, `mobile/src/features/progress-cards.tsx`):
  under 3 phone screens (5.7 at the critique) with one main button. Answer, chart and weigh-in first. Training and Activity
  folded. Hide lists that are all dashes. The solid green "Latest weight" tile becomes a normal card, because solid green is
  for actions.
- **Charts:** text at least 12 px on a phone. The web chart draws 16-unit text in a 640-unit box, so it is about 8 px at
  390 px. The last label must be clear of the line. The calorie bars need a target line, and past days must not look switched
  off.
- **Week** (`src/components/week-view.tsx`; `mobile/src/app/week.tsx`): seven slim rows, with today marked. `loadMeals` also
  returns each meal's foods, so `mealName` (`src/lib/meal-name.ts`) works there. The bars use `Bar` from
  `src/components/today-summary.tsx`.
- **Setup** (`src/components/setup-card.tsx`, `src/lib/setup-steps.ts`): ends with "Your plan is ready", showing the target
  and the first workout. Decide where it shows and when it goes away, and write the choice down. The first workout with its
  first exercises is already on Today's Workout card, so reuse that.

## Watch for

- One solid green button per page. An e2e test checks Today.
- e2e tests on Progress look for "Is it working?", "See your check-in", "Target check-in", the chart's image name ("Weight in
  kg, 21 weigh-ins"), "Body measurements (optional)", the "History" heading, "Save weigh-in", and the Strength rows ("Nothing to
  compare yet", "+1 rep"). If Strength is folded, the test must open it first. Never weaken a test; change it only with the
  behaviour.
- `failed-blocks.test.tsx` checks that one failed block does not hide the others.
- The check-in link jumps to `#check-in`. A folded section around it must open, or the check-in must stay outside.
- No good or bad colours, no praise for eating less, no red for going over. Keep the check-in rules and every health number.
- Week's workout links open `/workouts/log/[id]`. Delete is there now (RD-4), and it returns to Train.
- The week strip on Today and the Monday recap are RD-7. Do not build them here.
- `scripts/screens.mjs` names: `progress`, `week`, `new` (first visit), `progress-light` (web and app; the app has no light
  Progress yet). The dev server can serve old CSS for one load after a new class is added: take the picture again before
  hunting a layout bug.

## Then

Write `docs/handoffs/RD-6.md` for adding your own foods (a database change). For it, see the Meals (RD-3) notes in
`docs/handoffs/autopilot.md`: `mealName` lowercases names after the first, and `usualMeals` must decide about foods without
allergy tags.

For RD-7, from RD-4: the ticks in the workout log are not saved, so the finish screen must count the saved sets. After a save the
form opens `/workouts?saved=new`, where Train says "Workout saved. Nice work." The finish screen replaces that step.
