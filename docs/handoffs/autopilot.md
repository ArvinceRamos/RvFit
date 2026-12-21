# Autopilot status: UX-11 to UX-15

Started 2026-12-22. The user approved all of these jobs and their plans, and wants no questions. One coordinator chat starts one session per job, checks it, marks TASKS and commits locally. No push, deploy or hosted database.

- Commits: one per job, see `git log` and docs/TASKS.md.
- Next job: UX-15 (handoff: docs/handoffs/UX-15.md).
- Models: Opus 5.5. UX-12, 14 medium; UX-13, 15 high.
- Choices: recorded per job in docs/TASKS.md.
- Blocked: nothing yet. UX-15 needs 3 to 5 beginners and an expert review; those stay for the user.

## Rules for each job session

- The job is approved and the user is away. Ask nothing, decide yourself, report each choice with its reason.
- Do not push, deploy, or run `supabase db push`, `config push` or `db reset`. Throwaway local users only; delete them after.
- Do not commit, edit docs/TASKS.md or start other sessions.
- Keep the colours, type and cards, the same calories every day, and the 18+ and account-deletion confirmations. Add nothing outside the job.
- Up to three fixes for a failing check. Never weaken a test; change one only when its behaviour was meant to change.
- Stop any servers you started.

## Shared facts

- Report with evidence: https://claude.ai/artifact/R124GbsBHnxraMenPFzapH (private; use the artifacts read tool). It is long: read only your issues.
- Screen words are Today, Food, Train, Progress, Me. Addresses stay `/dashboard`, `/meals`, `/workouts`, `/progress`, `/profile`. `mobile/src/lib/routes.ts` maps web addresses to phone screens.
- Web and phone share `src/lib`. A new signed-in web page must be in the matcher in `src/proxy.ts` (a test checks).
- A web form that calls a server action needs `.catch(...)` (src/lib/not-sent.ts).
- Use Node 22: `%LOCALAPPDATA%/nvm/v22.23.4`. The default `node` is older. No Python. Most files use CRLF; `globals.css` uses LF.
- `npm run build` and the full checks only with no dev server running. Local Supabase needs Docker.
- e2e: after one build, run `E2E_PORT=3101 npx playwright test --project=phone --output=<folder>` and `E2E_PORT=3102 ... --project=desktop` side by side (about 5 minutes). Never four at once. Tests share one user; a click before the page is live is lost, so use `toPass`.
- Phone preview: launch config `mobile` (port 8081) at 390 px. Start it when no tests run; the first load takes over a minute.
- Keep error text outside the `<label>`.
- Hosted databases still need: the food seed, and migration `20261222010000_ux11_optional_training_answers.sql` before the new code goes live.
