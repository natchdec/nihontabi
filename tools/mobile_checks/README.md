# mobile_checks

Headless-Chrome checks used during the phone redesign (see docs/HANDOFF_2026-12-04.md, section 3).

    npm i puppeteer-core --no-save          # in a folder that will be PUPPETEER_BASE
    export PUPPETEER_BASE=$PWD CHROME_PATH=/usr/bin/chromium
    node tools/mobile_checks/clip_sweep.mjs 390 tokyo,osaka
    node tools/mobile_checks/overflow_sweep.mjs 360
    node tools/mobile_checks/narrow_sweep.mjs 390 okinawa

Env: NIHON_ROOT (repo root, default two folders above this one), PUPPETEER_BASE, CHROME_PATH, OLD_INDEX_DIR (ab_perf.mjs only).
Every script starts its own static server on the repo folder. Output "0" lines (e.g. "views with clipped content: 0") mean clean.
