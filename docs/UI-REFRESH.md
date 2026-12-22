# UI refresh of the signed-in app

Local only. No deployment. No new features. This is a visual and layout change.
Jobs: UI-1 to UI-4 in `docs/TASKS.md`. `docs/PLAN.md` stays the source of truth for product rules and the palette rule.

## Decisions (made by the user)

- **Width.** Signed-in pages use `max-w-6xl` (1152px) by default. Login, sign-up, forgot and reset password, and the guest calculator flow (`/`, `/start`, `/calculate`, `/manual`, `/results`) stay narrow (`max-w-xl`).
- **Layout.** Card grids and side-by-side layouts. One column on phones. The header nav is one slim row.
- **Theme.** Dark by default; light mode added in UI-5 (header sun/moon toggle, first visit follows the device, choice kept in this browser). Tokens, not colour classes, across the whole app, set with colour tokens in `src/app/globals.css`. No hard-coded `zinc`, `stone`, `lime` or `white` colour classes in signed-in screens (about 401 classes in 33 files today).
- **Off-white.** `#FEF9F5` is the chosen white token. `docs/PLAN.md` line 411 allows this "if chosen"; it is now chosen. `docs/PHASE5.md` still says `#FFFFFF` and must be updated before the Phase 5 jobs.

## Width change in code

`AuthFrame` (`src/components/auth-frame.tsx`) currently defaults to `max-w-xl` and takes `wide`. UI-2 flips the default: signed-in pages (`showNav`) are wide; pages without `showNav` stay narrow. Remove the `wide` prop once nothing needs it. Keep the change small.

## Colour tokens

Define in `globals.css` (`@theme inline` plus `:root`). Use semantic names so no page names a colour directly.

| Token | Value | Use |
| --- | --- | --- |
| `--color-page` | `#161A18` (soft charcoal; `#000000` in UI-5, `#111413` until AU-27; no pure black anywhere, at the user's request) | Page background, flat (the UI-5 glow was removed in UI-7 at the user's request). Black is still the text colour on Fit Green. |
| `--color-card` | `#222624` (was `#1C1C1C`) | Cards (as 62% glass), header, inputs |
| `--color-accent` | `#AFFA00` | Primary buttons, progress bars, rings, active nav, focus ring |
| `--color-accent-soft` | `#CFED89` | Soft fills, hover on accent |
| `--color-ink` | `#FEF9F5` | Text on dark |
| `--color-muted` | grey, about `#A3A3A3` | Body and secondary text. Must pass 4.5:1 on `#1C1C1C` |
| `--color-line` | `#FEF9F5` at about 10% | 1px card and input borders |

Added in UI-3 and UI-4 (all in `globals.css`; the whole app is dark, there is no light theme):

| Token | Value | Use |
| --- | --- | --- |
| `--color-warn` / `--color-warn-bg` | `#FBBF24` / amber at 12% | Over-target bars and warning text |
| `--color-danger` / `--color-danger-bg` / `--color-danger-edge` | `#F87171` / red at 12% / red at 40% | Errors and the delete section |
| `--color-danger-fill` / `--color-on-danger` | `#F87171` / black | "Delete everything" button |
| `--color-field` / `--color-edge` | `#1B1F1D` (was `#0D0D0D`) / `#FEF9F5` at 40% | Inputs and their borders |
| `--color-selected` / `--color-selected-edge` | Fit Green at 12% / Fit Green | Chosen option |
| `--color-track` | `#333333` | Bar tracks, disabled buttons |
| `--color-accent-text` | `#AFFA00` | Fit Green used as text (dark backgrounds only) |

Light mode (UI-5): `[data-theme="light"]` overrides the tokens. Page `#FEF9F5`, card `#FFFFFF`, ink `#111111`, muted `#52525B`, borders black at 10% and inputs black at 50%. Fit Green stays a fill with black text; `--color-accent-text` becomes dark green `#3F6212` because Fit Green is never text on a light background. Warn `#92400E`, danger `#B91C1C`. Theme is set before paint by a small script in `src/app/layout.tsx`; the toggle is `src/components/theme-toggle.tsx`.

UI-7 Progress tiles: the Latest weight tile is a solid Fit Green card with black text (16.5:1); its change chip is white on black (21:1) in both themes; the workouts ring uses `--color-accent-text` on `--color-track` (13.4:1 on the dark card, 7.0:1 dark green on the light card).

UI-5 contrast (both themes; measured over the old glow, so the flat page is the same or better; body text 4.5, borders and bars 3), all pass: dark ink 12.6–17.7, muted 5.2–7.4, Fit Green text 10.4–13.1, danger 5.2–6.2, input border 3.7; light ink 17.0–18.6, muted 7.0–7.6, dark-green accent text 6.4–7.0, warn 6.5–7.1, danger 5.7–6.5, input border 3.9–4.0. Earlier UI-4 figures (flat black page) were (ratios; body text needs 4.5, borders and bars 3): ink on page 20.1, ink on card 16.3, muted on card 6.8, muted on page 8.3, Fit Green on page 16.5, Fit Green on card 13.4, black on Fit Green 16.5, black on Fit Green 40% 16.1, warn on card 10.2, danger on card 6.2, danger on its tint 5.2, black on danger fill 7.6, muted on track 5.0, input border on card 3.7, input border on page 3.5.

### Colour rules

- Fit Green is **text only on `#000000` or `#1C1C1C`**. Never on a light background.
- Text on a Fit Green fill is always black (`--color-page`).
- Fit Green 40% (`#CFED89`) is a fill or hover, not text on dark body copy.
- Body text 4.5:1 or better. Large text and UI borders 3:1 or better. Focus rings visible on both black and `#1C1C1C`.
- Colour is never the only signal (keep text or icons on warnings and errors).
- Do not copy RedSun text, assets or branding. Structure only.

## Style notes

- Fonts: the existing Geist sans and mono (`next/font`, already loaded locally). Headings weight 500, large sizes. Body in `--color-muted`. No new font request.
- **Cards:** 20–24px radius, 1px `--color-line` border, `--color-card` fill (translucent is optional), optional soft inner glow. One shared card class or small component, not copy-paste.
- **Buttons:** about 15px radius. Primary: solid accent fill, black text. Secondary: translucent dark pill with a faint accent border and ink text. One shared class each.
- **Inputs:** `--color-card` or slightly lighter fill, 1px line border, ink text, accent focus ring.
- **Grid:** 3 columns with a 24px gap (`.card-grid`, since RD-2) on large screens (`lg`), 2 on medium where it fits, 1 on phone.
- **Activity ring:** an inline SVG ring in accent on `--color-card`, used where a "progress toward today's target" number already exists (Dashboard). No new data, no chart library.

## Header

One slim row: logo on the left, nav items, Log out on the right. Active item has an accent fill with black text.

**AU-64 (audit 2026-10-24, section 3):** five sections in `src/lib/nav.ts`: Today (`/dashboard`, also lit on `/week`), Food (`/meals`, also `/foods`), Train (`/workouts`), Progress (`/progress`), Me (`/profile`, also `/preferences`). Addresses did not change. From 768px they sit in the header row with Log out. Under 768px the header keeps only Log out, and a solid tab bar (`.tab-bar`, `--tab-bar-space`) sits at the bottom of the screen; pages and the meal builder's sticky Save bar leave room for it. The Menu dropdown from AU-14 is gone. Food has Today / Plan / History tabs (`?view=upcoming|past`), Browse foods and Food settings links; Train marks the Next up day; Progress runs weigh in, weight numbers, chart and History, calories for the last 7 days, check-in, workouts; Today links to the Week page.

**RD-1 (docs/REDESIGN.md, 2026-12-22):** Me sits at the right edge of the header. Log out and the day/night switch moved to Me; guest pages keep the switch in the header. The current page is a soft green tint (`--selected`) with a green icon, not solid Fit Green, on web and phone. The header's side padding is inside its width, so it lines up with the page.

**RD-3 (docs/REDESIGN.md, 2026-12-22):** Today is calories left (`.metric-main`, a 10 px bar, three macros with a 6 px bar in `--accent-soft`), then Meals and Workout side by side. A meal is named after its foods (`mealName`), with "Meal 1 · 550 kcal" under it, in rows of 52 px (`min-h-13`) with a 22 px `.tick`. Food shows what is left, Add food and the day's fiber in one card, and "Prep for the day" is folded under the meals. A right column that sticks uses `lg:top-20`, clear of the 57 px header.

**RD-4 (docs/REDESIGN.md, 2026-12-22):** Train has two columns from 1,024 px: the next workout, then the other days and one Recent workouts card with a best set per row. Swap sits beside the exercise's name and its choices open under it. In the workout log the exercise's name is a `.section-title` with Swap at the right; from 768 px the details are at the left of the card and the sets at the right. A set row is a `.tick` with its number, the boxes, and Remove at the far end, so a tick never lands on Remove. Last time's numbers are placeholders in `--muted`.

**RD-5 (docs/REDESIGN.md, 2026-12-22):** Progress is the answer, the weight chart and the weigh-in form (its button is the only `.btn-primary`), then the check-in, one Your weight card with History folded in it, and the 7 days of calories. Training and Activity are closed `<details>`: the row is a `.card` and the cards sit under it, never inside it. A list with nothing in it is left out. Chart words are normal 12 px text over a plot that stretches (`vector-effect="non-scaling-stroke"`), and the latest value sits right of the last point. Bars: now is `--accent`, earlier is `--accent-text` at 60%, empty is a 2 px `--track` line, the target is a dashed `--ink` line, and numbers go under the bars. Week is one card of seven rows (`divide-y`), today with `--selected`. This replaces the UI-7 Fit Green weight tile.

**RD-6 (docs/REDESIGN.md, 2026-12-22):** The own-food form is one `.card`, at most `max-w-xl`: name, grams, then the numbers two by two. In Add food it takes the place of the meal, which keeps its state. A food's second line comes from `foodKind` ("Protein · Cooked", or "Your food"). In a search list, an action such as "Add “lumpia” as your own food" is the last option, with a plus.

**RD-7 (docs/REDESIGN.md, 2026-12-22):** The finish screen is the one place with a title larger than `.page-title` (`.finish-title`, 48px, 72px from 768px) and the one place in the app with the landing page's serif, for its last word (`src/app/serif.ts`). Its one movement is `.set-mark`: a mark per set lights up in order, in under a second, and is still with reduced motion. The week strip is seven 28px circles in Today's title row, 12px letters: `--accent-soft` for a logged day, a 6px dot for a workout, a `--selected-edge` ring for today. Each day has words for a screen reader. On phones the date beside it is short ("Tue, Dec 22"), with "Hi Sam" on its own line. A tick made on the page pops once (`.tick-pop`). The recap is one `.tile` line under the title.

## Layout per page

All pages: one column on phones. Keep every existing form, field, action and safety wording. Move things, do not remove them.

| Page | Layout |
| --- | --- |
| Dashboard `/dashboard` | 3-column card grid: target, today's calories and macros (with ring), weight trend, workouts this week, next workout, quick links. Cards that exist today stay; they are only rearranged. |
| Week `/week` | Grid of day cards (Mon–Sun, 3 columns on large screens). Each day card shows meals and workout for that day, read-only. |
| Workouts `/workouts` | Grid of day cards for the plan, with swap controls inside each card. Recent workouts list in its own card. |
| Workout log new/edit | Two columns: form on the left, last-session and progression prompts on the right. |
| Meals `/meals` | Keep the current two-column layout; restyle only. |
| Meal new/edit | Keep the current two-column layout; restyle only. |
| Progress `/progress` | Two columns: weigh-in form and trend summary on the left; chart, history and workouts-per-week on the right. |
| Profile `/profile` | Two columns: current target (calories, macros, age last entered) on the left; edit form on the right. Delete my account section full width below, in its own card. |
| Food library `/foods` | Two columns: search and filters on the left; results list on the right. |
| Preferences `/preferences` | Two columns: preference form on the left; allergen notice and avoided foods on the right. |

Narrow pages (login, sign-up, forgot and reset password, guest flow) keep their layout. They get the dark tokens only if they share `AuthFrame`; the guest flow must still read correctly. Confirm in UI-4.

## Job split

- **UI-2:** width default, header, Dashboard, Week, Workouts as card grids. Add the shared card and button classes and the token definitions these pages need.
- **UI-3:** Progress, Profile, Food library, Preferences side by side.
- **UI-4:** apply tokens to every remaining screen, remove leftover hard-coded colour classes, contrast check, tsc, lint, tests, hands-on walkthrough.

Note: tokens are first defined in UI-2 so UI-2 and UI-3 pages are already dark. UI-4 sweeps whatever is left and verifies.

## Phase 5 link

The Phase 5 landing page must use these same tokens so the visitor sees one look when they cross into the app. Before P5 jobs: update `docs/PHASE5.md` (`#FFFFFF` → `#FEF9F5`) and add the P5 jobs to `docs/TASKS.md`. Open Phase 5 questions to ask the user one at a time: 3D library or hand-drawn canvas ribbon; fake-data preview panels or real screenshots.

## Acceptance checks

UI-2 to UI-4 are done when:

- Signed-in pages are 1152px wide at a laptop size; login, sign-up and the guest flow are still narrow.
- Dashboard, Week and Workouts show a 3-column card grid on large screens and one column on a phone. No horizontal page scroll at 375px.
- Progress, Profile, Food library and Preferences are side by side on large screens and stacked on a phone.
- The header nav is one row at laptop width.
- Signed-in screens contain no hard-coded `zinc`, `stone`, `lime` or `white` colour classes; colours come from the tokens. (Check with a search.)
- Contrast: body text, muted text, buttons, borders, focus rings and error text all meet the ratios above. Record the checked pairs in the UI-4 report.
- Fit Green appears as text only on black or `#1C1C1C`. Text on Fit Green fills is black.
- No feature, field, wording or data rule changed. The age confirmation and account-deletion confirmation are still there.
- `npx tsc --noEmit`, `npm run lint` and `npm test` pass. `npm run build` only with the dev server stopped. Never `supabase db reset`.
- Hands-on walkthrough with a throwaway user only: log in, visit every page, one action per page (weigh-in, save a meal, swap an exercise, edit profile), at laptop and phone width. Never touch arvinceramos14@gmail.com.

## Risks

- A dark theme touches 33 files. The risk is missed spots (white inputs on dark, unreadable placeholders, native selects and date pickers). UI-4 searches for leftovers and checks forms by hand.
- Native controls (select, date, number spinners) may stay light. Set `color-scheme: dark` on the document and check them.
- Eight nav items need a plan for phones. Sideways scroll is the V1 choice.
- Wider pages make long text lines. Keep paragraph text to about 65–75 characters wide inside cards.

## Design system (AU-9 to AU-12)

Shared classes in `src/app/globals.css`. Use these instead of long class strings.

- **Text and gaps (RD-2).** 16px with no class for anything people read; `.side-note` (14px, muted) for dates, units and hints; `text-xs` for chart labels only. `.page-title` (28px, 32px from 768px), `.group-title` (24px), `.section-title` (20px). `.metric-main` (48px, 56px from 768px) for the one main number of a page, `.metric` (30px) for other leading numbers. Two weights: medium for titles and numbers, semibold for names and buttons. Gaps are 4, 8, 12, 16, 24 or 32px; cards sit in `.card-grid` (16px, 24px from 768px).
- **Taps (RD-2).** Pages in `FrameShell` have the `.app` class, which sets 16px words and a 44px minimum on buttons, fields, chips and segmented controls through the `--control-*` variables. The landing and log-in pages are outside it and keep their sizes. `.btn-icon` is a 44px square for Edit, Delete and similar row actions (add `aria-label` and `title`). `BackLink` is the way back on inner pages. Underline only links inside text. `.badge` is a soft tint, because solid Fit Green is for actions.

- **Surfaces (AU-28).** `.card` is frosted glass like the landing PreviewFrame: 62% card tint, 18px blur, 140% saturation, `--glass-edge` border, soft shadow. Padding is 16px on phones and 24px from 768px. Also `.card-danger`, `.tile` (a block inside a card; never nest a card in a card). `.surface-float` is glass too: sticky headers and the guest card. `.dropdown` (the food search list) is solid and lies above everything on the page except the header. Phones keep the glass with a 12px blur; only `prefers-reduced-transparency` makes these surfaces solid.
- **No pure black (AU-27).** Text on Fit Green is `#141A0F`, text on red is `#1F1414`, shadows use `rgb(8 12 10 / x)`, light-theme ink is `#1B1F1D`. Older notes in this file that say "black" now mean these soft values.
- **Auth pages (AU-22).** Log in, sign-up and the password pages are always dark (`.landing`), with a top bar (RvFit. and Back to home, no theme toggle) and one glass `.card` at 28px radius with a mono pill label.
- **Controls.** `.field` (12px, 44px tall where it fits), `.btn-primary`, `.btn-secondary`, `.btn-ghost` (nav pills; `aria-current="page"` fills it), `.btn-danger`, `.btn-danger-outline`, `.btn-sm`. `.segmented` for unit and range toggles (the chosen one has the menu's soft tint), `.chip` for round pickers, `.choice` for option cards. Selected state comes from `aria-pressed` or a checked input, not a colour class.
- **Messages.** `.alert-danger`, `.alert-warn`, `.alert-success`; always with words.
- **Focus.** One ring for every link, button and control: 2px `--focus` (lime on dark, dark green `#3F6212` on light, 3:1 or better on both).
- **Light mode (AU-44, replaces the `#FEF9F5` page).** Light is the dark theme flipped: sage page `#F3F5F1`, white frosted cards, fields `#F7F8F5` sunk slightly below the card, sage muted `#525A55` and track `#E2E7DF`, shadows and lines tinted `rgb(27 31 29)`, and a faint ink hairline on cards. The ribbon uses `mix-blend-mode: multiply` in light, so its glow shows as soft green streaks. Contrast on the page, glass card, field and glow: ink 14.1+, muted 6.0+, accent text 6.0+, danger 5.5+, input edges 3.2 (50% ink is the floor for 3:1).
- **Radius.** 10px small buttons, 12px controls and tiles, 14px buttons, 22px cards, 28px the floating auth card.
- **Ribbon (AU-29, changed in AU-77 on 2026-10-25).** It lives in the root layout behind every page and is not restarted on navigation. `ribbonRoute` and `ribbonRuns3D`: only the landing page (scrolls through its stops) and the auth pages (hero pose) run the three.js scene. Every other page (the app pages, and the public pages such as /start, /privacy and /glossary) has no ribbon at all: the moving canvas under the frosted cards jumped on phones while scrolling, and the user then asked for no ribbon there at all because it looks cleaner. The fine lines stay sharp at every landing stop (the user asked to keep the detail); after the hero the ribbon only dims (`bright`, 0.55 on wide screens, 0.35 on phones) and sits on the preview side on wide screens. Small height-only resizes (the phone address bar) no longer redraw the canvas. 3D runs when motion is allowed, WebGL 2 works and data saver is off; below 1024px it runs the lite scene (1x pixels, fewer segments, about 30 fps, camera pulled back). Otherwise the static CSS ribbon stays.
- **Before you start (AU-77, 2026-10-25; replaces the AU-41 and AU-42 honest-estimates scroll story and its 3D ring, scale and sliders).** The user found the scroll story too much like the roadmap. Below the roadmap there is now a still section: on the left the heading and the plan's honest-estimates line as a large quote with a lime rule (word for word), on the right five native `<details>` questions in a near-solid panel (`.faq-panel`, no blur). One column on phones. Answers reuse only sentences the app already shows (`src/lib/landing-faq.ts`, tested); no new health wording.
