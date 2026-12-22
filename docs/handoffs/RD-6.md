# Handoff: RD-6, add your own foods

Read `docs/handoffs/redesign.md` first (how the run works, watch-outs, tools), then `docs/REDESIGN.md` ("Decisions" and "The
bigger risk for a public launch") and the Meals (RD-3) notes in `docs/handoffs/autopilot.md`. Suggested: Opus 5.6, high.

## Status

RD-1 to RD-5 are done and committed. RD-5 rebuilt Progress and Week and added "Your plan is ready". Use the shared classes and
phone pieces in `docs/UI-REFRESH.md`; do not add new sizes. RD-6 is the first redesign job with a real schema change.

## The job

A user adds a food by name, calories, protein, carbs and fat per 100 g (fiber optional, blank is "not known", never 0), and uses
it in meals like any other food, on web and phone. Done when:

- Another user can never read, change or use it (database tests).
- Suggestions and the planner never pick it, because it has no allergy tags. One plain sentence says so where a food is added.
- Deleting the account removes it, also when it is in a meal (database test).
- The user can fix or delete their own food. Decide what happens to meals that hold a deleted food, and write it down.

## What is there now

- `public.foods` (`supabase/migrations/20261004210000_phase2_food_schema.sql`): every signed-in user can read every row, and nobody
  can write. `fdc_id` is `not null unique` and `source_type` allows only `foundation` and `sr_legacy`.
- `meal_items.food_id` and `user_avoided_foods.food_id` are `on delete restrict`. Deleting an account cascades from
  `auth.users`; a food owned by that user can be blocked by its own meal items, depending on the order. Test this first.
- `meal_items` checks who owns the meal, not the food. Without a new check, a user could add another person's food id to a meal.
  `save_meal` and the planner's save also need this check: read their latest versions, not the first ones.
- Limits per user are in `20261025020000_per_user_limits.sql`: add one for own foods. Database tests are in
  `supabase/tests/database` (`npm run test:db`); 01, 02, 04 and 07 are the closest examples.
- Reads of `foods`: `src/lib/meal-context.ts` (Add food and Plan meals), `src/app/foods/page.tsx`,
  `src/app/meals/settings/page.tsx`, `src/lib/meals-service.ts` (planner save), `src/lib/profile-service.ts`,
  `mobile/src/app/foods.tsx`, `mobile/src/app/food-settings.tsx`. Meals read food names through `meal_items`.
- Pickers: `src/components/food-autocomplete.tsx` and `mobile/src/components/food-picker.tsx`.

## Watch for

- `mealName` (`src/lib/meal-name.ts`) lowercases names after the first, except Greek and Brussels. Keep a user's own capitals.
- `usualMeals` (`src/lib/usual-meals.ts`) picks "Log again" on Today and must never offer a food the user is allergic to. Own foods
  have no tags, so decide: the user typed the food and ate it before, but the app cannot check it.
- Calories typed by hand can disagree with the macros. Warn in plain words at most; never change the numbers for the user.
- Add the new data to the privacy page and to the text of "Delete my account and data" if they list what is stored.
- One solid green button per page (tests on Today and Food). Every control at least 44 px and no sideways scroll at 360 px.
- "Your plan is ready" shows on Today until the first meal: a new e2e account sees it first.
- Local database only: `supabase migration up --local`, never `db reset` or `db push`. Add the new migration to the hosted list in
  `autopilot.md` and `docs/RUNBOOK.md`.
- Run the database tests, and the e2e runs one size after the other.

## Then

Write `docs/handoffs/RD-7.md` for the finish screen, tick feedback, week strip and Monday recap. From RD-4: ticks in the workout
log are not saved, so the finish screen counts the saved sets; after a save the form opens `/workouts?saved=new`, which the finish
screen replaces. From RD-5: the week strip goes in Today's title row, where "This week" is; `loadWeek` (`src/lib/week-data.ts`)
already has each day's meals and workouts; leave the strip out on a first visit and beside "Your plan is ready" (both have nothing
to show); Today must stay under 1,266 px at 390 x 844. The serif accent from the landing page may be used once, on the finish screen.
