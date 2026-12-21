"use client";

import { useState } from "react";
import { saveFoodSettingsAction } from "@/app/meals/settings/actions";
import { foodRoles, roleLabels, stateLabels, type FoodRole, type PreparationState } from "@/lib/food-catalog";
import { notSent } from "@/lib/not-sent";
import {
  allergenNotice,
  dietTagLabels,
  type DietTag,
  type FoodSettingsValues,
} from "@/lib/preferences";

export type AvoidableFood = { id: string; name: string; role: FoodRole; preparation_state: PreparationState };

const savedMessage = "Food settings saved.";

export function FoodSettingsForm({ initial, offeredTags, foods }: {
  initial: FoodSettingsValues;
  offeredTags: DietTag[];
  foods: AvoidableFood[];
}) {
  const [values, setValues] = useState<FoodSettingsValues>(initial);
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState(false);

  function toggle<T extends string>(list: T[], item: T): T[] {
    return list.includes(item) ? list.filter((existing) => existing !== item) : [...list, item];
  }

  function update(changes: Partial<FoodSettingsValues>) {
    setValues((current) => ({ ...current, ...changes }));
    setMessage(undefined);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(undefined);
    const result = await saveFoodSettingsAction(values).catch(notSent);
    setSaving(false);
    setMessage(result.ok ? savedMessage : result.error);
  }

  return (
    <form className="mt-8 grid items-start gap-[30px] lg:grid-cols-2" onSubmit={submit}>
      <fieldset className="card">
        <legend className="float-left section-title">Allergies</legend>
        <p className="mt-2 clear-both text-sm text-muted">{allergenNotice}</p>
        {offeredTags.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No allergy options are available yet.</p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {offeredTags.map((tag) => (
              <label className="choice flex items-center gap-2 py-2 text-sm" key={tag}>
                <input
                  checked={values.allergyTags.includes(tag)}
                  onChange={() => update({ allergyTags: toggle(values.allergyTags, tag) })}
                  type="checkbox"
                />
                {dietTagLabels[tag]}
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="card">
        <legend className="float-left section-title">Foods to avoid</legend>
        <p className="mt-2 clear-both text-sm text-muted">These foods will not be suggested. This is separate from allergies.</p>
        <div className="mt-3 grid gap-2">
          {foodRoles.map((role) => {
            const roleFoods = foods.filter((food) => food.role === role);
            if (roleFoods.length === 0) return null;
            const selectedCount = roleFoods.filter((food) => values.avoidedFoodIds.includes(food.id)).length;
            return (
              <details className="tile" key={role}>
                <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">
                  {roleLabels[role]} ({selectedCount} selected)
                </summary>
                <ul className="grid gap-1 border-t border-line px-3 py-2">
                  {roleFoods.map((food) => (
                    <li key={food.id}>
                      <label className="flex items-center gap-2 py-1 text-sm">
                        <input
                          checked={values.avoidedFoodIds.includes(food.id)}
                          onChange={() => update({ avoidedFoodIds: toggle(values.avoidedFoodIds, food.id) })}
                          type="checkbox"
                        />
                        {food.name} <span className="text-muted">({stateLabels[food.preparation_state]})</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-3">
        <div aria-live="polite">
          {message === savedMessage ? (
            <p className="alert-success">{savedMessage}</p>
          ) : (
            message && <p className="alert-danger" role="alert">{message}</p>
          )}
        </div>
        <button className="btn-primary w-fit disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} type="submit">
          {saving ? "Saving…" : "Save food settings"}
        </button>
      </div>
    </form>
  );
}
