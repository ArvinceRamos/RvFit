/** Placeholder values pending qualified review. */
const weightKgRange = { min: 30, max: 300 };

export const calculationConfig = {
  config_version: "v1-placeholders-2026-10-04",
  input_ranges: {
    age_years: { min: 18, max: 100 },
    height_cm: { min: 120, max: 230 },
    weight_kg: weightKgRange,
  },
  weigh_in_ranges: {
    weight_kg: weightKgRange,
    waist_cm: { min: 20, max: 300 },
    chest_cm: { min: 20, max: 300 },
    hips_cm: { min: 20, max: 300 },
  },
  unit_conversions: {
    pounds_to_kilograms: 0.45359237,
    inches_to_centimeters: 2.54,
    inches_per_foot: 12,
  },
  mifflin_st_jeor: {
    weight_coefficient: 10,
    height_coefficient: 6.25,
    age_coefficient: 5,
    branch_offset: { male: 5, female: -161 },
  },
  activity_multipliers: {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    very_active: 1.725,
    extra_active: 1.9,
  },
  goal_adjustments: {
    loss_paces_kcal: { gradual: 250, steady: 500 },
    maximum_loss_deficit_kcal: 500,
    gain_paces_kcal: { gradual: 100, steady: 200 },
  },
  formula_branch_floors_kcal: { male: 1500, female: 1200 },
  // Placeholder: below this BMI, Lose weight is not offered (calculator, Profile and the server save).
  underweight_guard: { min_bmi_for_loss: 18.5 },
  database_target_bounds_kcal: { min: 800, max: 6000 },
  // Placeholder per-item limit. Keep in step with meal_items_grams_max_placeholder_check in the database.
  // max_items is a safety cap, not a nutrition value. Keep in step with save_meal in the database.
  meal_limits: { max_item_grams: 2000, max_items: 30 },
  // Placeholder: how many foods to suggest for each of protein, carb, and fat.
  suggestions: { foods_per_role: 5 },
  // Placeholder: how many "Recent foods" the meal builder shows, taken from this many latest saved meals.
  recent_foods: { max_foods: 8, meals_scanned: 20 },
  // Placeholder: "Log again" on Today offers meals eaten on at least min_days of the last window_days. It shows up to
  // max_shown, and fewer once the day's meals and these fill max_rows, so Today stays short.
  usual_meals: { window_days: 14, min_days: 2, max_shown: 2, max_rows: 4 },
  // Placeholder limits for a user's own foods (RD-6), as saved per 100 g. Keep in step with foods_own_check and
  // enforce_row_limit in the database. The form hints when the calories are further from the macros than hint_kcal
  // and hint_fraction, whichever is more.
  own_foods: { max_foods: 500, max_name_length: 80, max_kcal_per_100g: 1000, max_g_per_100g: 100, hint_kcal: 40, hint_fraction: 0.2 },
  // Placeholder meal planner limits and portion ranges (docs/MEAL-PLANNER.md "Realistic portions").
  meal_planner: {
    max_days: 7,
    meals_per_day: { min: 2, max: 6, default: 3 },
    max_foods_per_group: 5,
    max_foods_per_group_per_meal: 2,
    note_tolerance_fraction: 0.1,
    // Per meal. Unit classes count whole units of the food's portion_unit_g; powder units are per day, shake only.
    // Keep the class list in step with foods_portion_class_check and scripts/import-phase2-catalog.mjs.
    portions: {
      meat_fish_cooked: { min_g: 60, max_g: 225, step_g: 5 },
      meat_fish_raw: { min_g: 80, max_g: 300, step_g: 5 },
      egg: { min_units: 1, max_units: 4 },
      egg_white: { min_units: 1, max_units: 6 },
      dairy_protein: { min_g: 100, max_g: 300, step_g: 5 },
      plant_protein: { min_g: 80, max_g: 250, step_g: 5 },
      powder: { min_units: 1, max_units: 2 },
      grain_cooked: { min_g: 75, max_g: 320, step_g: 5 },
      grain_dry: { min_g: 25, max_g: 110, step_g: 5 },
      bread: { min_units: 1, max_units: 4 },
      starchy_veg: { min_g: 75, max_g: 350, step_g: 5 },
      oil: { min_g: 2, max_g: 14, step_g: 1 },
      nut_seed: { min_g: 10, max_g: 40, step_g: 5 },
      avocado_olive: { min_g: 30, max_g: 150, step_g: 5 },
      dairy_fat: { min_g: 15, max_g: 60, step_g: 5 },
    },
  },
  // Placeholder progress rules pending qualified review. The trend is a plain average, not medical advice.
  // Placeholder target check-in rules pending qualified review (src/lib/check-in.ts). It only suggests;
  // it never changes a target. 7,700 kcal per kg is a rough rule of thumb, and real change slows over time.
  // 2026-10-24 audit H6 (also placeholders): the trend is a straight-line fit over the last window_days,
  // weigh-ins in the first settle_days after a new target are skipped, and a change is only suggested when
  // the gap from the pace is at least clear_trend_std_errors standard errors of the fitted trend; otherwise
  // the check-in holds.
  // Plateaus (2026-12-22, also placeholders): when window_days is too noisy to tell, up to long_window_days is read.
  // Moving at less than min_pace_fraction of the chosen pace is never "on track", so a flat weight on the slow gain pace
  // is noticed. Less food is only suggested when at least log_min_days of the last log_window_days have an eaten meal.
  check_in: {
    window_days: 21,
    long_window_days: 42,
    settle_days: 7,
    min_weigh_in_days: 8,
    min_span_days: 14,
    on_track_tolerance_kg_per_week: 0.15,
    clear_trend_std_errors: 2,
    min_pace_fraction: 0.25,
    log_window_days: 14,
    log_min_days: 10,
    kcal_per_kg: 7700,
    change_kcal: { min: 100, max: 200, step: 50 },
  },
  // chart_max_weigh_ins (placeholder) caps one weight chart load, newest first. activity_window_days and activity_min_days (placeholders) are the Steps and Sleep averages: the last 7 local dates, at least 3 with a value.
  progress: { trend_window_days: 7, trend_min_weigh_ins: 3, history_weigh_ins: 20, chart_max_weigh_ins: 1000, workout_weeks: 8, activity_window_days: 7, activity_min_days: 3 },
  // Placeholder workout limits and schemes. Keep limits in step with the workout_log_sets_*_placeholder_check constraints.
  workouts: {
    max_sets_per_exercise: 10,
    max_reps: 100,
    max_seconds: 600,
    max_weight_kg: 500,
    // Progression steps. Loads below small_load_kg (light dumbbells, isolation moves) use the small step.
    weight_step_kg: { upper: 2.5, lower: 5, small: 1, dumbbell: 2 },
    weight_step_lb: { upper: 5, lower: 10, small: 2.5, dumbbell: 5 },
    small_load_kg: 20,
    // Suggested weights are rounded to these steps.
    weight_rounding: { kg: 0.5, lb: 2.5, dumbbell_kg: 1, dumbbell_lb: 5 },
    extra_reps_unloaded: 2,
    extra_seconds_hold: 5,
    // Above these, more reps or seconds add little; suggest a harder variation instead.
    max_prompt_reps_unloaded: 20,
    max_prompt_seconds_hold: 60,
    // Placeholder rules for the strength list and the stuck-lift tip (src/lib/workouts/strength.ts).
    // max_workouts is the most logs read for the list, newest first. It must not pass Supabase's 1,000 rows per read.
    // Weights closer than same_weight_kg are the same weight (kg and lb rounding). The tip shows after stuck_sessions
    // sessions in a row with no gain. More than break_days between two sessions, or a total of at most easier_fraction
    // of the last session's reps, starts the count again.
    strength: { max_workouts: 1000, same_weight_kg: 0.1, stuck_sessions: 3, break_days: 21, easier_fraction: 0.8 },
    schemes: {
      beginner: {
        sets: { min: 2, max: 3 },
        reps: { min: 8, max: 12 },
        rest_seconds: { min: 60, max: 90 },
        hold_seconds: { min: 20, max: 40 },
      },
      intermediate: {
        sets: { min: 3, max: 4 },
        reps: { min: 6, max: 12 },
        rest_seconds: { min: 60, max: 120 },
        hold_seconds: { min: 30, max: 60 },
      },
    },
  },
  macros: {
    protein_grams_per_kg: 1.6,
    // Placeholder pending qualified review (2026-10-24 audit, H8). Above this BMI, protein uses the weight at
    // this BMI for the person's height, not their current weight, so a heavy body weight does not set a very
    // high protein target. Using the same BMI as the cut-off keeps grams smooth: no drop just above it.
    // Only when height is known (calculated targets); manual targets keep the current weight.
    protein_reference_bmi: 30,
    protein_calorie_cap_fraction: 0.35,
    fat_minimum_calorie_fraction: 0.2,
    fiber_grams_per_1000_kcal: 14,
    fiber_calorie_basis_kcal: 1000,
    kcal_per_gram: { protein: 4, carbohydrate: 4, fat: 9 },
    mismatch_tolerance_fraction: 0.05,
    minimum_grams: 0,
    percentage_scale: 100,
  },
  // Placeholder activity estimates pending qualified review (docs/ACTIVITY.md "The math", src/lib/activity/burn.ts).
  // Burned calories are for information only: they never change a target. Each estimate is (MET − 1) × kg × hours,
  // the "− 1" leaving out the resting part that Resting already counts. kcal_per_step_per_kg is already net of resting.
  activity: {
    strength_met: 3.5,
    // Hours for a workout with no duration: logged sets × minutes_per_set.
    minutes_per_set: 3,
    kcal_per_step_per_kg: 0.0004,
    // No walking option on purpose: steps already count walking.
    other_activities: [
      { key: "cycling", label: "Cycling", met: 6.8 },
      { key: "running", label: "Running", met: 8.0 },
      { key: "swimming", label: "Swimming", met: 6.0 },
      { key: "sports", label: "Team sports", met: 7.0 },
      { key: "dancing", label: "Dancing", met: 5.0 },
      { key: "other_cardio", label: "Other cardio", met: 5.0 },
    ],
    // Placeholder input limits. Keep in step with the daily_activity, activity_logs and
    // workout_logs.duration_min checks in the database.
    limits: {
      steps: { min: 0, max: 100000 },
      sleep_minutes: { min: 0, max: 1440 },
      activity_minutes: { min: 1, max: 600 },
      workout_duration_min: { min: 1, max: 600 },
    },
  },
  // Placeholder suggested week (docs/SPLITS-AND-CALORIES.md). Weekdays are ISO numbers: 1 = Monday ... 7 = Sunday.
  // The split's days fill these weekdays in order; every other day is a rest day. A suggestion only.
  schedule: {
    training_weekdays: { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 4, 5, 6], 6: [1, 2, 3, 4, 5, 6] },
  },
} as const;

export type CalculationConfig = typeof calculationConfig;
export type ActivityLevel = keyof typeof calculationConfig.activity_multipliers;
export type FormulaBranch = keyof typeof calculationConfig.formula_branch_floors_kcal;
export type PortionClass = keyof typeof calculationConfig.meal_planner.portions;
export type OtherActivityKey = (typeof calculationConfig.activity.other_activities)[number]["key"];
