"use client";

import { useId, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { foodKind, nearestFoods, suggestFoods, type FoodRole, type PreparationState } from "@/lib/food-catalog";

export type SuggestableFood = { id: string; name: string; role: FoodRole; preparation_state: PreparationState; own?: boolean };

const inputClass = "field w-full";

function Option({ active, id, onChoose, children }: { active: boolean; id: string; onChoose: () => void; children: React.ReactNode }) {
  return (
    <li
      aria-selected={active}
      className={`cursor-pointer px-3 py-2 font-normal ${active ? "bg-selected" : "hover:bg-line"}`}
      id={id}
      // mousedown runs before the input loses focus, so the list is still there to click.
      onMouseDown={(event) => {
        event.preventDefault();
        onChoose();
      }}
      role="option"
    >
      {children}
    </li>
  );
}

export function FoodAutocomplete({ foods, value, onValueChange, onSelect, onAddOwn, label, name, placeholder, maxLength }: {
  foods: SuggestableFood[];
  value: string;
  onValueChange: (value: string) => void;
  onSelect: (food: SuggestableFood, input: HTMLInputElement | null) => void;
  /** Offers the typed text as a food of the user's own, last in the list. */
  onAddOwn?: () => void;
  label: string;
  name?: string;
  placeholder?: string;
  maxLength?: number;
}) {
  const listId = useId();
  const inputId = `${listId}-input`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = suggestFoods(foods, value);
  const nearest = matches.length === 0 ? nearestFoods(foods, value) : [];
  const suggestions = nearest.length > 0 ? nearest : matches;
  const typed = value.trim();
  const noMatch = suggestions.length === 0 && typed !== "";
  // The options in the list: the foods, then "add it yourself".
  const optionCount = suggestions.length + (onAddOwn && typed !== "" ? 1 : 0);
  const showList = open && optionCount > 0;
  const showEmpty = open && noMatch && !onAddOwn;

  // An index past the foods is "add it yourself".
  function choose(index: number) {
    setOpen(false);
    setActive(-1);
    if (index < suggestions.length) onSelect(suggestions[index], inputRef.current);
    else onAddOwn?.();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (optionCount === 0) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + optionCount) % optionCount);
    } else if (event.key === "Enter" && showList && active >= 0) {
      event.preventDefault();
      choose(active);
    } else if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div className="relative grid gap-1">
      <label className="font-semibold" htmlFor={inputId}>{label}</label>
      <input
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={showList}
        autoComplete="off"
        className={inputClass}
        id={inputId}
        maxLength={maxLength}
        name={name}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          onValueChange(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        ref={inputRef}
        role="combobox"
        type="search"
        value={value}
      />
      {showList && (
        <ul className="surface-float absolute left-0 right-0 top-full z-10 mt-1 max-h-72 overflow-auto rounded-xl" id={listId} role="listbox">
          {nearest.length > 0 && <li className="px-3 py-2 side-note" role="presentation">Closest foods</li>}
          {noMatch && <li className="px-3 py-2 text-muted" role="presentation">No foods match &ldquo;{typed}&rdquo;.</li>}
          {suggestions.map((food, index) => (
            <Option active={index === active} id={`${listId}-${index}`} key={food.id} onChoose={() => choose(index)}>
              <span className="block font-semibold">{food.name}</span>
              <span className="block side-note">{foodKind(food)}</span>
            </Option>
          ))}
          {onAddOwn && (
            <Option active={active === suggestions.length} id={`${listId}-${suggestions.length}`} onChoose={() => choose(suggestions.length)}>
              <span className="flex min-h-7 items-center gap-2 font-semibold"><Icon className="size-4 shrink-0 text-accent-text" name="add" /><span className="min-w-0 break-words">Add &ldquo;{typed}&rdquo; as your own food</span></span>
            </Option>
          )}
        </ul>
      )}
      {showEmpty && (
        <p className="surface-float absolute left-0 right-0 top-full z-10 mt-1 rounded-xl px-3 py-2 text-muted" role="status">
          No foods match &ldquo;{typed}&rdquo;. Try a shorter word.
        </p>
      )}
    </div>
  );
}

// The food library's search box: suggestions as you type, and choosing one runs the search.
export function FoodSearchInput({ foods, initialValue }: { foods: SuggestableFood[]; initialValue: string }) {
  const [value, setValue] = useState(initialValue);

  return (
    <FoodAutocomplete
      foods={foods}
      label="Search by name"
      maxLength={60}
      name="q"
      onSelect={(food, input) => {
        setValue(food.name);
        if (input) input.value = food.name;
        input?.form?.requestSubmit();
      }}
      onValueChange={setValue}
      value={value}
    />
  );
}
