-- The food catalog from supabase/seed.sql: every food has what the planner and the allergy filter need.
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- Users' own foods (RD-6) are in the same table and are not part of the catalog.
create temporary view catalog as select * from public.foods where owner_id is null;

select cmp_ok((select count(*)::int from catalog), '>=', 260, 'the catalog has the 180 first foods, the 79 everyday ones and regular mayonnaise');
select is_empty($$select name from catalog where role in ('protein', 'carb', 'fat') and portion_class is null$$,
  'every protein, carb and fat food has a portion class');
select is_empty($$select name from catalog where role = 'other' and portion_class is not null$$, 'other foods have none');
select is_empty($$select name from catalog f where source_type = 'sr_legacy' and created_at > '2026-12-01'
  and not exists (select 1 from public.food_measures m where m.food_id = f.id)$$, 'every new food has a common measure');

-- Everyday words find something.
select is_empty($$select word from unnest(array['milk', 'sugar', 'juice', 'cereal', 'noodles', 'sausage', 'ham', 'burger', 'pizza', 'soda', 'cheese', 'bread']) word
  where not exists (select 1 from catalog where name ilike '%' || word || '%')$$, 'everyday foods can be found');

-- Sugar, soda and other sweets are never protein, carb or fat foods, so they are never suggested or planned.
select is_empty($$select name from catalog where name ~* '(sugar|soda|juice|syrup|jam |cookie|cake|doughnut|ice cream|chocolate, milk)'
  and name !~* 'unsweetened' and role <> 'other' and name not ilike 'pancake%'$$, 'sweets and sweet drinks are other foods');

-- Allergy tags for foods whose name says what is in them.
select is_empty($$select name from catalog where name ~* '(^milk[ ,]|cheese|yogurt|ice cream|butter,|^cream|evaporated|condensed)'
  and name !~* '(peanut butter)' and not 'dairy' = any (diet_tags)$$, 'dairy foods are tagged');
select is_empty($$select name from catalog where name ~* '(^egg[ ,]|egg, cooked|pancake|ranch|^mayonnaise)' and not 'egg' = any (diet_tags)$$, 'egg foods are tagged');
select is_empty($$select name from catalog where name ~* '(bread|bagel|burger bun|pasta|spaghetti|macaroni|ramen|pizza|burger|cookie|cake|cracker|doughnut|nugget)'
  and not 'gluten' = any (diet_tags)$$, 'wheat foods are tagged');
select is_empty($$select name from catalog where name ~* '(tilapia|milkfish|sardine|salmon|tuna|^cod|fish sauce)' and not 'fish' = any (diet_tags)$$, 'fish is tagged');
select is_empty($$select name from catalog where name ~* '(chicken|beef|pork|ham[, b]|bacon|sausage|hot dog|luncheon|burger$|pepperoni|meat sauce)'
  and not 'meat' = any (diet_tags)$$, 'meat is tagged');

-- "Mayonnaise" is the usual kind, with egg (UX-15). The tofu kind says so in its name.
select is((select fdc_id from catalog where name = 'Mayonnaise'), 171009::bigint, 'Mayonnaise is regular mayonnaise, and the tofu kind is named Tofu mayonnaise');

-- Fiber (RD-3): only foods with no USDA value for the same food and state stay blank.
select results_eq($$select name from catalog where fiber_g_per_100g is null order by name$$,
  array['Coconut milk, canned', 'Pancakes, plain', 'Tempeh', 'Vinegar, balsamic'], 'only four foods have no fiber value');
select is((select fiber_g_per_100g from catalog where name = 'Raspberries, raw'), 6.50, 'a filled value is the USDA one');

select * from finish();
rollback;
