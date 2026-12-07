# Okinawa: why the self-drive plans repeat, and what could add variety (analysis of 2026-12-07, OCI session)

Read-only analysis of `data/hub_okinawa.json`, `data/car_geo.json`, `data/car_rules.json` and the pipeline sources. Nothing on the site was changed.
Files: `modules_review.csv` (103 modules, one row each, column `owner_decision` is yours to fill), `stops_missing_gps.csv` (356 stops without GPS, sorted by importance).

## What limits the 83 self-drive plans (they use 20 places)
The builder (`scripts/build_car_plans.py`) only drives to modules that are `kind=daytrip`, have a routed road trip from Naha (`car.ok`, rate good or long), an airport route, and pass the rules in `data/car_rules.json`.

| category in the CSV | modules | meaning |
|---|---|---|
| A_DRIVABLE_USED_BY_CAR_PLANS | 20 | the pool the plans are made from; use is very uneven (the top place appears in 78 of the 83 plans, `yanbaru-hedo-kunigami` in 3, `nago-cafe-hopping` in 4) |
| B_DRIVABLE_BUT_EXCLUDED_BY_RULE | 7 | excluded on purpose by `car_rules.json` (review of 2026-12-02): sunrise, sunset (2), stargazing, `hiji-falls`, cycling, mangrove. The reason for each token is not recorded in the repo |
| B_DRIVABLE_BUT_EXCLUDED_BY_CAR_RESTRICTION | 1 | `nakijin-nago-sakura`: parking closed on weekends during the festival |
| C_DRIVABLE_ELIGIBLE_BUT_NEVER_CHOSEN | 1 | `neo-park-okinawa` passes every filter but no plan uses it; the reason is not found yet (candidate for a look at the builder's selection and `LEG_MAX`) |
| D_CITY_MODULE_NOT_A_DRIVE_DAY | 46 | city modules (38 of them have `car.ok`): by design they are city days, used in the "mix" plans by train, never as a driving destination |
| E1_BLOCKED_BY_MISSING_GPS | 12 | `car.why = no geocoded sight`: no stop of the module has GPS, so it was never routed. At least 4 look like drivable main-island places (`ryukyu-mura-onna`, `okinawa-fruits-land-nago`, `bios-no-oka-uruma`, `sashikino-onsen-nanjo`); the other 8 are islands that need a ferry even with GPS (judged from the names, not verified) |
| E2_ISLAND_OR_FERRY | 16 | no road route (islands, ferry, flight): correctly outside the self-drive plans |

The earlier statement "only 29 of 103 modules have coordinates, data is missing" was wrong: 38 + 8 of the 74 modules outside `car_geo` are excluded by design, 36 of them have no road route, and only about 4 are blocked by missing GPS.

## Levers, in order of effort
1. Fill GPS for the 4 main-island modules of E1 (small; needs coordinates checked against a second source), then route them (`build_car_routes.py`, `build_airport_routes.py` on OCI), then the pool grows from 29 to about 33 (a guess, not verified).
2. Decide on the 7 rule exclusions (owner decision; for example sunset/sunrise as an add-on to a day instead of a whole drive day would need a builder change).
3. Find why `neo-park-okinawa` is never chosen (pure investigation, no data change).
4. New destination modules (content research with sources, hours, parking, cost): the only way to add truly new places.
5. A new plan type for the ferry islands (E2 and the island part of E1) is a product decision, not a data fix.
Any regeneration changes plan ids and content: diff every plan against the live data first, run `check_car_plans.py`, have a driver review samples, look at `nt-preview` on a phone, deploy only on the owner's go.
GPS also matters outside the plans: only 39% of Okinawa stops have GPS (97-100% in the other hubs), which affects navigation links and maps; `stops_missing_gps.csv` lists 356 stops (184 sight-like by a rough rule).

## Result of the experiments (2026-12-07) and the decision taken on the owner's behalf
- Tried a picker that, when two plans cover the same new months, prefers the one with places no chosen plan has used yet (Okinawa only, scratch worktree, frozen sources untouched; the other 6 hubs stayed byte-identical). It did not help: distinct places stay 20, the top place stays in 78 of 83 plans, plans sharing >= 80% of their places with a same-length plan go 40 -> 39, only 4 plans swap, and Neo Park Okinawa is still never used because NO plan in the raw pool contains it. Month coverage was identical (144 of 144 length/airport/month cells), `check_car_plans` stayed at 0 problems. Not shipped; nothing was committed from the experiment.
- Why: a self-drive plan uses ONE place per driving day (a 15-day plan drives 14 days = 14 distinct places of the 20 in the pool; 4-7 day plans use 4-6). Two long plans therefore must share many places, whatever the picker does. The five places in 64-78 of the 83 plans (`tomigusuku-navy-tunnel-out`, `southern-peace-himeyuri`, `chinen-seifa-utaki`, `okinawa-world-gyokusendo`, `american-village-chatan`) are the south/central must-sees near the airport that the builder starts from.
- Decision: no change now. The 7 rule exclusions stay (their reasons are unknown and they came from a deliberate review); no GPS/routing work to add the 4 main-island modules (it would help mainly plans of 10+ days, whose real demand is unknown, and the new routes would have no driver review). Revisit when (a) analytics show people open long Okinawa self-drive plans, or (b) a driver can review new routes. At that point the useful work is exactly: GPS for `ryukyu-mura-onna`, `okinawa-fruits-land-nago`, `bios-no-oka-uruma`, `sashikino-onsen-nanjo`, routing them, then rebuilding the Okinawa plans with a diff against the live data.
