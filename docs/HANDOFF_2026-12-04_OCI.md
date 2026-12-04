# Nihontabi: work now runs on OCI-ARM01 (2026-12-04)

Reply to the owner in Thai. This file supersedes section 2 of `HANDOFF_2026-12-04.md` (the "OCI cannot push / no browser" notes are obsolete). Rules in section 0 of that file still apply (no secrets in chat, honest test reports, headless Chrome is not a real iPhone, Firebase free plan only).

## Where things are (all outside the repo unless noted)
- Repo clone: `/var/lib/orca-sdlc/orca/workspaces/nihontabi` (user `orca-sdlc`, push works through `gh` credential helper; `firebase` and `gcloud` are logged in by the owner; scope of the gh token is wider than needed: `repo`, `workflow`, `gist`, `read:org`; never touch `.github/workflows`).
- Environment dir: `/var/lib/orca-sdlc/nihontabi-browser-env`: `env.sh` (PATH with venv + gcloud, `FONTCONFIG_FILE`, `LD_LIBRARY_PATH`, `CHROME_PATH`), `libs/` and `fonts/` (extracted from .deb files, no root), `venv/` (Python 3.12 + Pillow), `bin/nt-check`, `bin/nt-sweeps`, `bin/nt-deploy`.
- Always `source /var/lib/orca-sdlc/nihontabi-browser-env/env.sh` first. In the repo run `npm i puppeteer-core playwright --no-save` in ONE command (installing them separately prunes the other). Chrome = Playwright `chromium_headless_shell-1255` (Chrome 159).
- Pipeline source data (`japan-planner/hubs/`) is expected at `/var/lib/orca-sdlc/nihontabi-data/hubs/` (EMPTY until the owner uploads it from OneDrive). The scripts hard-code `C:/Users/hmath/OneDrive/Claude/japan-planner/...`: the repo root holds a symlink `C:` (hidden through `.git/info/exclude`) pointing at `/var/lib/orca-sdlc/nihontabi-work/C:`, whose `japan-planner/hubs` and `japan-planner/deploy` link to the data dir and to the repo. Run pipeline scripts from the repo root. The pipeline scripts were NOT run on OCI yet.

## Commands
- `nt-check [hubs]` stamps + `check_car_plans.py` + `smoke --quick` per hub (default tokyo okinawa, ~4 min).
- `nt-sweeps [hubs,comma]` clip/overflow/narrow sweeps at 390 and 360, chips and dark scans (long, run it in the background).
- `nt-deploy --yes-deploy` pull --rebase, nt-check, firebase deploy. Without the flag it is a dry run. Only deploy when the owner says so. On a 429: `node tools/mobile_checks/cleanup_local.mjs` (keeps live + newest 2; owner-authorised; DELETE verified to work), then deploy again.
- Do not edit the repo while a sweep or smoke run is reading it: develop in `git worktree add /var/lib/orca-sdlc/<name> -b <branch> main` and run tools with `NIHON_ROOT=<worktree> PUPPETEER_BASE=<repo clone>`.

## Gotchas found on OCI
- No fonts and no fontconfig made Chrome hang (old build) or crash the renderer (`SkFontMgr_FontConfigInterface ... Not implemented`). Fonts from .deb files fix it.
- The `C:` symlink forms a cycle (`C:` -> japan-planner/deploy -> repo root -> `C:`). Firebase's glob followed it and counted 134,018 files, then failed. `nt-deploy` moves the link out during deploy and puts it back. Never run `firebase deploy` by hand without doing that.
- `--hub=<x>` makes hub x the first hub, and only the first hub runs the self-drive builder step. Sapporo failed there because the test picked the 4 first listed stops (~160 km apart); now it picks the first stop plus its 3 nearest.
- Gateway browser tools (`browser_*`) and attach-by-consent did not work for this session; use puppeteer on the machine.

## State after this round (main = merge of 4 branches, deployed 2026-12-04 08:14 GMT)
Deployed and live-checked (headless Chrome, 0 JS errors): price-page tables fit phones (`table.cmp.fit`), one-line "(c) OpenStreetMap contributors" under plan maps, short plan cards on the home page, smoke test fix for Sapporo. NOT checked on a real iPhone. Old Hosting versions were cleaned (kept live + newest 2 per site).

## Open items
1. Owner: look at the live site on an iPhone (short cards, price tables, how-to button, OSM credit). Known trade-offs: the price bar in the 4th column of the cheapest/median table is squeezed to a thin tick; the "match" badge is hidden with the card cover on phones.
2. Perf (big, risky, NOT started): split drive plans out of `hub_*.json` (7-14 MB raw per hub), move inline data out of `index.html`, font weight/subset, async hub switch, lazy Firebase SDK. Measure first with `tools/mobile_checks/ab_perf.mjs`; changing the data layout also changes `merge_car_plans.py` and the smoke test.
3. Owner: upload `japan-planner/hubs/` to `/var/lib/orca-sdlc/nihontabi-data/hubs/` if car plans and photos should be rebuilt on OCI; human items from the old handoff (embassy number, native check of Japanese phrases, driver review, Travelpayouts, ~225 missing photos).
4. Revoke when no longer needed: `gh auth logout`, `firebase logout`, `gcloud auth revoke` (the token is stored in plain text under the `orca-sdlc` home).

## Pipeline test on OCI (2026-12-04, after `hubs/` was uploaded from the PC)
- Uploaded: `/var/lib/orca-sdlc/nihontabi-data/hubs` (401 MB; tokyo osaka nagoya sendai fukuoka sapporo okinawa + osaka_far + _templates + OSRM caches) and `extra/untracked-imgs` (360 webp of batches p15-p26, none referenced by name in `data/*.json`).
- All pipeline steps RUN on OCI (okinawa: build + fill + mix + merge + check in ~20 s because the OSRM cache is complete; `check_car_plans.py` = 0 problems; the build was byte-identical on a second run, but that second run started from the first run's output). Tested only in a scratch worktree + a COPY of `hubs/`; nothing was committed.
- But the output does NOT equal the committed `data/hub_*.json`: merge-only from the uploaded sources changes all 7 hub files (car plans only: mostly `en.title` "Highlights around the city" -> "City highlights"; osaka also airport and base differences). A fresh build of okinawa differs too (only 17 of 83 plan objects identical, same ids).
- Likely cause (consistent with timestamps, not proven): the uploaded sources were generated 2026-12-02 08:33-08:35 (+0700), BEFORE commit `e0fb625` (11:00) changed `build_car_plans.py`, `build_car_mix.py`, `merge_car_plans.py` and `data/car_rules.json`. So either the PC has newer sources elsewhere, or the committed data came from a run whose sources were not kept.
- Consequence: do NOT commit the merge output of these sources. To make OCI the source of truth you must either find the newer `hubs/` on the PC, or regenerate everything with the current scripts and review the plans (content will differ from what is live; the driver review in the old handoff still applies).

### Correction: the FULL pipeline on OCI reproduces the committed data almost exactly (same day, later test)
The "merge-only" test above was the wrong test (old sources + new scripts). Running the whole sequence from the docs on a fresh COPY of the uploaded `hubs/` with the current scripts (`build_car_plans` x13 specs, `--fill`, `build_car_mix`, `merge_car_plans`, `check_car_plans`; 3 min 50 s total, OSRM cache complete; no script edits needed) gives, compared per plan with the committed `data/hub_*.json`:
- tokyo 0 and fukuoka 0 plans differ; okinawa 1 of 359; sendai 6 of 687; osaka 3 (+4 ids swapped); sapporo 13 (+27/28 ids swapped); nagoya 18 (+33/34 ids swapped). Total 41 of 3,754 plans (1.1%), all self-drive plans. Non-plan hub fields, `photos` and `dmaps` are identical for all 7 hubs. `check_car_plans` on the rebuilt data: 521 car plans, 0 problems (committed: 519).
- Example: `sendai-car-sdj-26` is committed with Matsushima first, the rebuild picks Shiroishi-Zao. Commit `e0fb625` mentions "Matsushima etc. back" (place rules), so this may be rule-related; NOT proven. The PC owner session confirmed there are no newer sources than the uploaded ones.
- Rule of thumb: the committed `data/hub_*.json` stay authoritative. Never commit regenerated data without a per-plan diff against them; the 41 baseline differences will show up in every regeneration, so review them before treating OCI output as the new source of truth (driver review still applies).

### FINAL: how the committed car-plan data is reproduced on OCI (verified byte-identical, 2026-12-04)
The PC owner session traced what happened on 2026-12-02 (+0700): full `build_car_plans.py` 07:54 -> `--fill` 08:33 -> `build_car_mix.py` + `merge_car_plans.py` + `check_car_plans.py` 08:35 -> merge re-run after 3 edits of `merge_car_plans.py` (08:36-08:36:43) -> `apply_review_fixes.py` (a scratch script, NOT in the repo) edited `data/hub_*.json` and `i18n_en.json` directly at 10:45 -> commit `e0fb625` 11:00. No build/merge ran after 08:36:43. So the uploaded sources (08:33-08:35) ARE the sources of the committed data.
- `merge_car_plans.py` replaces all car plans from the sources (idempotent w.r.t. existing car plans), but the plan ORDER of tokyo and osaka depends on `PYTHONHASHSEED` (set iteration). `PYTHONHASHSEED=5` reproduces the committed order of both (other seeds do not; seeds 0-40 tested).
- The committed English text differs from the sources only by "City highlights" -> "Highlights around the city" (442 strings in `plan.en`; done by the 10:45 script).
- `nt-merge` (in `nihontabi-browser-env/bin`) does: merge with seed 5 + that replacement + `check_car_plans` + stamp check, then prints `git status`. Result: all 7 `data/hub_*.json` byte-identical to the committed files (0 of 3,752 plans differ; order identical).
- Rebuilding the SOURCES from scratch on OCI (`build_car_plans` + `--fill`) is deterministic (12 seeds gave identical bytes for sendai) but does NOT reproduce the PC's sources (41 plans differ in nagoya/sapporo/sendai/osaka/okinawa; the fill step depends on the state left by earlier steps). Treat the uploaded `hubs/` car_plans/car_mix files as FROZEN INPUTS: do not regenerate them unless a change of plans is intended, and then review the plan diff (driver review still applies).
- This supersedes the two sections above ("NOT equal" and "Correction") on the question "does the pipeline reproduce the committed data": the merge stage does, exactly.
