# Going live: the redesign (prepared 2026-12-22)

Status: **done 2026-12-22, about 19:50 (Manila), with the user's yes.**

- Backup: `C:/Users/arvince/RvFit-backups/2026-12-22-before-redesign/` (user data: keep it private).
- rvfit-prod has all 24 migrations and 260 foods. Rows of every user table were the same before and after.
- `main` went from `944b73a` to `6438a4d`. The site showed the new version about a minute later. To go back, promote the
  deployment of `944b73a` in Vercel; it works on the new database.
- Checked live: public pages at 390 and 1,280 px with no browser errors, signed-out private pages end on log-in,
  `/api/health` 200, and GitHub CI (check, database, mobile, e2e) green.
- Not checked live: anything after signing in. There is no test account on production.

The notes below are from before the release.

## What was checked

- `main` on GitHub deploys https://rv-fit.vercel.app. All commits are on the branch `redesign-2026-12`.
- The live database (rvfit-prod, linked in the CLI) misses **five** migrations: `20261104010000_rv_safety_checks` and the four
  from 2026-12-22. It also needs `supabase/seed.sql` for 80 more foods.
- `supabase db push --linked --dry-run --include-seed` lists exactly those five and the seed.
- Rehearsed on a throwaway local database with the live version's structure, its 180 foods and one existing user: each
  migration took under a second, no user row changed, and foods went from 180 to 260 with no duplicate names. Loading the
  food list twice changed nothing. Deleting the account still removed everything.
- The live version's own database tests pass on the new structure, except three in `01_privileges` that changed on purpose for
  own foods. So the old site keeps working between the steps, and after a rollback.

## Steps, in this order

1. **Back up the live database** to `C:/Users/arvince/RvFit-backups/2026-12-22-before-redesign/`. The files hold user data:
   keep them private and out of git.
   - `npx supabase db dump --linked -f <folder>/schema.sql`
   - `npx supabase db dump --linked --data-only -f <folder>/data.sql`
   - Stop if either file is empty.
2. **Update the live database:** run the dry run again, then `npx supabase db push --linked --include-seed`. Stop if the dry run
   lists anything else, or if a migration fails.
3. **Check it:** `npx supabase migration list --linked` shows all 24 on both sides, and `/api/health` is 200.
4. **Push the code:** `git push origin main`. Vercel deploys in about a minute. CI runs beside it.
5. **Check the site:** `/api/health`, the landing page, log-in, and that signed-out `/dashboard` and `/meals/settings` go to log-in.
   Then the user signs in and checks Today, Food, adding an own food, Train and Progress.

## If something goes wrong

- **The site is broken:** Vercel → Deployments → the last good one → Promote to Production. The old code works on the new database.
- **A migration fails:** it is undone as a whole. Do not push the code. Fix it forward in a new migration.

## Not covered

- Staging (rvfit-staging) was not updated or checked.
- The phone app needs a new build to get the redesign. Its old version keeps working on the new database.
- The launch gates in `docs/PLAN.md` are still open: the expert review and the beginner tests.
