import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { BackLink } from "@/components/back-link";
import { WorkoutLogForm, type WorkoutLogInitial } from "@/components/workout-log-form";
import { DeleteWorkoutButton } from "@/components/delete-workout-button";
import { isUuid } from "@/lib/meal";
import { requireUser } from "@/lib/supabase/auth";
import { workoutDraftKey } from "@/lib/workout-draft";
import { formatWeight, logSlots, planForLog } from "@/lib/workouts/log";
import { loadLogRules, loadSavedLog, savedExercisesBySlot } from "@/lib/workouts/log-context";

export default async function EditWorkoutLogPage({ params }: PageProps<"/workouts/log/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  if (!isUuid(id)) notFound();

  const log = await loadSavedLog(supabase, id);
  if (!log) notFound();

  // An edit keeps the workout's own plan, even if the training plan has changed since.
  const rules = await loadLogRules(supabase, log.template_key);
  const savedExercises = savedExercisesBySlot(log);
  const template = rules ? planForLog(log.template_key, rules.swaps) : null;
  const templateDay = template?.days.find((item) => item.key === log.day_key);
  const slots = template ? logSlots(template, log.day_key, savedExercises) : null;

  const entries: WorkoutLogInitial["entries"] = {};
  if (rules) {
    const sorted = [...log.workout_log_sets].sort((a, b) => a.set_number - b.set_number);
    for (const set of sorted) {
      const entry = (entries[set.slot_key] ??= { exerciseKey: set.exercise_key, sets: [] });
      // A saved set was done, so it starts ticked.
      entry.sets.push({
        amount: String(set.reps ?? set.seconds ?? ""),
        weight: set.weight_kg === null ? "" : formatWeight(Number(set.weight_kg), rules.units),
        done: true,
      });
    }
  }

  return (
    <AuthFrame showNav>
      <BackLink href="/workouts">Back to Train</BackLink>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="page-title">Edit {templateDay?.name ?? "workout"}</h1>
        <DeleteWorkoutButton draftKey={workoutDraftKey(log.id, log.template_key, log.day_key)} logId={log.id} />
      </div>
      {!rules || !templateDay || !slots ? (
        <p className="alert-danger mt-6" role="alert">This workout could not be loaded. Please try again.</p>
      ) : (
        <WorkoutLogForm
          initial={{ logId: log.id, templateKey: log.template_key, dayKey: log.day_key, date: log.performed_on, duration: log.duration_min === null ? "" : String(log.duration_min), entries }}
          slots={slots}
          showHistory={false}
          units={rules.units}
        />
      )}
    </AuthFrame>
  );
}
