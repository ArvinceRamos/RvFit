-- RD-3: 29 foods had no fiber value, because their USDA records do not list "Fiber, total dietary".
-- 25 take it from another USDA SR Legacy record (2018-04) for the same food in the same state; the source is beside each value.
-- Four stay blank, because no such record has a value: Coconut milk, canned; Pancakes, plain; Tempeh; Vinegar, balsamic.
-- Only blank values are filled. A fresh database has no foods yet when this runs; supabase/seed.sql has the same values.
update public.foods f
set fiber_g_per_100g = v.fiber
from (values
  (2710824, 6.80), -- Avocado, raw: FDC 171706 Avocados, raw, California
  (2727574, 0.00), -- Beef top sirloin, raw: FDC 174055 Beef, top sirloin, steak, separable lean only, trimmed to 1/8" fat, all grades, raw
  (2346411, 2.40), -- Blueberries, raw: FDC 171711 Blueberries, raw
  (2346407, 2.50), -- Cabbage, raw: FDC 169975 Cabbage, raw
  (2346399, 2.10), -- Cherries, sweet, raw: FDC 171719 Cherries, sweet, raw
  (2646170, 0.00), -- Chicken breast, raw: FDC 171077 Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw
  (2646171, 0.00), -- Chicken thigh, raw: FDC 173627 Chicken, broilers or fryers, dark meat, thigh, meat only, raw
  (2684444, 0.00), -- Cod, raw: FDC 171955 Fish, cod, Atlantic, raw
  (2346385, 0.00), -- Cream cheese, regular: FDC 173418 Cheese, cream
  (2346413, 0.90), -- Grapes, green, raw: FDC 174683 Grapes, red or green (European type, such as Thompson seedless), raw
  (2346412, 0.90), -- Grapes, red, raw: FDC 174683 Grapes, red or green (European type, such as Thompson seedless), raw
  (330137, 0.00), -- Greek yogurt, plain, nonfat: FDC 170894 Yogurt, Greek, plain, nonfat
  (2514743, 0.00), -- Ground beef, 90% lean, raw: FDC 174030 Beef, ground, 90% lean meat / 10% fat, raw
  (2346388, 1.20), -- Iceberg lettuce, raw: FDC 169248 Lettuce, iceberg (includes crisphead types), raw
  (326196, 2.30), -- Kale, cooked: FDC 169240 Kale, frozen, cooked, boiled, drained, without salt
  (747693, 0.30), -- Ketchup: FDC 168556 Catsup
  (2646169, 0.00), -- Pork tenderloin, raw: FDC 168312 Pork, fresh, loin, tenderloin, separable lean and fat, raw
  (2346410, 6.50), -- Raspberries, raw: FDC 167755 Raspberries, raw
  (2684441, 0.00), -- Salmon, Atlantic, raw: FDC 175167 Fish, salmon, Atlantic, farmed, raw
  (2684443, 0.00), -- Shrimp, raw: FDC 174210 Crustaceans, shrimp, mixed species, raw (may contain additives to retain moisture)
  (2346387, 0.00), -- Sour cream, regular: FDC 171257 Cream, sour, cultured
  (2346409, 2.00), -- Strawberries, raw: FDC 167762 Strawberries, raw
  (2346404, 3.00), -- Sweet potato, raw: FDC 168482 Sweet potato, raw, unprepared
  (169828, 0.00), -- Tea, brewed: FDC 173232 Beverages, tea, herb, other than chamomile, brewed
  (334194, 0.00)  -- Tuna, light, canned in water: FDC 173709 Fish, tuna, light, canned in water, drained solids
) as v (fdc_id, fiber)
where f.fdc_id = v.fdc_id and f.fiber_g_per_100g is null;
