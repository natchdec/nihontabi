# Performance: measurements and the next big step (2026-12-08)

## Measured (headless Chrome 159 on OCI, 390x844; "4x" = CPU throttled 4x)
- index.html: 1,486 KB raw / 409 KB gzip; the inline app script is 669 KB, inline JSON blocks ~460 KB (photos 132, passcat 98, passth 69, dmaps 64, events 54, xpass 46), inline PlanEngine 87 KB, CSS 85 KB.
- Hub data (data/hub_<hub>.json): 7.6-12.3 MB raw / 0.7-1.4 MB gzip; generated-plan day details are 55-65 %, car plans 1.2-2.3 MB. JSON.parse of a hub file takes ~25 ms unthrottled, so parsing the data is not the bottleneck.
- Start page (Tokyo), no throttle: ~850 DOM nodes, layout ~160 ms, style ~120 ms, total main-thread tasks ~1.4 s. At 4x: LCP ~4.0-4.9 s.
- Maps were the biggest single cost: done on 2026-12-08 (maps start only near the screen): plan page long tasks ~7.3 s -> ~4.0 s at 4x. The city start page shows its map at once, so it did not change there.

## What is left and why it was not done yet
The remaining main-thread time is mostly parsing/compiling the 1.5 MB HTML with the 669 KB inline script. An external, versioned `js/app.js` would let browsers keep both the file and the compiled code (V8 code cache) between visits; inline scripts get neither.
It was not done because ~20 tools read code or constants from index.html directly: scripts/build_pages.py (run daily by the price bot), build_pages2.py, en_hash.py, stamp_data.mjs, smoke_test.mjs, engine/gen_*.js and regen_replacements.js (PASSWIN, PAIRS, NORTH_ORDER live inside the app script), tools/mobile_checks/*, make_okinawa_maps.py, split_atlas.py, to_webp.py.

## Suggested way to do it (as its own project)
1. Keep index.html as the single source the tools read; add a build step (run by stamp_data.mjs, i.e. also by the bot) that copies the app script into js/app.<hash>.js and writes a deploy copy of index.html with `<script src>` into a `public/` folder; point firebase.json "public" at it.
2. Add /js/** to the service worker's cached paths (offline) and give it an immutable cache header.
3. Then, optionally, load generated-plan day details per hub only when a plan is opened (the listing would need plan summaries without days; planVisible/planMaxMin/cost lines use days today).
4. Measure on a real mid-range Android and an iPhone before and after; headless numbers include software map rendering.

## Done 2026-12-09 (branch perf-external-js, not deployed yet): step 1 + 2
- `scripts/build_web.mjs` (run by `stamp_data.mjs`, and `--check` verifies it, so nt-check/nt-preview/nt-deploy/smoke/the bot all cover it) generates `index.web.html` (746 KB instead of 1.5 MB) and `js/app.<hash>.js` (PlanEngine copy + app script, 776 KB). `index.html` stays the single source every tool reads; the two generated files are committed.
- `firebase.json`: `index.html` is in `ignore`, `/` and `/index.html` are rewritten to `/index.web.html`; `/js/**` is immutable for a year; `sw.js` caches `/js/` too. The smoke server maps `/` to `index.web.html` the same way. The price-bot workflow also `git add`s `index.web.html js`.
- Checked: smoke tokyo + okinawa pass; Firebase hosting emulator with `index.html` removed from the deploy set serves the generated page on `/`, `/index.html` and `/?hub=..`, and the js file with the immutable header. NOT checked: the real deploy (ignore + rewrite on production) and any real phone.
- Measured with `tools/mobile_checks/ab_perf.mjs` (headless Chrome, 4x CPU, 1.6 Mbit, Tokyo, 4 runs each, medians): first visit ready 13.9 s -> 13.8 s, long tasks 5.5 s -> 5.3 s (small); repeat visit (`WARM=1`) ready 5.9 s -> 5.0 s (-16 %).
- Not done: step 3 (per-hub plan day details loaded on demand).

## Step 3 (per-hub plan day details on demand) measured on 2026-12-09 and NOT done
- Real cold load of the live site (headless Chrome, Firebase serves brotli): Tokyo ~2.5 MB over 57 requests; hub_tokyo.json is only 238 KB of that (Okinawa 275 KB). Biggest other items: plans.json 229 KB, maplibre (unpkg) 207 KB, plan_text.json 181 KB, app.js 177 KB, gtag 164 KB, modules.json 155 KB, firestore 109 KB, images 0.5-1 MB.
- Day fields that could move out of the hub file: `season` (~40 % of the raw file) is display-only; `transit`/`passUsed` are also read by listing/pass/cost code. Even moving season+transit only cuts hub gzip 864 -> 339 KB (Tokyo), i.e. ~100-300 KB brotli on the first visit, while ~30 code paths read p.days synchronously (data is loaded with sync XHR). Gain is small, risk is high: not worth it now.
- Cheaper candidates if more speed is wanted: load plan_text.json / firestore / gtag later (after first render), self-host or defer maplibre until a map is near the screen (it already starts lazily), smaller photos. Each needs its own measurement.
