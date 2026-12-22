# Handoff: RD-3, Today, Food and Add food

Read `docs/handoffs/redesign.md` first (how the run works, watch-outs, tools), then `docs/REDESIGN.md` ("Fiber", "Today
mockup", and Today, Food and Add food under "Page by page"). Suggested: Opus 5.6, high.

## Status

RD-1 and RD-2 are done and committed. RD-2 set the sizes, gaps, card, buttons and 44 px taps on every signed-in page, on web
and phone. No page was rearranged. Use its classes; do not add new sizes:

- Web: `.metric-main`, `.metric`, `.page-title`, `.group-title`, `.section-title`, `.side-note`, `.card`, `.card-grid`,
  `.tile`, `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-icon`, `.badge`. Notes are in `docs/UI-REFRESH.md`.
- Phone: `Txt` variants, `IconButton`, `Badge`, `Card` in `mobile/src/components/ui.tsx`.

## The job

- **Today** matches the mockup, without the week strip (RD-7). "1,004" large with "kcal left" is already there
  (`BigRemaining` in `today-summary.tsx`, `CaloriesLeft` in `mobile/src/features/day-totals.tsx`). Still to do: the date under
  the title instead of "Welcome back", "1,345 of 2,349 eaten" at the right, a 10 px bar, three macro columns with "35 g left"
  and a 6 px soft green bar, food names as each meal's name with "Meal 1 · 672 kcal" under it, and a workout card with the
  first two exercises, "and 3 more" and "Start workout".
- **Food:** food names, fold "Prep for the day", put Add food inside the top card, and stop repeating Today in full.
- **Add food:** hide the totals until there is a food; recent foods show name and amount on two lines.
- **Log again:** one tap repeats a usual meal from Today. `CopyMealButton` and `copyMealToDateAction` already do this for past
  meals.
- **Fiber:** the five steps in `docs/REDESIGN.md`. Text to fix: `src/lib/glossary.ts` (Fiber) and `src/lib/landing-content.ts`
  ("Meal builder with ... fiber slots"). Update the line in `docs/PHASE2.md` that says to report the total as incomplete.

## Watch for

- One solid green button per page; an e2e test counts `.btn-primary` on Today and Food.
- Today must stay under 1.5 phone screens (1,266 px at 390 x 844, tested). It was 1,054 px after RD-2.
- The e2e test "pages fit a 360 px phone with 44 px controls" covers every signed-in page.
- Add food at 1,024 px and up: the right column still sticks 24 px from the top (`lg:top-6` in `meal-builder.tsx`) under a
  57 px header. RD-2 left it for this job. Browse foods had the same line and now uses `lg:top-20`.
- e2e tests look for "Edit <label>", "Delete", "Ate <label>" and "<n> kcal left". Keep those names, or change the tests with
  the behaviour.
- `CaloriesLeft` and `DayTotals` are used by Today and Food on both web and phone.

## Then

Write `docs/handoffs/RD-4.md` for Train and the workout log. RD-2 already moved "Change plan" beside the Train title and made
Edit, Delete and Swap 44 px; the exercise name is still a drop-down on the web.
