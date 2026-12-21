-- Food settings and Training plan share one user_preferences row but are saved apart
-- (migration 20261222010000_ux11_optional_training_answers). The upserts below are the ones the app sends.
-- Everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated', 'a@rvfit.test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated', 'b@rvfit.test');

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "role": "authenticated"}';

-- A saves food settings first.
select lives_ok($$insert into public.user_preferences (user_id, allergy_tags) values (auth.uid(), '{peanuts,dairy}')
  on conflict (user_id) do update set allergy_tags = excluded.allergy_tags$$, 'food settings save without a training plan');
select results_eq($$select experience, equipment, training_days from public.user_preferences$$,
  $$values (null::text, null::text, null::integer)$$, 'and no training answer is made up');
select lives_ok($$insert into public.user_preferences (user_id, experience, equipment, training_days) values (auth.uid(), 'beginner', 'gym', 3)
  on conflict (user_id) do update set experience = excluded.experience, equipment = excluded.equipment, training_days = excluded.training_days$$,
  'the training plan saves afterwards');
select is((select allergy_tags from public.user_preferences), '{peanuts,dairy}'::text[], 'and keeps the allergies');
select throws_ok($$update public.user_preferences set equipment = null$$, '23514', null, 'a half-filled training plan is refused');

-- B saves the training plan first.
set local "request.jwt.claims" to '{"sub": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "role": "authenticated"}';
insert into public.user_preferences (user_id, experience, equipment, training_days) values (auth.uid(), 'intermediate', 'gym', 5);
select is((select allergy_tags from public.user_preferences), '{}'::text[], 'a training plan alone has no allergies');
insert into public.user_preferences (user_id, allergy_tags) values (auth.uid(), '{soy}')
  on conflict (user_id) do update set allergy_tags = excluded.allergy_tags;
select results_eq($$select experience, equipment, training_days from public.user_preferences$$,
  $$values ('intermediate', 'gym', 5)$$, 'food settings keep the training plan');
select is((select allergy_tags from public.user_preferences), '{soy}'::text[], 'and save the allergies');

select * from finish();
rollback;
