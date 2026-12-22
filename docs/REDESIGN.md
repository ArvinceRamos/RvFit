# Redesign critique and plan (2026-12-22)

Status: **approved 2026-12-22, all seven jobs.** The user left every choice to Claude ("you can decide what is the best for
the app") and asked for the work to continue without questions. Progress is in `docs/TASKS.md`.
`docs/PLAN.md` stays the source of truth for product and health rules.

How it was checked: every signed-in web page plus the landing and start pages, at 1,280 px and 390 px, dark, with some
light, 768 px and 1,920 px views. Test data was a throwaway local account with three weeks of meals, workouts and
weigh-ins (deleted afterwards). The phone app itself was not opened; its code was read where noted.

## Decisions (made by Claude on the user's behalf, 2026-12-22)

- **Fiber wording:** yes. Food shows "at least 20 g of 33 g" when a food has no value. This replaces the "incomplete" rule in `docs/PHASE2.md` for that one line. It is honest: the real total is never lower.
- **Own foods:** yes (RD-6). Private to each user, never used for suggestions, because their allergy tags are unknown.
- **Finish screen, week strip and Monday recap:** yes (RD-7). This changes the "out of scope" list in `docs/PHASE4.md` for these three only. Streaks, scores, badges and notifications stay out.
- **Look:** the Today mockup shown on 2026-12-22 is the target. The user said it is "really good". It is described under "Today mockup" below.

## Verdict

The app is clear, honest and tidy. It is also flat: almost all text is the same small size, the bright green is
used for everything, and nothing happens when you do something good. The three weakest points:

1. **No reward.** Finishing a whole workout gives one line: "Workout saved. Nice work."
2. **No focus.** On Food, the current tab, Add food, the Today tab, the Today badge and the bars are all the same bright green.
3. **Records have no meaning.** Today lists "Meal 1 · 672 kcal". It never says what the meal was.

## Direction: a calm coach

- **Feel:** quick, warm, sure of itself. Open it, see one number and one thing to do, do it, get a small "well done", leave.
- **Green means two things only:** the one main action, or something you earned. Not the current page, not a badge.
- **One big number per screen.** Everything else is quiet.
- **Say what it is, not what number it is:** "Oats, banana, yogurt", not "Meal 1".

## Navigation: top on a computer, bottom on a phone. No side bar

Five sections with no sub-menus fit in one row. A side bar would take about 220 px from every page, and phones would still
need the bottom bar. Reconsider only if the app grows past about seven sections.

Changes to make:

| Problem (measured) | Fix |
|---|---|
| The logo sits **4 px higher** than the menu (centre at 24 px, menu at 28 px). The logo is an inline element, so the line adds empty space under it. The landing and start pages have it too. | Make the logo link a centred flex box (`frame-shell.tsx`, `landing-nav.tsx`). |
| The header is **20 px wider than the page on each side** (logo at 64 px, page title at 84 px). It is in the screenshot too. | Put the side padding inside the 1,152 px box, as the page does. |
| Log out and the day/night switch take the best spot on every page, and are the only things in the phone header besides the logo. | Move both to Me. The phone app already does this. |
| The current page looks exactly like the Add food button. | Soft green tint, green icon and white text. Solid green stays for actions. |
| Me sits with the four daily sections. | On a computer, put Me at the far right. On a phone it stays fifth in the bottom bar. |

## Fiber: keep it, but show it in one place

It is used: the calculator sets a fiber target, people can edit it, and it shows on Food, Add food, Plan meals, Browse foods,
Me and the landing page. It **looks** unused for two reasons:

- Today leaves it out.
- 29 of 260 foods have no fiber value, including raw chicken breast, tuna and nonfat Greek yogurt. One of them turns the whole day into "Incomplete".

Deleting it would touch about 60 files, the database and saved targets, and gain little. Instead:

1. Keep the data and the target.
2. Show it on Food only, as "at least 20 g of 33 g" when a food has no value. This changes the rule in `docs/PHASE2.md` ("report the total as incomplete"), so it needs a yes.
3. Remove it from meal rows, Add food totals, Plan meals and Me. Keep it in Browse foods and in the target editor.
4. Look up the 29 missing values in USDA data. Never guess or write zero. (RD-3: 25 filled, 4 stay blank; see `docs/PHASE2.md`.)
5. Fix old text: the glossary and the landing page still describe a "Fiber slot" that UX-7 removed.

## Look

| Area | Now | Plan |
|---|---|---|
| **Text size** | 80–98% of the text on the busy phone screens is 14 px or smaller. `text-sm` appears 305 times. | 16 px for anything you read, 14 px for side notes, 12 px for chart labels only. |
| **Big numbers** | "1,004 kcal left" is 30 px, smaller than the word "Today" (36 px). | Main number 48–56 px. Page title 28 px on phones, 32 px on computers. |
| **Weights** | Four weights, with bold and semibold side by side. | Two: medium for titles and numbers, semibold for names and buttons. |
| **Spacing** | Gaps of 12, 16, 20 and 30 px between cards, depending on the page. | One set: 4, 8, 12, 16, 24, 32. Cards 16 px apart on phones, 24 px on computers. |
| **Cards** | Add food and the workout log use flatter, 12 px cards. Other pages use 22 px glass cards. | One card style everywhere. |
| **Buttons** | Underlined text does most jobs: Edit, Delete, Swap, Change, This week. | Main (green), second (outline), icon button (44 px). Underline only for links inside text. |
| **Tap size** | On Train, Edit is 26 × 20 px, Delete 44 × 20 and Swap 52 × 20. | At least 44 × 44 px everywhere. |
| **Movement** | Bars slide and numbers count. Nothing else moves. | A short tick "pop" and one finish moment. Off with reduced motion. |

## Today mockup (the target look)

Top to bottom:

1. Header as in RD-1.
2. "Today" with the date under it. At the right, seven 28 px circles M to S: logged days are soft green (`--accent-soft`), today has a green ring, the rest are outlines. Under them: "2 days logged · 0 of 4 workouts". (The strip is RD-7.)
3. Calories card: "1,004" at about 50 px, then "kcal left", and "1,345 of 2,349 eaten" at the right. A 10 px green bar. Three columns, Protein, Carbs and Fat: name, "35 g left", and a 6 px soft green bar.
4. Two cards side by side. **Meals:** title and the green Add food button; rows 52 px tall with a 22 px rounded tick, the food names ("Oats, banana, yogurt"), a 12 px line "Meal 1 · 672 kcal", and an arrow to edit. **Workout:** the day's name, "Next workout", the first two exercises with their sets, "and 3 more", and an outlined "Start workout" button at the bottom.

## Page by page

- **Today.** Good: short, one main button. Weak: "Welcome back" says nothing; macros have no bars; meals have no food names; the Workout card is half empty. Plan: big number, three macro bars, food names, one-tap "Log again" for a usual meal, workout card with its first exercises.
- **Food.** Repeats Today's totals in full, then "Prep for the day" pushes the meals down. 2.5 phone screens. Plan: fold the prep list, put Add food inside the top card.
- **Add food.** Strong: recent foods with last amounts. Weak: the "0 kcal" totals show before anything is added. Plan: hide totals until there is a food; show name and amount on two lines, not one long chip.
- **Train.** Exercises fill a narrow left strip on a computer. Up to ten recent workouts each show a red "Delete", the loudest word on the page. Plan: two columns; move Delete inside Edit; show the best set instead.
- **Workout log.** 3.2 phone screens of empty boxes. The exercise name is a drop-down, so it reads like a setting. Plan: name as a title with a Swap button; last time's numbers as grey hints in the boxes; a tick per set.
- **Progress.** The longest signed-in page after Browse foods: 5.7 phone screens and four main buttons. With no data, Steps and Sleep show 14 rows of dashes. The brightest block in the app is a mostly empty "Latest weight" tile. On phones the chart text is about 8 px, and the last label sits on the line. Past days are grey, so they look switched off, and the calorie bars have no target line. Plan: answer, chart and weigh-in first; Training and Activity folded; hide empty lists; fix the charts.
- **Week.** 2.4 phone screens, mostly "No meals saved" and "No workout logged". On a computer Sunday sits alone. Plan: seven slim rows.
- **Me.** Clear. Plan: add day/night and Log out; make Delete account a quiet row that opens the same confirmation (all done in RD-1).
- **First visit.** Good steps, but plain. Plan: end setup with "Your plan is ready", showing the target and the first workout.
- **Landing.** The best-looking page; its serif accent and glow never reach the app. 8.4 phone screens. Plan: use the serif accent once inside the app, on the finish moment.

## Making people come back

Aim for **rewarding, not addictive**. The app's own footer warns people who have had an eating disorder. A daily calorie
streak pushes people to log for the streak and to feel bad after one missed day.

| Step | Plan |
|---|---|
| **Easy start** | One tap repeats a usual meal from Today. |
| **Small win** | Ticking a meal says what it did: "+32 g protein, 10 g to go". |
| **Big win** | A finish screen after a workout: sets done, what went up since last time, workouts this week. |
| **Gentle rhythm** | A Monday-to-Sunday strip on Today: days logged and workouts done. A missed day is just blank, and nothing resets to zero. |
| **Looking back** | A short Monday recap: "4 days logged, 3 workouts, squat up 2.5 kg". |

Never: streaks that reset, praise for eating less, red for going over, leaderboards, or guilt messages. Reminders wait
until testers ask for them.

**Needs a decision:** `docs/PHASE4.md` lists streaks and notifications as out of scope, and UX-12 and UX-13 ruled out streaks
and "record" wording. The strip and recap contain no streaks or scores, but they are new features. UX-5 also removed the
"Last 7 days" card from Today; the strip brings back a small part of it.
(Decided yes, and built in RD-7; the rules are in `docs/PHASE4.md`, "Small rewards".)

## The bigger risk for a public launch

Looks are not what will lose people first. **There are 260 foods and no way to add your own.** Someone who cannot find
their lunch cannot finish the day. This has been an open question since UX-5. It should come before the habit features.
(RD-6 added own foods; the rules are in `docs/PHASE2.md`, "Own foods".)

Still required before launch, and not replaced by this redesign: the expert review (`docs/REVIEW-SHEET.md`), 3 to 5
beginner tests (`docs/BEGINNER-TEST.md`), a real phone, and a staging site. The app also has no way to see whether people
return; a weekly count from our own database would do, once the privacy page covers it.

## Jobs, in order

Each job changes the website and the phone app together where they share a screen, and ends with the usual checks.

| Job | What | Needs a decision | Model and effort |
|---|---|---|---|
| **RD-1** | Header and navigation: both alignment fixes, Me on the right, quiet current page, Log out and day/night in Me | No | Sonnet 5.6, medium |
| **RD-2** | Text sizes, spacing, one card style, buttons, 44 px taps | No | Opus 5.6, medium |
| **RD-3** | Today, Food and Add food, with food names and the fiber plan | Fiber wording | Opus 5.6, high |
| **RD-4** | Train and the workout log | No | Opus 5.6, high |
| **RD-5** | Progress, Week and charts | No | Opus 5.6, medium |
| **RD-6** | Add your own foods (needs a database change) | Yes | Opus 5.6, high |
| **RD-7** | Finish screen, week strip and Monday recap | Yes | Opus 5.6, high |

RD-1 is done when the logo, menu and Me share one centre line within 1 px, the header edges match the page edges at 390, 768,
1,280 and 1,920 px, and logging out works from Me.
