# AI pilot on Tokyo auto-generated plans (2026-12-07)

Owner asked whether AI should revise the script-generated ("gen") plans. Pilot scope: Tokyo only, nothing changes the days of any plan.

## Part 1: theme audit of all 390 Tokyo gen plans (read-only)
- Method: the AI (Claude) assigned the themes each of the 88 used modules really serves, judged from the Thai titles (`tokyo_module_themes_ai.json`; the data's own tags are incomplete, e.g. `shinjuku-night` has no `night` tag). Seasonal themes count only in their months (foliage Oct-Dec, sakura Mar-Apr, snow Dec-Mar). A script then scored every plan the same way: keep = at least 60% of the non-arrival days serve the plan's theme; relabel = another 1 theme covers 60% (or 2 themes 75%); drop = neither. Result per plan: `tokyo_gen_plan_audit.json`.
- Result: keep 196, relabel 189, drop 5.
- Root cause (measured): niche themes have few modules (anime 9, festival 9, park 8, night 10 of 88) but their plans are long (average 7.5-11 days), so the generator fills them with popular off-theme days while keeping the theme label. Share of plans that do NOT fit their label: anime 32/40, chill 23/26, festival 22/29, night 14/18, culture 25/36, park 10/20; versus food 10/117, shop 6/107, nature 20/124.
- Second defect (found by a Sonnet reviewer, verified): 4 plans put winter-only modules in August/October (`tokyo-g-6010` stove train in Aug, `tokyo-g-6013` Appi snow play in Aug, `tokyo-g-6021` Hakkoda juhyo in Oct, `tokyo-g-6043` Zao juhyo in Oct). The month note describes a summer/autumn activity but the day title and stops are the winter ones; some are 280-300 min one way as a "day trip".
- Three Sonnet reviewers were asked to judge plan by plan; all three wrote their own scoring scripts instead, with different rules (agreement with the final scoring: 210 of 267 overlapping plans). Their output was used only as a cross-check.

## Part 2: AI-written titles/taglines for 20 kept plans (needs owner review on preview)
- `data/plan_text.json` = {planId: {th: {title, tagline, who}, en: {...}}}, loaded by index.html after PLANS; only title/tagline/who change. Every number (days, pass days, yen, savings, month score) is copied from the existing template text; no new facts. Each "who" line says the plan is auto-built and the text written by AI.
- The site shows every gen plan in whatever month and length the visitor selects (planTitle swaps the "(month)" and day count; adaptGen rebuilds the days for another length). The AI text names one month and the original days, so it is shown only while `aiOk(p)`: the selected month is one of the plan's months (or "all months") and the plan is not rebuilt to another length. Otherwise the page shows the template text as before. Gate implemented in `pen()` and `planTitle()`; tested TH/EN for match, other month and other length.
- Observed, not changed (pre-existing on live): when viewed in another month the template title shows the selected month but the template tagline still names the plan's own month (e.g. title "(ก.พ.)", tagline "เดือนก.ย."); in English an adapted plan's title can keep the original day count.

## Suggested next steps (owner decides)
1. Script rule (cheap, deterministic): for niche themes cap the plan length to what the matching modules can fill, or drop/relabel plans below 60% fit; remove the 4 out-of-season plans or make those modules month-gated.
2. If the 20 AI texts read better on the preview: generate texts for the remaining kept plans hub by hub, same constraints.
3. Do not regenerate car plans (frozen); any change to plans visitors see goes through preview + owner's go.

## Rollout of 2026-12-07 (owner: "do all the recommendations"), branch ai-plan-text-pilot, preview only
- Theme maps for all 7 hubs: `themes_<hub>.json` ({module: {themes, only}}). Tokyo by Claude Opus; the other 6 hubs by Claude Sonnet (each module judged by hand from its title, no keyword classifier), spot-checked by Opus. "only" = the months a module's headline exists (festival, bloom, snow); a plan that uses the module outside them is hidden.
- `scripts/audit_gen_plans.py` -> `data/plan_fix.json` (hide 457, relabel 1301 of 3,097 gen plans) and `audit_<hub>.json`. Car plans untouched. Hidden mostly for events/seasons in the wrong month, e.g. Sendai Aoba Matsuri (May) or Tanabata (Aug) in February plans whose own note says 2/5 "no big festival"; Fukuoka Hakata Gion Yamakasa / Kokura Gion (July) in other months.
- index.html: `p.hideAI` removes a plan from the lists (planVisible; adapted copies keep the flag); relabel changes `p.themes` and the Thai/English theme prefix of the title.
- Coverage after hiding (plans per month, all lengths): every hub keeps >= 21 per month and >= 13 lengths; thinnest is Fukuoka June (58 -> 21; 5-7 day list 11 -> 4).
- AI texts: `data/plan_text.json` now covers all 190 Tokyo "keep" plans (20 by Opus, 170 by 3 Sonnet agents, rules in the task file), checked by `scripts/check_plan_text.py` (numbers only from the template, day count first, AI disclosure, no month name for multi-month plans): 190 pass. Opus read a sample of 8 against their days. Other hubs: not done yet.

## Owner decision 2026-12-07: fix or delete, no hidden plans
- The 457 plans are now DELETED from `data/hub_<hub>.json` (`python scripts/audit_gen_plans.py --delete`), listed with reasons in `deleted_plans.json` (restore from git if needed). `data/plan_fix.json` keeps `relabel` and the `only` month map; `hide` is empty.
- Root cause fixed in `engine/plan_engine.js`: a module with "only" months is skipped outside them (`why = "season"`). The page passes `ONLY` (from plan_fix.json) to the engine, and the generators in `engine/gen_*.js` read it too. Test: 648 engine runs (6 hubs x 12 months x 3 lengths x 3 themes) had 71 plans with an off-season day before, 0 after.
- Moving the off-season plans to the right month was checked: 151 of 443 could move, 225 combine two events with no common month, 67 have other days unfit in the new month. They were deleted rather than moved, because their texts, pass choice, costs and month notes are computed for the old month; the fixed engine builds a correct plan for any month when a visitor asks for one.
- `nt-merge` (merge_car_plans.py, all airport codes) reproduces the edited hub files byte for byte, so the deleted plans do not come back from it. Caution: `scripts/tag_foliage.py` and `scripts/build_okinawa_hub.py --plans` merge the intermediate `data/gen_*.json` files (not edited, their ids overlap between files) back into the hub files; run `audit_gen_plans.py --delete` again after them.
- Guide pages regenerated (`build_pages.py`): 13 pages no longer list deleted plans. Old links to a deleted plan open the plan picker without errors.
