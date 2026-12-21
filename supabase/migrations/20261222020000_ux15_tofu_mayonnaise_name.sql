-- UX-15: the food listed as "Mayonnaise" is USDA's tofu mayonnaise (FDC 167695): no egg, about half the
-- calories of the usual kind. Someone with an egg allergy could plan it and then eat regular mayonnaise.
-- Give it its real name. Regular mayonnaise (FDC 171009, tagged egg) comes with supabase/seed.sql.
-- A fresh database has no foods yet when this runs, so nothing changes there; the seed has the new name.
update public.foods
set name = 'Tofu mayonnaise'
where fdc_id = 167695 and name = 'Mayonnaise';
