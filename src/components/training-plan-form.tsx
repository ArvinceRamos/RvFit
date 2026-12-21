"use client";

import { useState } from "react";
import Link from "next/link";
import { saveTrainingPlanAction } from "@/app/workouts/plan/actions";
import { notSent } from "@/lib/not-sent";
import {
  equipmentLabels,
  equipmentOptions,
  experienceLabels,
  experiences,
  trainingDayOptions,
  type Equipment,
  type Experience,
  type TrainingPlanValues,
} from "@/lib/preferences";

const savedMessage = "Training plan saved.";

export function TrainingPlanForm({ initial, isSaved }: { initial: TrainingPlanValues; isSaved: boolean }) {
  const [values, setValues] = useState<TrainingPlanValues>(initial);
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState(false);
  const dayOptions = trainingDayOptions(values.experience);

  function update(changes: Partial<TrainingPlanValues>) {
    setValues((current) => ({ ...current, ...changes }));
    setMessage(undefined);
  }

  function changeExperience(experience: Experience) {
    update({ experience, trainingDays: Math.min(values.trainingDays, Math.max(...trainingDayOptions(experience))) });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(undefined);
    const result = await saveTrainingPlanAction(values).catch(notSent);
    setSaving(false);
    setMessage(result.ok ? savedMessage : result.error);
  }

  return (
    <form className="mt-8 grid max-w-xl gap-[30px]" onSubmit={submit}>
      <div className="card grid gap-4">
        <label className="grid gap-1 text-sm font-semibold">
          Experience
          <select className="field" onChange={(event) => changeExperience(event.target.value as Experience)} value={values.experience}>
            {experiences.map((experience) => <option key={experience} value={experience}>{experienceLabels[experience]}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Equipment
          <select className="field" onChange={(event) => update({ equipment: event.target.value as Equipment })} value={values.equipment}>
            {equipmentOptions.map((equipment) => <option key={equipment} value={equipment}>{equipmentLabels[equipment]}</option>)}
          </select>
          {values.equipment === "bodyweight" && (
            <span className="text-sm font-normal text-muted">Needs a pull-up bar and a sturdy chair or table.</span>
          )}
          {values.equipment === "dumbbell_only" && (
            <span className="text-sm font-normal text-muted">Needs dumbbells, a pull-up bar, and a sturdy chair or table.</span>
          )}
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Training days per week
          <select className="field" onChange={(event) => update({ trainingDays: Number(event.target.value) })} value={values.trainingDays}>
            {dayOptions.map((days) => <option key={days} value={days}>{days}</option>)}
          </select>
          {values.experience === "beginner" && values.trainingDays >= 5 && (
            <span className="text-sm font-normal text-danger">Risk: a beginner on 5–6 days a week has little recovery time.</span>
          )}
        </label>
      </div>

      <div className="grid gap-3">
        {!isSaved && !message && (
          <p className="text-sm text-warn">Not saved yet. These are suggested starting choices. Check them and press Save to unlock your workout plan.</p>
        )}
        <div aria-live="polite">
          {message === savedMessage ? (
            <p className="alert-success">
              {savedMessage} <Link className="font-semibold underline" href="/workouts">See your workout plan</Link>
            </p>
          ) : (
            message && <p className="alert-danger" role="alert">{message}</p>
          )}
        </div>
        <button className="btn-primary w-fit disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} type="submit">
          {saving ? "Saving…" : "Save training plan"}
        </button>
      </div>
    </form>
  );
}
