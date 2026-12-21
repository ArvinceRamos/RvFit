// Setup steps on Today. Each step is done only when real saved data exists,
// so unsaved defaults (for example the Training plan form before Save) never count.

export type SetupFlags = {
  hasTarget: boolean;
  hasTrainingPlan: boolean;
  hasMeal: boolean;
  hasWeighIn: boolean;
};

export type SetupStep = { key: keyof SetupFlags; title: string; detail: string; href: string; action: string; done: boolean };

export function setupSteps(flags: SetupFlags): SetupStep[] {
  return [
    {
      key: "hasTarget",
      title: "Set your calorie target",
      detail: "A starting estimate takes about a minute.",
      href: "/start",
      action: "Get my estimate",
      done: flags.hasTarget,
    },
    {
      key: "hasTrainingPlan",
      title: "Choose your training plan",
      detail: "Your experience, equipment, and days unlock your workout plan.",
      href: "/workouts/plan",
      action: "Set up training",
      done: flags.hasTrainingPlan,
    },
    {
      key: "hasMeal",
      title: "Add your first meal",
      detail: "Build one yourself, or let the planner suggest portions.",
      href: "/meals/new",
      action: "Add a meal",
      done: flags.hasMeal,
    },
    {
      key: "hasWeighIn",
      title: "Log your first weigh-in",
      detail: "Your weight trend shows whether the target is working.",
      href: "/progress",
      action: "Log a weigh-in",
      done: flags.hasWeighIn,
    },
  ];
}

/**
 * Until a target and a training plan exist, Today shows only the setup steps. Someone who already
 * logs meals keeps the full page, so skipping the training plan never hides their food.
 */
export function isFirstVisit(flags: SetupFlags): boolean {
  return (!flags.hasTarget || !flags.hasTrainingPlan) && !flags.hasMeal;
}
