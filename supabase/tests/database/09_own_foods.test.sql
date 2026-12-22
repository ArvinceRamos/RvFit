-- A user's own foods (RD-6): private to their owner, never in another user's meals or avoided foods, limited per user,
-- and gone with the account. Everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;

select plan(70);

-- Setup as the admin: two users, one catalog food, and one meal each.
insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated', 'a@rvfit.test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated', 'b@rvfit.test');
insert into public.foods (id, fdc_id, source_type, name, role, preparation_state,
    kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g)
  values ('f0000000-0000-4000-8000-000000000001', 990000001, 'foundation', 'Test rice', 'carb', 'cooked', 130, 2.7, 28, 0.3);
insert into public.meals (id, user_id, meal_date, label) values
  ('a2000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '2026-10-25', 'Lunch'),
  ('b2000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '2026-10-25', 'Lunch');
insert into public.meal_items (id, meal_id, food_id, grams)
  values ('a4000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001',
    'f0000000-0000-4000-8000-000000000001', 150);
insert into public.user_avoided_foods (user_id, food_id)
  values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'f0000000-0000-4000-8000-000000000001');
-- The ids of B's own foods, kept where A can read them, as if A had learned them.
create temporary table known (label text primary key, id uuid) on commit drop;
grant select, insert on known to authenticated;

-- What a signed-in user may send for a food. The rest is fixed by the database.
select is(
  (select array_agg(column_name::text order by column_name) from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'foods' and grantee = 'authenticated' and privilege_type = 'INSERT'),
  array['carbs_g_per_100g', 'fat_g_per_100g', 'fiber_g_per_100g', 'kcal_per_100g', 'name', 'protein_g_per_100g'],
  'a user can send a name and nutrition for a new food, and nothing else');
select is(
  (select array_agg(column_name::text order by column_name) from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'foods' and grantee = 'authenticated' and privilege_type = 'UPDATE'),
  array['carbs_g_per_100g', 'deleted', 'fat_g_per_100g', 'fiber_g_per_100g', 'kcal_per_100g', 'name', 'protein_g_per_100g'],
  'a user can change the same values, and hide a food');

-- B adds foods and uses one everywhere.
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "role": "authenticated"}';

select lives_ok($$with added as (
    insert into public.foods (name, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g)
      values ('Lola''s Adobo', 210, 18, 4, 13.5) returning id)
  insert into known select 'adobo', id from added$$, 'B adds an own food');
select lives_ok($$with added as (
    insert into public.foods (name, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g, fiber_g_per_100g)
      values ('Protein bar', 400, 30, 40, 12, 0) returning id)
  insert into known select 'bar', id from added$$, 'B adds a second own food');
select results_eq($$select owner_id, source_type, fdc_id, role, preparation_state, diet_tags, portion_class, deleted
    from public.foods where id = (select id from known where label = 'adobo')$$,
  $$values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, 'own', null::bigint, 'other', 'other', '{}'::text[], null::text, false)$$,
  'an own food belongs to B, has the role Other and no portion class, so it is never suggested or planned');
select is((select fiber_g_per_100g from public.foods where id = (select id from known where label = 'adobo')), null,
  'fiber that was not given is not known');
select is((select fiber_g_per_100g from public.foods where id = (select id from known where label = 'bar')), 0.00,
  'fiber given as 0 is 0');
select isnt(public.save_meal(null, '2026-10-26', 'Meal 1',
    (select jsonb_build_array(jsonb_build_object('food_id', id, 'grams', 150)) from known where label = 'adobo')),
  null, 'B saves a meal with it');
select isnt(public.save_meal_plan(jsonb_build_array(jsonb_build_object('meal_date', '2026-10-27', 'label', 'Meal 1', 'items',
    (select jsonb_build_array(jsonb_build_object('food_id', id, 'grams', 100)) from known where label = 'adobo')))),
  null, 'B copies a day that has it (Copy yesterday uses save_meal_plan)');
select lives_ok($$insert into public.meal_items (meal_id, food_id, grams)
  select 'b2000000-0000-4000-8000-000000000001', id, 50 from known where label = 'adobo'$$, 'B adds it to a saved meal');
select lives_ok($$insert into public.user_avoided_foods (user_id, food_id)
  select auth.uid(), id from known where label = 'adobo'$$, 'B can avoid it');
select is((select f.name from public.meal_items i join public.foods f on f.id = i.food_id
    where i.meal_id = 'b2000000-0000-4000-8000-000000000001'), 'Lola''s Adobo', 'B reads its name in a meal');

-- Values a food cannot have.
create function pg_temp.add_food(p_name text, p_kcal numeric, p_protein numeric, p_carbs numeric, p_fat numeric, p_fiber numeric)
returns void language sql as $$
  insert into public.foods (name, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g, fiber_g_per_100g)
    values (p_name, p_kcal, p_protein, p_carbs, p_fat, p_fiber)
$$;
select throws_ok($$select pg_temp.add_food('  ', 100, 1, 1, 1, null)$$, '23514', null, 'a blank name is refused');
select throws_ok($$select pg_temp.add_food(repeat('a', 81), 100, 1, 1, 1, null)$$, '23514', null, 'an 81-letter name is refused');
select throws_ok($$select pg_temp.add_food('Bad', 1001, 1, 1, 1, null)$$, '23514', null, 'over 1,000 kcal per 100 g is refused');
select throws_ok($$select pg_temp.add_food('Bad', -1, 1, 1, 1, null)$$, '23514', null, 'negative calories are refused');
select throws_ok($$select pg_temp.add_food('Bad', 100, 101, 1, 1, null)$$, '23514', null, 'over 100 g of protein per 100 g is refused');
select throws_ok($$select pg_temp.add_food('Bad', 100, 1, 101, 1, null)$$, '23514', null, 'over 100 g of carbs per 100 g is refused');
select throws_ok($$select pg_temp.add_food('Bad', 100, 1, 1, 101, null)$$, '23514', null, 'over 100 g of fat per 100 g is refused');
select throws_ok($$select pg_temp.add_food('Bad', 100, 1, 1, 1, 101)$$, '23514', null, 'over 100 g of fiber per 100 g is refused');
select throws_ok($$select pg_temp.add_food('Bad', null, 1, 1, 1, null)$$, '23502', null, 'calories are required');
select throws_ok($$select pg_temp.add_food(' lola''s ADOBO ', 100, 1, 1, 1, null)$$, '23505', null,
  'two of B''s foods cannot have the same name');

-- Another user, A, knows the ids of B's foods.
set local "request.jwt.claims" to '{"sub": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "role": "authenticated"}';

select is((select count(*)::int from public.foods where id in (select id from known)), 0, 'A cannot read B''s foods by id');
select is((select count(*)::int from public.foods where owner_id is not null), 0, 'A sees no own foods in the list');
select ok((select count(*) from public.foods) >= 1, 'A still reads the catalog');
select is((select count(*)::int from public.meal_items i join public.foods f on f.id = i.food_id where f.owner_id is not null), 0,
  'A cannot read B''s foods through meals');

select throws_ok($$select public.save_meal(null, '2026-10-26', 'Meal 1',
    (select jsonb_build_array(jsonb_build_object('food_id', id, 'grams', 100)) from known where label = 'adobo'))$$,
  '42501', null, 'A cannot save a new meal with B''s food');
select throws_ok($$select public.save_meal('a2000000-0000-4000-8000-000000000001', '2026-10-25', 'Lunch',
    (select jsonb_build_array(jsonb_build_object('food_id', id, 'grams', 100)) from known where label = 'adobo'))$$,
  '42501', null, 'A cannot put B''s food in a saved meal');
select throws_ok($$select public.save_meal(null, '2026-10-26', 'Meal 1',
    (select jsonb_build_array(jsonb_build_object('food_id', 'f0000000-0000-4000-8000-000000000001', 'grams', 100),
      jsonb_build_object('food_id', id, 'grams', 100)) from known where label = 'adobo'))$$,
  '42501', null, 'nor beside a catalog food');
select throws_ok($$select public.save_meal_plan(jsonb_build_array(jsonb_build_object('meal_date', '2026-10-27', 'label', 'Meal 1',
    'items', (select jsonb_build_array(jsonb_build_object('food_id', id, 'grams', 100)) from known where label = 'adobo'))))$$,
  '42501', null, 'A cannot save a plan with B''s food');
select throws_ok($$insert into public.meal_items (meal_id, food_id, grams)
  select 'a2000000-0000-4000-8000-000000000001', id, 100 from known where label = 'adobo'$$,
  '42501', null, 'A cannot insert B''s food in a meal');
select throws_ok($$update public.meal_items set food_id = (select id from known where label = 'adobo')
    where id = 'a4000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'A cannot change a meal''s food to B''s');
select throws_ok($$insert into public.user_avoided_foods (user_id, food_id)
  select auth.uid(), id from known where label = 'adobo'$$, '42501', null, 'A cannot avoid B''s food');
select throws_ok($$update public.user_avoided_foods set food_id = (select id from known where label = 'adobo')$$,
  '42501', null, 'A cannot change an avoided food to B''s');
-- The same answer as for an id that does not exist, so A cannot find out which ids are real.
select throws_ok($$insert into public.meal_items (meal_id, food_id, grams)
  values ('a2000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-00000000dead', 100)$$,
  '42501', null, 'an unknown food id gets the same answer as B''s');
select throws_ok($$insert into public.food_measures (food_id, label, grams)
  select id, '1 cup', 1 from known where label = 'adobo'$$, '42501', null, 'A cannot add a measure to B''s food');

select throws_ok($$insert into public.foods (owner_id, name, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g)
  values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Planted', 1, 1, 1, 1)$$, '42501', null, 'A cannot add a food for B');
select throws_ok($$insert into public.foods (owner_id, name, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g)
  values (null, 'Everyone''s', 1, 1, 1, 1)$$, '42501', null, 'A cannot add a food for everyone');
select throws_ok($$insert into public.foods (name, role, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g)
  values ('Suggested', 'protein', 1, 1, 1, 1)$$, '42501', null, 'A cannot make an own food a protein food');
select throws_ok($$insert into public.foods (name, diet_tags, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g)
  values ('Tagged', '{soy}', 1, 1, 1, 1)$$, '42501', null, 'A cannot tag an own food');
select lives_ok($$select pg_temp.add_food('Lola''s Adobo', 100, 1, 1, 1, null)$$, 'A can use the same name for an own food');

-- Changes aimed at B's foods and the catalog reach nothing. A's one own food is the only row they may touch.
select lives_ok($$
  update public.foods set kcal_per_100g = 1 where id in (select id from known);
  update public.foods set deleted = true where id in (select id from known);
  delete from public.foods where id in (select id from known);
  update public.foods set name = 'Changed' where id = 'f0000000-0000-4000-8000-000000000001';
  update public.foods set deleted = true where owner_id is null;
  delete from public.foods where owner_id is null
$$, 'changes aimed at B''s foods and the catalog run without error');
select throws_ok($$update public.foods set owner_id = null$$, '42501', null, 'A cannot move an own food into the catalog');
select throws_ok($$update public.foods set role = 'protein'$$, '42501', null, 'A cannot change a role');
select throws_ok($$truncate public.foods cascade$$, '42501', null, 'A cannot empty the foods');

reset role;
select results_eq($$select name, kcal_per_100g, deleted from public.foods where id in (select id from known) order by name$$,
  $$values ('Lola''s Adobo', 210.00::numeric(8,2), false), ('Protein bar', 400.00::numeric(8,2), false)$$, 'B''s foods are unchanged');
select results_eq($$select name, deleted from public.foods where id = 'f0000000-0000-4000-8000-000000000001'$$,
  $$values ('Test rice', false)$$, 'the catalog food is unchanged');
select is((select count(*)::int from public.meals where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 1,
  'A''s refused meals left nothing behind');
select throws_ok($$insert into public.foods (fdc_id, source_type, name, role, preparation_state,
    kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g)
  values (null, 'foundation', 'No source', 'carb', 'cooked', 1, 1, 1, 1)$$, '23514', null, 'a catalog food still needs its USDA number');
select throws_ok($$update public.foods set role = 'protein' where id = (select id from known where label = 'adobo')$$,
  '23514', null, 'not even the admin can make an own food suggestible');

-- B fixes, deletes and hides.
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "role": "authenticated"}';
select lives_ok($$update public.foods set kcal_per_100g = 200 where id = (select id from known where label = 'adobo')$$, 'B fixes a food');
select is((select f.kcal_per_100g from public.meal_items i join public.foods f on f.id = i.food_id
    where i.meal_id = 'b2000000-0000-4000-8000-000000000001'), 200.00, 'the fix reaches the meals that have it');
select lives_ok($$delete from public.foods where id = (select id from known where label = 'bar'); set constraints all immediate$$,
  'B deletes a food that no meal has');
set constraints all deferred;
select is((select count(*)::int from public.foods where id = (select id from known where label = 'bar')), 0, 'it is gone');
select throws_ok($$delete from public.foods where id = (select id from known where label = 'adobo'); set constraints all immediate$$,
  '23503', null, 'a food in a meal cannot be removed from under it');
set constraints all deferred;
select lives_ok($$update public.foods set deleted = true where id = (select id from known where label = 'adobo')$$, 'so it is hidden');
select is((select f.name || ' ' || f.kcal_per_100g from public.meal_items i join public.foods f on f.id = i.food_id
    where i.meal_id = 'b2000000-0000-4000-8000-000000000001'), 'Lola''s Adobo 200.00', 'its meals keep their name and numbers');
select lives_ok($$select pg_temp.add_food('Lola''s Adobo', 100, 1, 1, 1, null)$$, 'the name is free again');

-- At most 500 own foods, hidden ones included. B has two.
select lives_ok($$insert into public.foods (name, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g)
  select 'Food ' || n, 100, 1, 1, 1 from generate_series(1, 498) as n$$, 'B can keep 500 own foods');
select throws_ok($$select pg_temp.add_food('One more', 100, 1, 1, 1, null)$$, '54000', null, 'the 501st own food is refused');
set local "request.jwt.claims" to '{"sub": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "role": "authenticated"}';
select lives_ok($$select pg_temp.add_food('A''s soup', 100, 1, 1, 1, null)$$, 'A can add a food while B is at the limit');
reset role;
reset "request.jwt.claims";
select lives_ok($$insert into public.foods (fdc_id, source_type, name, role, preparation_state,
    kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g)
  select 990001000 + n, 'foundation', 'Catalog ' || n, 'other', 'raw', 1, 1, 1, 1 from generate_series(1, 501) as n$$,
  'the catalog has no such limit');

-- Guests get nothing.
set local role anon;
select throws_ok($$select name from public.foods$$, '42501', null, 'anon cannot read foods');
select throws_ok($$select pg_temp.add_food('Guest', 1, 1, 1, 1, null)$$, '42501', null, 'anon cannot add a food');
reset role;

-- Deleting an account removes its foods, also when they are in its meals and avoided foods.
select lives_ok($$delete from auth.users where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; set constraints all immediate$$,
  'B''s account is deleted');
set constraints all deferred;
select is((select count(*)::int from public.foods where owner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'B''s foods are gone');
select is((select count(*)::int from public.meal_items where food_id in (select id from known)), 0, 'and so are the meals that had them');
select is((select count(*)::int from public.foods where owner_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 2, 'A''s foods stay');

-- The order in which an account's tables are emptied is not fixed: a restored backup can change it. With the link from
-- meals made last, foods go first.
insert into public.meal_items (meal_id, food_id, grams)
  select 'a2000000-0000-4000-8000-000000000001', id, 100 from public.foods where owner_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set constraints all immediate;
alter table public.meals drop constraint meals_user_id_fkey;
alter table public.meals add constraint meals_user_id_fkey foreign key (user_id) references auth.users (id) on delete cascade;
set constraints all deferred;
select lives_ok($$delete from auth.users where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; set constraints all immediate$$,
  'the account is deleted when its foods go before its meals');
select is((select count(*)::int from public.foods where owner_id is not null and owner_id in
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')), 0, 'no own food is left');

select * from finish();
rollback;
