-- RD-6: a user's own foods. They live in public.foods beside the USDA catalog, so meals use both the same way.
-- owner_id is null for a catalog food, which everyone reads and nobody changes, and the user's id for an own food,
-- which only that user can read, change or use.

-- 1. Own foods. Row-level security and the column grants below decide who writes; the defaults fill in the rest.
alter table public.foods
  alter column fdc_id drop not null,
  alter column source_type set default 'own',
  alter column role set default 'other',
  alter column preparation_state set default 'other',
  add column owner_id uuid references auth.users (id) on delete cascade,
  -- A food that a meal still uses is hidden instead of removed, so the meal keeps its name and numbers.
  add column deleted boolean not null default false,
  drop constraint foods_source_type_check,
  add constraint foods_source_type_check check (source_type in ('foundation', 'sr_legacy', 'own')),
  -- An own food has no USDA number. It has no allergy tags either, so its role stays "other" with no portion class:
  -- suggestions and the meal planner only take protein, carb and fat foods.
  -- Its values are what 100 g can hold (placeholders, keep in step with calculationConfig.own_foods).
  add constraint foods_own_check check (
    case when owner_id is null then
      source_type <> 'own' and fdc_id is not null and not deleted
    else
      source_type = 'own' and fdc_id is null
      and role = 'other' and preparation_state = 'other' and diet_tags = '{}' and portion_class is null
      and char_length(name) <= 80
      and kcal_per_100g <= 1000
      and protein_g_per_100g <= 100 and carbs_g_per_100g <= 100 and fat_g_per_100g <= 100
      and (fiber_g_per_100g is null or fiber_g_per_100g <= 100)
    end
  );

-- Set after the column exists, so every food already there stays a catalog food. The seed and the import run with no
-- signed-in user, so theirs do too.
alter table public.foods alter column owner_id set default auth.uid();

-- One name per user, so a food saved twice (a lost reply, a second tap) is found instead of doubled.
create unique index foods_owner_name_idx on public.foods (owner_id, lower(btrim(name)))
  where owner_id is not null and not deleted;
create index foods_owner_id_idx on public.foods (owner_id) where owner_id is not null;
-- Removing a food looks for the meals and avoided foods that have it.
create index meal_items_food_id_idx on public.meal_items (food_id);
create index user_avoided_foods_food_id_idx on public.user_avoided_foods (food_id);

-- 2. Who reads and writes foods.
drop policy "Authenticated users can read the food catalog" on public.foods;
create policy "Users can read the food catalog and their own foods"
  on public.foods for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));
create policy "Users can add their own foods"
  on public.foods for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "Users can change their own foods"
  on public.foods for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "Users can delete their own foods"
  on public.foods for delete to authenticated
  using (owner_id = (select auth.uid()));

grant insert (name, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g, fiber_g_per_100g)
  on public.foods to authenticated;
grant update (name, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g, fiber_g_per_100g, deleted)
  on public.foods to authenticated;
grant delete on public.foods to authenticated;

-- 3. Meals and avoided foods only take a catalog food or the user's own. The foreign key alone would accept another
-- user's food id. save_meal and save_meal_plan run as the caller, so these rules cover them too.
drop policy "Users can manage items in their own meals" on public.meal_items;
create policy "Users can manage items in their own meals"
  on public.meal_items for all to authenticated
  using (
    exists (
      select 1 from public.meals
      where meals.id = meal_items.meal_id and meals.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.meals
      where meals.id = meal_items.meal_id and meals.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.foods
      where foods.id = meal_items.food_id and (foods.owner_id is null or foods.owner_id = (select auth.uid()))
    )
  );

drop policy "Users can manage their own avoided foods" on public.user_avoided_foods;
create policy "Users can manage their own avoided foods"
  on public.user_avoided_foods for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.foods
      where foods.id = user_avoided_foods.food_id and (foods.owner_id is null or foods.owner_id = (select auth.uid()))
    )
  );

-- 4. Deleting an account. Its foods and its meals go in no fixed order, and "on delete restrict" refuses at once when
-- the foods go first. A deferred check looks at the end, when the meals are gone too. A food that a meal still has
-- can still not be removed. An avoided food that no longer exists means nothing, so that row goes with it.
alter table public.meal_items
  drop constraint meal_items_food_id_fkey,
  add constraint meal_items_food_id_fkey foreign key (food_id) references public.foods (id)
    on delete no action deferrable initially deferred;
alter table public.user_avoided_foods
  drop constraint user_avoided_foods_food_id_fkey,
  add constraint user_avoided_foods_food_id_fkey foreign key (food_id) references public.foods (id) on delete cascade;

-- 5. The per-user limit: 500 own foods, hidden ones included (placeholder, keep in step with
-- calculationConfig.own_foods). With the catalog that stays under the API's 1,000 rows per read.
-- The other cases are unchanged from 20261028010000_ac1_activity.
create or replace function private.enforce_row_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_over boolean;
begin
  case tg_table_name
    when 'foods' then
      select exists (
        select 1 from (select distinct owner_id from new_rows where owner_id is not null) as u
          where (select count(*) from public.foods f where f.owner_id = u.owner_id) > 500
      ) into v_over;
    when 'meals' then
      select exists (
        select 1 from (select distinct user_id from new_rows) as u
          where (select count(*) from public.meals m
            where m.user_id = u.user_id and m.created_at > now() - interval '24 hours') > 100
      ) into v_over;
    when 'body_logs' then
      select exists (
        select 1 from (select distinct user_id from new_rows) as u
          where (select count(*) from public.body_logs b
            where b.user_id = u.user_id and b.created_at > now() - interval '24 hours') > 50
      ) into v_over;
    when 'calorie_targets' then
      select exists (
        select 1 from (select distinct user_id from new_rows) as u
          where (select count(*) from public.calorie_targets t
            where t.user_id = u.user_id and t.created_at > now() - interval '24 hours') > 20
      ) into v_over;
    when 'workout_logs' then
      select exists (
        select 1 from (select distinct user_id from new_rows) as u
          where (select count(*) from public.workout_logs w
            where w.user_id = u.user_id and w.created_at > now() - interval '24 hours') > 20
      ) into v_over;
    when 'meal_items' then
      select exists (
        select 1 from (select distinct meal_id from new_rows) as p
          where (select count(*) from public.meal_items i where i.meal_id = p.meal_id) > 30
      ) into v_over;
    when 'workout_log_sets' then
      select exists (
        select 1 from (select distinct workout_log_id from new_rows) as p
          where (select count(*) from public.workout_log_sets s where s.workout_log_id = p.workout_log_id) > 100
      ) into v_over;
    when 'user_exercise_swaps' then
      select exists (
        select 1 from (select distinct user_id from new_rows) as u
          where (select count(*) from public.user_exercise_swaps x where x.user_id = u.user_id) > 500
      ) into v_over;
    -- Placeholder: 50 daily_activity rows created in 24 hours.
    when 'daily_activity' then
      select exists (
        select 1 from (select distinct user_id from new_rows) as u
          where (select count(*) from public.daily_activity d
            where d.user_id = u.user_id and d.created_at > now() - interval '24 hours') > 50
      ) into v_over;
    -- Placeholder: 50 activity_logs rows created in 24 hours.
    when 'activity_logs' then
      select exists (
        select 1 from (select distinct user_id from new_rows) as u
          where (select count(*) from public.activity_logs a
            where a.user_id = u.user_id and a.created_at > now() - interval '24 hours') > 50
      ) into v_over;
  end case;

  if v_over then
    raise exception 'Too many % rows. Please try again later.', tg_table_name
      using errcode = '54000';
  end if;
  return null;
end;
$$;

revoke all on function private.enforce_row_limit() from public, anon, authenticated;

create trigger enforce_row_limit after insert on public.foods
  referencing new table as new_rows for each statement execute function private.enforce_row_limit();
