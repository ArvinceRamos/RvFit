-- UX-11: Food settings and Training plan are saved apart, but both live in user_preferences.
-- Someone who saves their allergies first has no training answers yet, so those three may be empty.
-- They are never guessed: either all three are set or none is.
-- Rows that exist now all have the three answers, so nothing changes for them.
alter table public.user_preferences
  alter column experience drop not null,
  alter column equipment drop not null,
  alter column training_days drop not null;

alter table public.user_preferences
  add constraint user_preferences_training_complete check (
    num_nulls(experience, equipment, training_days) in (0, 3)
  );
