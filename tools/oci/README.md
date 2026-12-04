# tools/oci: working on Nihontabi from the OCI-ARM01 box

Copies of the helper scripts that live in `/var/lib/orca-sdlc/nihontabi-browser-env/` (outside the repo, so they are lost if that disk is lost). `docs/HANDOFF_2026-12-04_OCI.md` explains the why; this file explains how to rebuild the setup. Everything runs as user `orca-sdlc`, no root (the box has no sudo for that user and no fontconfig/fonts).

## Layout (all under /var/lib/orca-sdlc)
- `orca/workspaces/nihontabi`   the repo clone (push works through the `gh` credential helper; `firebase` and `gcloud` are logged in by the owner)
- `nihontabi-browser-env/`      `env.sh`, `bin/` (copy of these scripts), `libs/` + `fonts/` (extracted .deb files), `venv/` (Python 3.12 + Pillow)
- `nihontabi-data/{hubs,extra}` pipeline sources and files received from the PC (NOT in git); manifest: `nihontabi-data-MANIFEST.sha256`
- `nihontabi-work/C:/Users/hmath/OneDrive/Claude/japan-planner/{hubs,deploy}`  link targets for the pipeline scripts' hard-coded Windows paths
- the repo root holds a symlink `C:` -> `nihontabi-work/C:` (listed in `.git/info/exclude`). It is a CYCLE (deploy -> repo root -> `C:`), so never run a plain `firebase deploy`: `nt-deploy` / `nt-preview` move the link away and restore it.

## Rebuild from scratch (rough, from what was done on 2026-12-04)
1. Browser: `npm i puppeteer-core playwright --no-save` (ONE command, installing them separately prunes the other) then `npx playwright install chromium` (headless shell goes to `~/.cache/ms-playwright`).
2. Missing system libraries (no root): `apt-get download libatk1.0-0t64 libatspi2.0-0t64 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2t64 libxi6 libxrender1`, `dpkg-deb -x` each into `nihontabi-browser-env/libs`, and put `libs/usr/lib/aarch64-linux-gnu` on `LD_LIBRARY_PATH`.
3. Fonts (without them Chrome hangs or crashes with `SkFontMgr_FontConfigInterface ... Not implemented`): same way for `fonts-dejavu-core fonts-noto-core fonts-noto-cjk fonts-noto-color-emoji` into `fonts/`, plus a `fonts.conf` with `<dir>` pointing at `fonts/usr/share/fonts` and a `<cachedir>`; set `FONTCONFIG_FILE`.
4. `python3 -m venv venv && venv/bin/pip install pillow`.
5. Copy `env.sh` and `bin/*` from this folder (edit paths if the root differs); `chmod +x bin/*`.
6. Pipeline links: create the `nihontabi-work` tree above and `ln -s <...>/nihontabi-work/C: C:` in the repo root, then `echo 'C:' >> .git/info/exclude`.
7. Data: restore `nihontabi-data` from the backup archive (`nt-backup-pack` makes one) and check it with `nt-verify-data`.
8. Logins (done by the owner in a terminal, never in chat): `gh auth login --web --git-protocol https && gh auth setup-git`, `npx firebase-tools login --no-localhost`, `gcloud auth login --no-launch-browser`.

## Commands
| command | what it does |
|---|---|
| `nt-check [hubs]` | stamps + `check_car_plans.py` + `smoke_test --quick` per hub (default tokyo okinawa, ~4 min) |
| `nt-sweeps [hubs,csv]` | clip / overflow / narrow sweeps at 390 and 360 px + chips and dark scans (long, run in background) |
| `nt-merge` | regenerate `data/hub_*.json` from the frozen sources; output must equal the committed files |
| `nt-preview <name> [days]` | deploy the current checkout to a temporary preview channel `nt-<name>` and print its URL (never the live site) |
| `nt-deploy --yes-deploy` | pull --rebase, `nt-check`, `firebase deploy` (dry run without the flag; only when the owner says deploy) |
| `nt-verify-data` / `nt-manifest-update` | integrity check of `nihontabi-data` / rewrite the manifest after an intentional change |
| `nt-backup-pack` | one archive + SHA256 of `nihontabi-data` (same disk; copy it elsewhere to count as a backup) |

Rules that cost time before: never deploy a visual change before the owner has seen it (use `nt-preview`); develop in a `git worktree` while sweeps read the main clone; 429 "Hosting storage quota" is fixed with `node tools/mobile_checks/cleanup_local.mjs` (keeps live + newest 2).
