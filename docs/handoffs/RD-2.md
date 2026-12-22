# Handoff: RD-2, one look on every page

Read `docs/handoffs/redesign.md` first (how the run works, watch-outs, tools), then `docs/REDESIGN.md` ("Direction", "Look").

## Status

RD-1 is done and committed: the header lines up with the page, Me sits at the right, Log out and day/night are on Me, the
current page is a soft green tint, and Delete account is one quiet row. An e2e test checks the alignment at four widths.

## The job

Text sizes, spacing, one card style, buttons and 44 px taps on every signed-in page, web and phone. No page is
rearranged: RD-3 to RD-5 do that. Put the sizes in shared classes in `src/app/globals.css` (and `mobile/src/theme` and
`mobile/src/components/ui.tsx`), then use those, so later jobs inherit them.

- `text-sm` appears about 305 times. Text people read becomes 16 px; side notes stay 14 px. Do not swap them all blindly.
- Main numbers 48 to 56 px, page titles 28 px on phones and 32 px on computers. Two weights.
- Gaps only 4, 8, 12, 16, 24 and 32 px; cards 16 px apart on phones, 24 px on computers. `gap-[30px]` goes.
- The five flat cards (`rounded-xl border border-line bg-card`) in the meal builder, suggestions panel and workout log become `.card`.
- An icon button class (44 px) for Edit, Delete and similar actions. Underlines only for links inside text.
- The `.segmented` tabs get the same soft tint as the menu.

## Watch for

- Bigger text makes pages longer. e2e tests limit the height of Today and Me (Me: 1.5 phone screens, and it is close to it). Tighten the layout instead of raising a limit.
- Contrast stays at 4.5:1 for text in both themes. Fit Green is never text on a light page.
- The landing, log-in and guest pages share some classes. Check they did not change by accident.
- RD-1's phone tab bar colour and Delete row were not looked at in the running phone app. Look at them here.

## Then

Write `docs/handoffs/RD-3.md` for Today, Food and Add food.
