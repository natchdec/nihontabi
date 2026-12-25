/*
 * PlanEngine — automatic day-by-day trip planner for the Japan trip planner.
 *
 * EDIT ONLY engine/plan_engine.js: index.html holds a generated copy, and scripts/stamp_data.mjs overwrites that copy from this file.
 *
 * Pure, deterministic, dependency-free. Works as CommonJS (node) and as a browser
 * global (window.PlanEngine). Code is English; Thai appears only in user-facing strings
 * and in the regexes that read the (Thai) module database.
 *
 *   PlanEngine.generate(opts, data)        -> plan object (see README.md)
 *   PlanEngine.listPassOptions(hubId, data) -> passes usable from that hub
 *   PlanEngine.fromHubFiles({...})          -> data adapter for the JSON files in data/
 *   PlanEngine.fromPageGlobals({...})       -> data adapter for index.html globals
 *   PlanEngine.formatPlanText(plan)         -> readable Thai text of a plan
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PlanEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VERSION = "1.0.0";
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const MONTH_TH = { jan: "ม.ค.", feb: "ก.พ.", mar: "มี.ค.", apr: "เม.ย.", may: "พ.ค.", jun: "มิ.ย.", jul: "ก.ค.", aug: "ส.ค.", sep: "ก.ย.", oct: "ต.ค.", nov: "พ.ย.", dec: "ธ.ค." };
  const HUB_TH = { tokyo: "โตเกียว", osaka: "โอซาก้า", sendai: "เซนได", nagoya: "นาโกย่า", fukuoka: "ฟุกุโอกะ", sapporo: "ซัปโปโร", okinawa: "โอกินาวา" };
  const THEME_TH = { sakura: "ซากุระ", foliage: "ใบไม้เปลี่ยนสี", shop: "ช้อปปิ้ง", food: "สายกิน", nature: "ธรรมชาติ", onsen: "ออนเซ็น", snow: "หิมะ & ฤดูหนาว", photo: "ถ่ายรูป/วิวสวย", festival: "เทศกาล/อีเวนต์", culture: "ประวัติศาสตร์/วัฒนธรรม", night: "ไนต์ไลฟ์/ซาเก", anime: "อนิเมะ/ป๊อปคัลเจอร์", park: "สวนสนุก", chill: "ชิลๆ เดินน้อย" };
  const THEMES = Object.keys(THEME_TH);
  // run = max consecutive long days before a rest/city/short day; maxMin = default one-way cap
  const PACE = {
    relaxed: { run: 1, maxMin: 120, cityShare: 0.4, label: "สบาย ๆ" },
    normal: { run: 2, maxMin: 180, cityShare: 0.25, label: "ปกติ" },
    packed: { run: 3, maxMin: 240, cityShare: 0.1, label: "แน่น" }
  };
  const LONG_MIN = 120;                       // a day trip with >= 120 min one-way is a "long" day
  const MONTH_FIT = { 5: 1.25, 4: 1.0, 3: 0.7, 2: 0.4 };
  const THEME_FIT = [0.4, 1.0, 1.25, 1.4];  // 0.7 -> 0.4 (2026-12-07): with a theme chosen, off-theme days must lose to on-theme ones unless the month makes them clearly better    // by number of matched user themes (0..3+)
  const DEFAULT_YEN_PER_POINT = 5000;         // 1 quality point is worth ~¥5,000 of transport
  const MAX_AUTO_WINDOW = 21;                 // ignore IC cards / 28-day products in auto mode
  const PASS_USE_BONUS = 1.0;                 // selection-only bonus (x fare) for covered trips inside a window

  // Shared tables: the page and the plan generators (engine/gen_*.js, scripts/plan_costs.mjs) read them from here, not from two copies.
  // PASSWIN: pass id -> o: [[days, price], ...], c: consecutive days; PAIRS: minutes between two places; NORTH_ORDER: order along the Tohoku line.
  const TABLES = {
    PASSWIN: {"all_shikoku_rail_pass":{"o":[[3,15000],[7,23000]],"c":true},"jrh_hokkaido_rail_pass":{"o":[[5,22000],[7,28000],[10,37000]],"c":true},"hokuriku_arch_pass":{"o":[[7,35000]],"c":true},"hokuriku_area_pass":{"o":[[4,7000]],"c":true},"ise_kumano_wakayama_area_tourist_pass":{"o":[[5,16500]],"c":true},"jrp_national":{"o":[[7,53000],[14,80000],[21,100000]],"c":true},"jre_eastpass_new":{"o":[[5,35000],[10,50000]],"c":true},"jre_east_south_hokkaido":{"o":[[6,40000]],"c":true},"jr-kyushu-all-kyushu-rail-pass":{"o":[[3,21000],[5,23000],[7,25000]],"c":true},"jr-kyushu-northern-kyushu-rail-pass":{"o":[[3,14000],[5,16000]],"c":true},"jr-kyushu-southern-kyushu-rail-pass":{"o":[[3,11000]],"c":true},"jre_tokyo_wide":{"o":[[3,16000]],"c":true},"jre_tohoku_south_hokkaido":{"o":[[6,32000]],"c":true},"jr_west_all_area_pass":{"o":[[7,26000]],"c":true},"kansai_wide_area_pass":{"o":[[5,12000]],"c":true},"kansai_hiroshima_area_pass":{"o":[[5,17000]],"c":true},"kansai_hokuriku_area_pass":{"o":[[7,19000]],"c":true},"kansai_sanin_area_pass":{"o":[[7,18000]],"c":true},"sanyo_sanin_area_pass":{"o":[[7,23000]],"c":true},"jrh_sapporo_furano_area":{"o":[[4,11000]],"c":true},"jrh_sapporo_noboribetsu_area":{"o":[[4,10000]],"c":true},"setouchi_area_pass":{"o":[[7,22000]],"c":true},"takayama_hokuriku_area_tourist_pass":{"o":[[5,19800]],"c":true},"donichi-eco-kippu":{"o":[[1,620]],"c":false},"chugoku_ichibata_matsue_izumo_bus_pass":{"o":[[2,3000]],"c":false},"chugoku_tottori_matsue_pass":{"o":[[3,4000]],"c":true},"enoden-noriorikun":{"o":[[1,800]],"c":false},"kanazawa_loop_bus_1day":{"o":[[1,800]],"c":false},"kansai_mini_pass":{"o":[[3,3000]],"c":true},"kintetsu-rail-pass":{"o":[[1,1900],[2,3700],[5,4900]],"c":false},"enoshima-kamakura-freepass":{"o":[[1,810]],"c":false},"hakone-freepass":{"o":[[2,6000],[3,6400]],"c":false},"fuji-hakone-pass":{"o":[[3,11100]],"c":false},"r2_greater_tokyo_pass":{"o":[[5,6500]],"c":false},"kobe_tourism_smart_passport":{"o":[[1,2500]],"c":false},"kyoto_subway_bus_1day":{"o":[[1,1100]],"c":false},"kyoto_subway_1day":{"o":[[1,800]],"c":false},"keihan_kyoto_osaka_sightseeing_pass":{"o":[[1,1650]],"c":false},"sunq-pass-kyushu":{"o":[[3,8500],[4,15000]],"c":true},"fukuoka-city-subway-1day-ticket":{"o":[[1,640]],"c":false},"kumamoto-city-tram-pass":{"o":[[1,500]],"c":false},"nagasaki-city-bus-passplus":{"o":[[1,850]],"c":false},"kyushu_kamenoi_beppu_yufuin_passes":{"o":[[1,1100],[2,2800]],"c":false},"okinawa_yui_rail_passes":{"o":[[1,1000],[2,1800]],"c":false},"okinawa_bus_pass_1day":{"o":[[1,2900],[3,5000]],"c":false},"osaka_amazing_pass":{"o":[[1,3500],[2,5000]],"c":false},"nankai_koyasan_world_heritage_ticket":{"o":[[2,3980]],"c":true},"r2_tobu_furatto_ryomo_free_pass":{"o":[[3,2440]],"c":false},"shikoku_iyotetsu_matsuyama_passes":{"o":[[1,700]],"c":false},"shikoku_kochi_tram_1day":{"o":[[1,500]],"c":false},"nikko-pass-all-area":{"o":[[4,8000]],"c":true},"nikko-pass-world-heritage-area":{"o":[[2,3000]],"c":true},"r2_toei_metro_1day_combined":{"o":[[1,1100]],"c":false},"r2_toei_1day_pass":{"o":[[1,700]],"c":false},"greater-tokyo-pass":{"o":[[5,6500]],"c":true},"r2_tourist_pasmo":{"o":[[28,1000]],"c":false},"r2_tokyo_combination_ticket":{"o":[[1,1720]],"c":false},"tateyama_kurobe_alpine_route":{"o":[[10,14900]],"c":false}},
    PAIRS: { "fukushima-iizaka|yonezawa": 40, "fukushima-iizaka|sendai-matsushima": 30, "fukushima-iizaka|shiroishi-zao-fox": 15, "sendai-matsushima|shiroishi-zao-fox": 20, "aizu-wakamatsu-ouchijuku|kitakata": 25, "yamagata-yamadera-ginzan|yonezawa": 35, "ichinoseki-geibikei|morioka-hiraizumi": 15, "kakunodate-tazawako|nyuto-onsen": 50, "akita-city|kakunodate-tazawako": 50, "akita-city|oga-peninsula": 60, "aomori-city|hachinohe": 45, "hachinohe|morioka-hiraizumi": 40, "goshogawara-stove-train|hirosaki": 45, "yokohama|kamakura-enoshima": 35, "kamakura-enoshima|odawara-yugawara": 60, "odawara-yugawara|hakone": 25, "hakone|atami-izu": 50, "odawara-yugawara|atami-izu": 25,
    "yokohama|hakone": 85, "yokohama|odawara-yugawara": 55, "atami-izu|izu-shuzenji-ito": 60, "kamakura-enoshima|atami-izu": 75, "nikko|ashikaga-sano-utsunomiya": 45,
    "nikko|kinugawa-ikaho": 40, "karuizawa|nagano-zenkoji-obuse": 40, "gala-yuzawa|minakami-tanigawa": 25, "kawagoe|chichibu": 100, "nagano-zenkoji-obuse|matsumoto-castle": 60 },
    NORTH_ORDER: ["fukushima-iizaka", "shiroishi-zao-fox", "sendai-matsushima", "aizu-wakamatsu-ouchijuku", "kitakata", "yonezawa", "yamagata-yamadera-ginzan", "zao-juhyo", "tsuruoka-haguro", "naruko-onsen", "ichinoseki-geibikei", "tono", "morioka-hiraizumi", "hachimantai-appi", "nyuto-onsen", "kakunodate-tazawako", "akita-city", "oga-peninsula", "hachinohe", "aomori-city", "hakkoda-juhyo", "hirosaki", "goshogawara-stove-train"]
  };
  // Theme inference rules, used by the page too (PlanEngine.MT_RULES).
  const MT_RULES = {
    snow: [/หิมะ|snow|สกี|ski|juhyo|น้ำแข็ง|Gala|Hakkoda|Zao|เคงอน|Kegon|ต้นไม้น้ำแข็ง/i, 9],
    photo: [/วิวฟูจิ|Fuji|Chureito|ชมวิว|วิว|ถ่ายรูป|sunset|Skytree|Observatory|ทะเลสาบ|Lake|torii|กระเช้า|ropeway|Illumination|ไฟประดับ/i, 5],
    culture: [/วัด|ศาล|ปราสาท|Temple|Shrine|Castle|ซามูไร|เมืองเก่า|Toshogu|Senso-ji|Zenkoji|มรดกโลก|Chusonji|Hiraizumi|Ouchi-juku|Kakunodate|Yamadera|Kura|kura|โรงเหล้า|samurai/i, 5],
    night: [/ไนต์|Golden Gai|Omoide|Izakaya|อิซากายะ|ซาเก|sake|Sake|Kabukicho|ย่านกลางคืน|Night|night|ยามค่ำ|กลางคืน|ผับ|บาร์/i, 3],
    anime: [/Akihabara|Pok[eé]mon|Nakano|อนิเมะ|เกม|Gundam|Otome|Sanrio|Ghibli|Animate|Mandarake|Jump|Pokemon|ฟิกเกอร์|โอตาคุ/i, 2],
    chill: [/คาเฟ่|ชิล|สบาย ๆ|สบายๆ|Kichijoji|Inokashira|Daikanyama|เดินน้อย|พักผ่อน|แช่ออนเซ็น|Onsen|ออนเซ็น|สวน|เรือ/i, 6],
    festival: [/เทศกาล|Matsuri|Festival|Illumination|ไฟประดับ|Setsubun|Lantern|Enburi|Namahage/i, 8],
    sakura: [/ซากุระ|sakura|cherry|ฮานามิ|hanami/i, 3]
  };
  const RX_SAKURA = /ซากุระ|sakura|cherry|ฮานามิ|hanami/i;
  const RX_SNOW = /หิมะ|snow|สกี|ski|น้ำแข็ง|juhyo|ไอซ์|ice/i;
  const RX_FEST = /เทศกาล|matsuri|festival|ไฟประดับ|illumination|พลุ|fireworks|มัตสึริ/i;
  const RX_EVT = /festival|matsuri|เทศกาล|lantern|illumination|setsubun|ไฟ/i;
  const RX_EST = /ประมาณ|ควรเช็ค|estimate|approx/i;
  const RX_JR_ROUTE = /shinkansen|ชินคันเซ็น|\bJR\b|limited express|ด่วนพิเศษ/i;
  const RX_NEG = /ไม่|not|except|ยกเว้น/i;
  const HUB_EN = { tokyo: "Tokyo", osaka: "Osaka", sendai: "Sendai", nagoya: "Nagoya", fukuoka: "Fukuoka", sapporo: "Sapporo", okinawa: "Okinawa" };
  const RX_GENERIC_STOP = /^(jr|station|สถานี|ร้าน|มื้อ|lunch|dinner|breakfast|hotel|โรงแรม|check|เช็ค|กลับ|return|เดิน|walk|ออก|shinkansen|limited|ขึ้น|นั่ง|ไป|ถึง|ฝาก|ซื้อ|กิน|ชิม|พัก|ช้อป|เที่ยว)/;

  // ------------------------------------------------------------------ small utils
  const yen = n => "¥" + Math.round(n || 0).toLocaleString("en-US");
  const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const round = (x, d) => { const k = Math.pow(10, d || 0); return Math.round(x * k) / k; };
  const shortT = m => String((m && (m.title || m.id)) || "").split(/[:：–—(（]/)[0].trim();
  const minsOf = m => (m && ((m.fromHub && m.fromHub.minutes) || (m.fromUeno && m.fromUeno.minutes))) || 0;
  const fareOf = m => (m && m.fare && +m.fare.singleRT) || 0;
  // extraCost = local costs a pass does not cover. Synthesized away-* modules copy their whole fare
  // into extraCost, so for them it is not an "extra" and is ignored (would double count).
  const extraOf = m => { const x = (m && !m.away && m.passes && +m.passes.extraCost) || 0; return x && x >= fareOf(m) && fareOf(m) > 0 && isSynth(m) ? 0 : x; };
  // hub modules generated by script copy the whole fare into extraCost (identical numbers): not a real extra
  const isSynth = m => !!(m && m.fromHub && m.passes && +m.passes.extraCost === fareOf(m));
  const isEnd = m => m && (m.kind === "arrival" || m.kind === "departure");
  const isCity = m => m && m.kind === "city";
  const scoreOf = (m, mo) => (m && m.months && m.months[mo] && +m.months[mo].score) || 0;
  const noteOf = (m, mo) => (m && m.months && m.months[mo] && m.months[mo].note) || "";
  const passName = p => String((p && p.n) || "").replace(/\s*[(/].*$/, "").trim() || (p && p.id) || "";
  const hav = (a, b) => {
    const R = 6371, r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  const parseGps = s => {
    if (Array.isArray(s) && s.length >= 2 && isFinite(s[0]) && isFinite(s[1])) return [+s[0], +s[1]];
    const x = String(s || "").match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    return x ? [+x[1], +x[2]] : null;
  };
  const stopKey = name => String(name || "").toLowerCase().replace(/\(.*?\)|（.*?）/g, " ")
    .replace(/[^a-z0-9ก-๙]+/g, " ").trim().split(/\s+/).slice(0, 2).join(" ");

  // ------------------------------------------------------------------ per-data preparation (cached)
  const PREP = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  function prep(data) {
    if (PREP && PREP.has(data)) return PREP.get(data);
    const MOD = data.MOD || {}, events = data.events || [];
    const P = { themes: {}, pos: {}, keys: {}, star: {}, cov: {}, spot: {}, red: {}, dist: {}, planFreq: data.planFreq || {}, group: {} };
    (data.PASSCAT || []).forEach(p => { if (p && p.id) P.group[p.id] = p.g || ""; });
    Object.keys(MOD).sort().forEach(id => {
      const m = MOD[id];
      P.themes[id] = inferThemes(m, events);
      const pp = (data.pos && data.pos[id]) || parseGps(m._center) || parseGps(m.geo) || centroid(m);
      if (pp) P.pos[id] = pp;
      const st = (m.day && m.day.stops) || [];
      const ok = k => k.length >= 5 && !RX_GENERIC_STOP.test(k);
      P.keys[id] = [...new Set(st.map(s => stopKey(s.name)).filter(ok))];
      P.star[id] = [...new Set(st.filter(s => s.star).map(s => stopKey(s.name)).filter(ok))];
      P.spot[id] = st.filter(s => ok(stopKey(s.name)) && !/station|สถานี|airport|สนามบิน|hotel|โรงแรม|ที่พัก/i.test(s.name)).map(s => parseGps(s.gps)).filter(Boolean);
    });
    if (PREP) PREP.set(data, P);
    return P;
  }
  function centroid(m) {
    const st = (m && m.day && m.day.stops) || [];
    const pts = st.filter(s => s.star).map(s => parseGps(s.gps)).filter(Boolean);
    const use = pts.length ? pts : st.map(s => parseGps(s.gps)).filter(Boolean);
    if (!use.length) return null;
    return [use.reduce((a, p) => a + p[0], 0) / use.length, use.reduce((a, p) => a + p[1], 0) / use.length];
  }
  function inferThemes(m, events) {
    const st = (m.day && m.day.stops) || [];
    const main = [m.title, m.pitch].join(" ");
    const rest = [m.day && m.day.must].concat(st.map(x => x.name + " " + (x.hi || ""))).concat(m.closures || []).join(" ");
    const out = (m.themes || []).slice(), add = [];
    Object.keys(MT_RULES).forEach(k => {
      const rx = MT_RULES[k][0], need = MT_RULES[k][1];
      const g = x => (String(x).match(new RegExp(rx.source, "gi")) || []).length;
      let n = 3 * g(main) + g(rest);
      if (k === "festival" && events.some(e => e.city === m.id && RX_EVT.test((e.name || "") + (e.th || "")))) n += 8;
      if (k === "chill" && minsOf(m) * 2 > 240) n = 0;
      if (k === "snow" && scoreOf(m, "jan") >= 4 && /หิมะ|snow/i.test(JSON.stringify(m.months || {}))) n += 3;
      if (n >= need && !out.includes(k)) add.push([n, k]);
    });
    add.sort((a, b) => b[0] - a[0] || cmpStr(a[1], b[1]));
    return out.concat(add.slice(0, 4).map(x => x[1]));
  }

  // ------------------------------------------------------------------ pass coverage
  // Returns null or {src, conf}. src: flag | ok | cover | xpass | derived.
  // o (optional): in auto/none mode, coverage whose fare baseline is a different (JR) route is ignored
  function coverOf(data, P, pid, id, o) {
    const r = coverRaw(data, P, pid, id);
    return r && o && o.strategy !== "select" && r.conf === "route" ? null : r;
  }
  function coverRaw(data, P, pid, id) {
    const key = pid + "|" + id;
    if (key in P.cov) return P.cov[key];
    const m = (data.MOD || {})[id];
    let r = null;
    if (m) {
      const ps = m.passes || {};
      const cv = (data.cover || {})[pid];
      const inCover = cv && (cv.full || []).includes(id);
      if (isEnd(m)) {
        // airport legs count only when the data explicitly lists them (cover.full / passes.ok)
        if (inCover) r = { src: "cover", conf: cv.confidence === "unverified" ? "unverified" : "verified" };
        else if ((ps.ok || []).includes(pid)) r = { src: "ok", conf: "verified" };
      } else if (pid === "jre_eastpass_new" && ps.jrEast === true) r = { src: "flag", conf: "verified" };
      else if (pid === "jre_tokyo_wide" && ps.tokyoWide === true) r = { src: "flag", conf: "verified" };
      else if (inCover) r = { src: "cover", conf: cv.confidence === "unverified" ? "unverified" : "verified" };
      else if ((ps.ok || []).includes(pid)) r = m.away ? awayOk(data, pid, m, cv) : { src: "ok", conf: "verified" };
      else if ((((data.xpassCover || {})[pid]) || []).includes(id)) r = { src: "xpass", conf: "verified" };
      else if (cv && (cv.partial || []).some(x => x && x.m === id)) r = { src: "partial", conf: "partial" };
      else if (pid === "jrp_national" && !(data.cover || {}).jrp_national && (ps.jrEast === true || ps.tokyoWide === true))
        r = { src: "derived", conf: "derived" };   // hub without a national-pass cover map (Tokyo): JR East lines are JR lines
    }
    // a partly covered route: `pay` = yen of the day's fare still paid with this pass, `none` = the counted fare is not covered at all (scripts/set_partial_pay.py)
    const pt = r && ((data.cover || {})[pid] && data.cover[pid].partial || []).find(x => x && x.m === id);
    if (pt && pt.none) r = null; else if (pt && pt.pay != null) r = { src: r.src, conf: pt.unsure ? "unverified" : r.conf, pay: pt.pay };
    // a non-JR pass credited with a fare that the module prices on JR / Shinkansen: saving may be overstated
    if (r && r.conf !== "derived" && !isEnd(m) && P.group[pid] && P.group[pid] !== "jr" &&
      RX_JR_ROUTE.test(((m.fromHub || m.fromUeno || {}).route || "") + " " + ((m.fare || {}).note || ""))) r = { src: r.src, conf: "route", pay: r.pay || 0 };
    P.cov[key] = r;
    return r;
  }
  const covYen = (cov, fare) => (cov ? Math.max(0, fare - (cov.pay || 0)) : 0); // the part of a day's fare that the pass really pays
  // Synthesized away-* modules list passes valid at the destination; the hub's curated cover map says
  // whether the pass also works from this hub. Explicit exclusions win; otherwise the claim is unverified
  // unless the cover text names the destination.
  function awayOk(data, pid, m, cv) {
    if (!cv) return { src: "ok", conf: "unverified" };
    const segs = (cv.away || []).map(String), hub = HUB_EN[data.hubId] || "";
    if (hub && segs.some(t => t.includes(hub) && RX_NEG.test(t))) return null;
    const txt = segs.join(" | ");
    if (hub && /เท่านั้น|\bonly\b/i.test(txt) && !txt.includes(hub)) return null;
    const name = String(m.away).toLowerCase();
    const named = segs.some(t => t.toLowerCase().includes(name) && !RX_NEG.test(t));
    return { src: "ok", conf: named && cv.confidence !== "unverified" ? "verified" : "unverified" };
  }
  function partialWhy(data, pid, id) {
    const cv = (data.cover || {})[pid];
    const p = cv && (cv.partial || []).find(x => x && x.m === id);
    return p ? (p.why || "ครอบคลุมบางส่วน") : "";
  }
  function hubPasses(hubId, data) {
    const cat = data.PASSCAT || [], win = data.PASSWIN || {}, cover = data.cover || {};
    return cat.filter(p => p && p.st === "active" && win[p.id] && ((p.h || []).includes(hubId) || cover[p.id]))
      .sort((a, b) => cmpStr(a.id, b.id));
  }

  function listPassOptions(hubId, data) {
    if (!data || !data.MOD) return [];
    const P = prep(data), ids = Object.keys(data.MOD).sort();
    return hubPasses(hubId || data.hubId, data).map(p => {
      const covered = ids.filter(id => !isEnd(data.MOD[id]) && coverOf(data, P, p.id, id));
      const conf = covered.map(id => coverOf(data, P, p.id, id).conf);
      return {
        id: p.id, name: passName(p), fullName: p.n, validity: p.v || "", consecutive: !!data.PASSWIN[p.id].c,
        variants: data.PASSWIN[p.id].o.map(([days, price]) => ({ days, price })),
        coveredCount: covered.length, covered,
        unverifiedCount: conf.filter(c => c !== "verified").length,
        catalogConfidence: p.cf || "", group: p.g || ""
      };
    }).sort((a, b) => b.coveredCount - a.coveredCount || a.variants[0].price - b.variants[0].price || cmpStr(a.id, b.id));
  }

  // ------------------------------------------------------------------ options
  function normalizeOpts(o, data) {
    o = o || {};
    const errs = [], warn = [];
    const hub = o.hub || o.hubId || data.hubId;
    if (!hub) errs.push("ไม่ได้ระบุฐาน (hub)");
    else if (data.hubId && hub !== data.hubId) errs.push("ข้อมูลที่ส่งมาเป็นของฐาน " + data.hubId + " แต่ขอแผนฐาน " + hub);
    const month = String(o.month || "").toLowerCase().slice(0, 3);
    if (!MONTHS.includes(month)) errs.push("เดือนไม่ถูกต้อง: " + o.month + " (ใช้ jan..dec)");
    const days = +(o.days != null ? o.days : o.totalDays);
    if (!Number.isInteger(days) || days < 3 || days > 15) errs.push("จำนวนวันต้องเป็น 3–15 วัน (ได้ " + (o.days != null ? o.days : o.totalDays) + ")");
    const pace = o.pace || "normal";
    if (!PACE[pace]) errs.push("pace ต้องเป็น relaxed / normal / packed");
    let strategy = o.passStrategy || o.strategy || "auto";
    if (!["auto", "none", "select"].includes(strategy)) errs.push("passStrategy ต้องเป็น auto / none / select");
    const themes = [];
    (o.themes || []).forEach(t => { if (THEMES.includes(t)) { if (!themes.includes(t)) themes.push(t); } else warn.push("ไม่รู้จักธีม \"" + t + "\" จึงข้ามไป"); });
    const maxPasses = o.maxPasses == null ? 3 : +o.maxPasses;
    if (!(maxPasses >= 0 && maxPasses <= 3)) errs.push("maxPasses ต้องอยู่ระหว่าง 0–3");
    const sel = [];
    if (strategy === "select") {
      (o.passes || []).forEach(x => {
        const id = typeof x === "string" ? x : x && x.id, d = typeof x === "object" && x && x.days ? +x.days : null;
        const w = (data.PASSWIN || {})[id], c = (data.PASSCAT || []).find(p => p.id === id);
        if (!w || !c) { errs.push("ไม่พบพาส \"" + id + "\" ในแคตตาล็อก (หรือไม่มีราคา/จำนวนวัน)"); return; }
        if (c.st !== "active") errs.push("พาส " + passName(c) + " ไม่ได้อยู่ในสถานะขายอยู่ (" + c.st + ")");
        if (d && !w.o.some(v => v[0] === d)) errs.push("พาส " + passName(c) + " ไม่มีแบบ " + d + " วัน (มี " + w.o.map(v => v[0]).join("/") + " วัน)");
        if (sel.some(s => s.id === id)) { warn.push("เลือกพาส " + passName(c) + " ซ้ำ ใช้ครั้งเดียว"); return; }
        sel.push({ id, days: d });
      });
      if (!sel.length) errs.push("เลือกแบบกำหนดพาสเอง (select) แต่ไม่ได้ระบุพาส");
      if (sel.length > Math.max(1, maxPasses)) errs.push("เลือกพาส " + sel.length + " ใบ เกินจำนวนสูงสุด " + maxPasses + " ใบ");
    }
    const ids = x => (Array.isArray(x) ? x : []).filter(id => typeof id === "string");
    const must = ids(o.mustInclude), avoid = ids(o.avoid);
    must.forEach(id => { const m = (data.MOD || {})[id]; if (!m) errs.push("ไม่พบที่เที่ยว \"" + id + "\" ที่ต้องการให้รวม"); else if (isEnd(m)) errs.push("รหัส " + id + " เป็นวันมาถึง/กลับ ใส่ใน mustInclude ไม่ได้"); });
    must.forEach(id => { if (avoid.includes(id)) errs.push("รหัส " + id + " อยู่ทั้งใน mustInclude และ avoid"); });
    const arrival = o.arrival !== false, departure = o.departure !== false;
    const free = (Number.isInteger(days) ? days : 0) - (arrival ? 1 : 0) - (departure ? 1 : 0);
    if (Number.isInteger(days) && free < 1) errs.push("ไม่มีวันว่างให้เที่ยว (วันทั้งหมด " + days + " วัน รวมวันมาถึง/วันกลับ)");
    if (must.length > free) errs.push("ต้องการรวม " + must.length + " ที่ แต่มีวันเที่ยวเพียง " + free + " วัน");
    const maxOneWayMin = o.maxOneWayMin != null ? +o.maxOneWayMin : (PACE[pace] || PACE.normal).maxMin;
    if (!(maxOneWayMin >= 15)) errs.push("maxOneWayMin ต้องมากกว่า 15 นาที");
    const budget = o.budgetJPY != null ? +o.budgetJPY : null;
    if (budget != null && !(budget >= 0)) errs.push("budgetJPY ต้องเป็นตัวเลข ≥ 0");
    return {
      errs, warn,
      o: {
        hub, month, days, pace, strategy, themes, maxPasses, passes: sel, keepPassOrder: !!o.keepPassOrder, cheapest: !!o.cheapest,
        maxOneWayMin, allowOvernight: !!o.allowOvernight, noReuse: !!o.noReuse, mustInclude: must, avoid, budgetJPY: budget,
        arrival, departure, free,
        yenPerPoint: o.yenPerPoint > 0 ? +o.yenPerPoint : DEFAULT_YEN_PER_POINT,
        popExp: o.popExp > 0 ? +o.popExp : (days >= 7 ? 1.8 : 1)
      }
    };
  }

  // ------------------------------------------------------------------ candidates & scoring
  function popOf(data, P, id) {
    const x = (data.popularity || {})[id];
    const p = typeof x === "number" ? x : x && +x.p;
    if (p >= 1 && p <= 5) return { p, src: "data" };
    return { p: 2.5, src: "default" };
  }
  function themeMatch(data, P, m, mo, themes) {
    if (!themes.length) return [];
    const ai = data.aiThemes && data.aiThemes[m.id], has = ai || P.themes[m.id] || [], note = noteOf(m, mo); // AI theme map (docs/ai_pilot) when present: the data tags are incomplete
    const ev = (data.events || []).filter(e => e.city === m.id && (e.months || []).includes(mo));
    return themes.filter(t => {
      if (t === "sakura") return RX_SAKURA.test(note) || (has.includes("sakura") && ["mar", "apr", "may"].includes(mo) && !/ไม่มี|หมด|ผ่าน/.test(note));
      if (t === "snow") return has.includes("snow") && (["dec", "jan", "feb", "mar"].includes(mo) || RX_SNOW.test(note));
      if (t === "foliage") return has.includes("foliage") && ["sep", "oct", "nov", "dec"].includes(mo);
      if (t === "festival") return ev.length > 0 || (has.includes("festival") && (ai ? !(data.only && data.only[m.id]) || data.only[m.id].indexOf(mo) >= 0 : RX_FEST.test(note)));
      return has.includes(t);
    });
  }
  function paceFit(pace, mins) {
    if (pace === "relaxed") return mins <= 60 ? 1.1 : mins <= 90 ? 1.0 : mins <= 120 ? 0.85 : 0.65;
    if (pace === "normal") return mins <= 150 ? 1.0 : mins <= 180 ? 0.9 : 0.8;
    return 1.0;
  }
  function buildCandidates(data, P, o) {
    const MOD = data.MOD, out = [], rejected = [];
    Object.keys(MOD).sort().forEach(id => {
      const m = MOD[id];
      if (!m || isEnd(m) || (m.kind !== "daytrip" && m.kind !== "city")) return;
      const must = o.mustInclude.includes(id);
      if (o.avoid.includes(id)) { rejected.push({ id, why: "avoid" }); return; }
      const s = scoreOf(m, o.month), mins = minsOf(m);
      let why = null;
      if (s <= 1) why = "month";
      else if (data.only && data.only[id] && data.only[id].indexOf(o.month) < 0) why = "season"; // event/bloom/snow day outside the months it exists (docs/ai_pilot themes_*.json "only")
      else if (m.overnight === true && !o.allowOvernight) why = "overnight";
      else if (mins > o.maxOneWayMin && !(m.overnight === true && o.allowOvernight)) why = "minutes";
      if (why && !must) { rejected.push({ id, why }); return; }
      const pop = popOf(data, P, id), matched = themeMatch(data, P, m, o.month, o.themes);
      const fit = MONTH_FIT[Math.min(5, Math.max(2, s))] || 0.4;
      const tf = o.themes.length ? THEME_FIT[Math.min(3, matched.length)] : 1;
      const pf = paceFit(o.pace, mins);
      const freq = Math.min(0.5, 0.1 * (P.planFreq[id] || 0));
      const awayPen = (m.away && data.hubId !== "tokyo" && !must) ? 0.35 : 1, q = 10 * Math.pow((pop.p + freq) / 3, o.popExp) * fit * tf * pf * awayPen;
      out.push({
        id, m, q, s, mins, fare: fareOf(m), extra: extraOf(m), city: isCity(m), long: !isCity(m) && (mins >= LONG_MIN || m.overnight === true),
        overnight: m.overnight === true && o.allowOvernight, pop, matched, must, forcedWhy: why,
        pos: P.pos[id] || null, away: m.away || null
      });
    });
    return { cands: out, rejected };
  }
  // number of city/rest days the pace asks for (min and max until day trips run out)
  const CITY_THEMES = ["shop", "night", "anime"];
  function cityTarget(o) {
    let share = PACE[o.pace].cityShare;
    if (o.themes.length && o.themes.filter(t => CITY_THEMES.includes(t)).length * 2 >= o.themes.length) share += 0.15;
    const n = Math.round(o.free * share);
    return Math.max(0, Math.min(o.free, o.pace === "packed" ? n : Math.max(o.free >= 3 ? 1 : 0, n)));
  }
  function redundant(P, a, b) {
    const k = a.id < b.id ? a.id + "|" + b.id : b.id + "|" + a.id;
    if (k in P.red) return P.red[k];
    return (P.red[k] = redundantRaw(P, a, b));
  }
  function redundantRaw(P, a, b) {
    if (a.id === b.id) return true;
    if (a.away && b.away) {
      const ta = String(a.away).toLowerCase().split(/[\/,]\s*/), tb = String(b.away).toLowerCase().split(/[\/,]\s*/);
      if (ta.some(x => tb.includes(x))) return true;
    }
    const sa = P.star[a.id] || [], sb = P.star[b.id] || [];
    if (sa.some(k => sb.includes(k))) return true;
    // two pages that stop at the same places (within 120 m): a second day there repeats the first (Osaka Castle twice in one trip)
    const pa = P.spot[a.id] || [], pb = P.spot[b.id] || [], same = pa.filter(x => pb.some(y => hav(x, y) < 0.12)).length;
    if (same >= 2 || (same && same * 3 >= Math.min(pa.length, pb.length))) return "spots"; // softer: still better than the same page twice
    if (a.city || b.city) return false;
    if (a.pos && b.pos) {
      const d = hav(a.pos, b.pos);
      if (!!a.away !== !!b.away && d < 25) return true;
      if (a.away && b.away && d < 15) return true;   // synthesized away-city summary vs the detailed module of the same city
      if (d < 3) return true;
      if (d < 10) { const ka = P.keys[a.id] || [], kb = P.keys[b.id] || []; if (ka.some(k => kb.includes(k))) return true; }
    }
    return false;
  }
  function areaPenalty(P, c, chosen) {
    if (c.city || !c.pos) return 1;
    let f = 1;
    chosen.forEach(x => {
      if (x.c.city || !x.c.pos || x.c.id === c.id) return;
      const k = c.id < x.c.id ? c.id + "|" + x.c.id : x.c.id + "|" + c.id;
      const d = k in P.dist ? P.dist[k] : (P.dist[k] = hav(c.pos, x.c.pos));
      if (d < 15) f *= 0.85;
    });
    return f;
  }

  // ------------------------------------------------------------------ airport legs (arrival / departure day)
  // Owner's rule: if a pass window covers the arrival or departure day and that pass covers the hub's airport
  // rail leg, use the pass (leg costs 0, its fare counts toward that pass's saving); otherwise buy a single ticket
  // (the arrival/departure module's stored fare). Tokyo has a fixed rule (JR Narita Express is JR; Keisei
  // Skyliner / Access Express never are). Other hubs: only what hub.cover[pass].full / passes.ok say.
  const AIRPORT_RULES = {
    tokyo: {
      passes: ["jre_eastpass_new", "jre_tokyo_wide", "jrp_national"], fare: 3240,
      covered: "Narita Express (JR)", single: "Keisei Skyliner",
      note: "ค่า Narita Express Narita–Tokyo ~¥3,070 + JR Tokyo–Ueno ~¥170 = ~¥3,240 ต่อเที่ยว (ประมาณ ควรเช็คอีกครั้ง)"
    }
  };
  function airportLeg(data, P, o, pid, endId) {
    const m = (data.MOD || {})[endId];
    if (!m || !pid) return null;
    const rule = AIRPORT_RULES[data.hubId];
    if (rule) return rule.passes.includes(pid) ? { fare: Math.min(rule.fare, fareOf(m) || rule.fare), full: rule.fare, conf: "estimate", label: rule.covered, note: rule.note } : null;
    const r = coverOf(data, P, pid, endId, o);
    return r ? { fare: fareOf(m), full: fareOf(m), pay: r.pay || 0, conf: r.conf, label: null, note: "" } : null;
  }
  function singleLegLabel(data, m) {
    const rule = AIRPORT_RULES[data.hubId];
    if (rule) return rule.single;
    const r = String(((m && (m.fromHub || m.fromUeno)) || {}).route || "").split(/\s*[|;]\s*/)[0];
    return r ? "รถสนามบินตามเส้นทางของฐานนี้ (" + (r.length > 70 ? r.slice(0, 70) + "…" : r) + ")" : "รถสนามบิน";
  }

  // ------------------------------------------------------------------ window capacities
  // cfg = [{id, L, price, name}] in time order. Returns capacities or null when infeasible.
  // ends = {a, d}: 1 = the first (last) window also covers the arrival (departure) day. Windows longer than
  // the free days must spill onto an end day; a window may also start on day 1 / end on the last day by
  // choice when the pass pays for the airport leg.
  function capacities(cfg, o, ends) {
    const N = o.days, arr = o.arrival ? 1 : 0, dep = o.departure ? 1 : 0, F = o.free;
    const Ls = cfg.map(w => w.L);
    let T = Ls.reduce((a, b) => a + b, 0), trunc = 0;
    if (T > N) { trunc = T - N; if (!cfg.length || Ls[Ls.length - 1] - trunc < 1) return null; }
    const Leff = Ls.slice(); if (trunc) Leff[Leff.length - 1] -= trunc;
    T = Leff.reduce((a, b) => a + b, 0);
    const a = ends && ends.a ? arr : 0, d = ends && ends.d ? dep : 0;
    if (!cfg.length && (a || d)) return null;
    const k = Leff.slice();
    if (cfg.length) { k[0] -= a; k[k.length - 1] -= d; }
    if (k.some(x => x < 0)) return null;
    const out = F - k.reduce((x, y) => x + y, 0);
    if (out < 0) return null;
    if (cfg.length === 1 && a && d && out > 0) return null;   // one window touching both ends must span the trip
    if (trunc && (a !== arr || d !== dep)) return null;
    return { Leff, k, spillArr: a, spillDep: d, trunc, out };
  }

  // ------------------------------------------------------------------ module selection for one pass configuration
  function selectModules(data, P, o, cands, cfg, cap, yenPerPoint, polish) {
    const run = PACE[o.pace].run, w = 1 / yenPerPoint;
    const types = cfg.map((x, i) => i).concat(["out"]);
    const capOf = {}, longCap = {}, used = {}, longUsed = {};
    types.forEach((t, i) => {
      capOf[t] = t === "out" ? cap.out : cap.k[t];
      longCap[t] = capOf[t] - Math.floor(capOf[t] / (run + 1));
      used[t] = 0; longUsed[t] = 0;
    });
    // with user-chosen passes, the pace's city days are wanted outside the windows (do not waste pass days)
    // (never more than the pool can supply: each city module may be used at most twice)
    const cityMax = cityTarget(o), citySupply = (o.noReuse ? 1 : 2) * cands.filter(c => c.city).length;
    const cityMin = Math.min(citySupply, o.strategy === "select" ? Math.min(cityMax, cap.out) : cityMax);
    const chosen = [], useCount = {}, relaxed = [];
    const paidBy = (c, t) => (t === "out" ? 0 : covYen(coverOf(data, P, cfg[t].id, c.id, o), c.fare)), costIn = (c, t) => c.fare - paidBy(c, t);
    // inside a pass window a covered module also earns its fare back (the pass is already paid for),
    // so window days go to the covered trips with the largest fare saving
    const useBonus = (c, t) => PASS_USE_BONUS * w * paidBy(c, t);
    const val = (c, t, reuse) => c.q * (reuse ? 0.5 : 1) * areaPenalty(P, c, chosen) - w * costIn(c, t) + useBonus(c, t);
    const remaining = () => types.reduce((a, t) => a + capOf[t] - used[t], 0);
    const cityCount = () => chosen.filter(x => x.c.city).length;
    const place = (c, t, reuse, flag) => {
      chosen.push({ c, t, reuse: !!reuse, flag: flag || null });
      used[t]++; if (c.long) longUsed[t]++;
      useCount[c.id] = (useCount[c.id] || 0) + 1;
    };
    // stage 0: must-include modules go first, into the slot type where they are cheapest
    cands.filter(c => c.must).forEach(c => {
      let best = null;
      types.forEach(t => { if (used[t] >= capOf[t]) return; const v = val(c, t, false); if (!best || v > best.v) best = { t, v }; });
      if (best) place(c, best.t, false, "must");
    });
    // stages: 1 strict (window slots take covered trips, month score >= 3, long-day cap), 2 any trip in a window
    // slot + extra long days, 3 a city module twice, 4 month score 2 allowed, 5 redundant neighbours allowed
    for (let stage = 1; stage <= 5 && remaining() > 0; stage++) {
      while (remaining() > 0) {
        let best = null;
        for (const c of cands) {
          const n = useCount[c.id] || 0, reuse = n === 1 && c.city && stage >= 3 && !o.noReuse;
          if (n && !reuse) continue;
          if (c.s < 3 && !c.must && stage < 4) continue;
          if (!reuse && stage < 5 && chosen.some(x => { if (x.c.id === c.id) return false; const q = redundant(P, c, x.c); return q === "spots" ? stage < 3 : q; })) continue;
          if (!c.city && remaining() - 1 < cityMin - cityCount()) continue;
          if (c.city && stage < 3 && cityCount() >= cityMax) continue;
          for (const t of types) {
            if (used[t] >= capOf[t]) continue;
            if (c.long && stage < 2 && longUsed[t] >= longCap[t]) continue;
            if (stage < 2 && t !== "out" && !coverOf(data, P, cfg[t].id, c.id, o)) continue;
            const v = val(c, t, reuse);
            if (!best || v > best.v + 1e-9 || (Math.abs(v - best.v) <= 1e-9 && (cmpStr(c.id, best.c.id) < 0 || (c.id === best.c.id && String(t) < String(best.t)))))
              best = { c, t, v, reuse };
          }
        }
        if (!best) break;
        place(best.c, best.t, best.reuse, stage > 1 ? "stage" + stage : null);
        if (stage > 1) relaxed.push(stage);
      }
    }
    if (polish && remaining() === 0) improve();
    // Deterministic local search on the greedy result: swap slot types of two days, or replace one module by
    // an unused candidate, whenever the selection value rises. Never breaks pace caps, city share, redundancy,
    // month floor or the "window days are covered trips" rule more than the greedy result already did.
    function improve() {
      const others = (list, x) => list.filter(y => y !== x);
      const itemVal = (x, list) => x.c.q * (x.reuse ? 0.5 : 1) * areaPenalty(P, x.c, others(list, x)) - w * costIn(x.c, x.t) + useBonus(x.c, x.t);
      const total = list => list.reduce((a, x) => a + itemVal(x, list), 0);
      const covOk = (c, t) => t === "out" || !!coverOf(data, P, cfg[t].id, c.id, o);
      const longsIn = (list, t) => list.filter(x => x.t === t && x.c.long).length;
      const cities = list => list.filter(x => x.c.city).length;
      const lim = {}; types.forEach(t => { lim[t] = Math.max(longCap[t], longsIn(chosen, t)); });
      const c0 = cities(chosen), cLo = Math.min(cityMin, c0), cHi = Math.max(cityMax, c0);
      const valid = list => types.every(t => longsIn(list, t) <= lim[t]) && cities(list) >= cLo && cities(list) <= cHi;
      let cur = total(chosen), changed = true, guard = 0;
      const apply = list => { chosen.splice(0, chosen.length, ...list); cur = total(chosen); changed = true; };
      while (changed && guard++ < 40) {
        changed = false;
        for (let i = 0; i < chosen.length; i++) for (let j = i + 1; j < chosen.length; j++) {
          const a = chosen[i], b = chosen[j];
          if (a.t === b.t) continue;
          if (!(covOk(a.c, b.t) || !covOk(b.c, b.t)) || !(covOk(b.c, a.t) || !covOk(a.c, a.t))) continue;
          const list = chosen.slice();
          list[i] = Object.assign({}, a, { t: b.t }); list[j] = Object.assign({}, b, { t: a.t });
          if (valid(list) && total(list) > cur + 1e-9) apply(list);
        }
        for (let i = 0; i < chosen.length; i++) {
          const x = chosen[i];
          if (x.flag === "must") continue;
          for (const c of cands) {
            if (chosen.some(y => y.c.id === c.id)) continue;
            if (c.s < 3 && c.s < x.c.s) continue;
            if (!(covOk(c, x.t) || !covOk(x.c, x.t))) continue;
            if (others(chosen, x).some(y => redundant(P, c, y.c))) continue;
            const list = chosen.slice();
            list[i] = { c, t: x.t, reuse: false, flag: null };
            if (valid(list) && total(list) > cur + 1e-9) { apply(list); break; }
          }
        }
      }
    }
    const fixedCost = cfg.reduce((a, x) => a + x.price, 0);
    const varCost = chosen.reduce((a, x) => a + costIn(x.c, x.t), 0);
    const Q = chosen.reduce((a, x) => a + x.c.q * (x.reuse ? 0.5 : 1), 0);
    const J = Q - w * (fixedCost + varCost);
    const winCovered = cfg.map((x, i) => chosen.filter(y => y.t === i && coverOf(data, P, x.id, y.c.id, o)).map(y => y.c));
    return { chosen, J, Q, cost: fixedCost + varCost, complete: remaining() === 0, relaxed, winCovered, cityMin };
  }

  // ------------------------------------------------------------------ configuration search
  function permutations(arr) {
    if (arr.length <= 1) return [arr.slice()];
    const out = [];
    arr.forEach((x, i) => permutations(arr.slice(0, i).concat(arr.slice(i + 1))).forEach(p => out.push([x].concat(p))));
    return out;
  }
  function cfgKey(cfg) { return cfg.map(x => x.id + ":" + x.L).join("+") || "none"; }
  function evalCfg(data, P, o, cands, cfg, ypp, polish) {
    const w = 1 / ypp, n = cfg.length;
    const legA = n && o.arrival ? airportLeg(data, P, o, cfg[0].id, "arrival") : null;
    const legD = n && o.departure ? airportLeg(data, P, o, cfg[n - 1].id, "departure") : null;
    const fA = o.arrival ? fareOf(data.MOD.arrival) : 0, fD = o.departure ? fareOf(data.MOD.departure) : 0;
    let best = null;
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, d]) => {
      const cap = capacities(cfg, o, { a, d });
      if (!cap) return;
      // absorbing an end day without airport coverage only when the layout needs it (window longer than free days)
      if (a && !legA && capacities(cfg, o, { a: 0, d })) return;
      if (d && !legD && capacities(cfg, o, { a, d: 0 })) return;
      const sel = selectModules(data, P, o, cands, cfg, cap, ypp, polish);
      const ends = {
        arr: o.arrival ? (cap.spillArr && legA ? { wi: 0, fare: legA.fare } : { wi: cap.spillArr ? 0 : null, fare: fA, single: true }) : null,
        dep: o.departure ? (cap.spillDep && legD ? { wi: n - 1, fare: legD.fare } : { wi: cap.spillDep ? n - 1 : null, fare: fD, single: true }) : null
      };
      const endCov = [ends.arr, ends.dep].filter(e => e && !e.single).reduce((x, e) => x + e.fare, 0);
      const endUnc = [ends.arr, ends.dep].filter(e => e && e.single).reduce((x, e) => x + e.fare, 0);
      const endByWin = cfg.map((x, i) => [ends.arr, ends.dep].filter(e => e && !e.single && e.wi === i).reduce((s2, e) => s2 + e.fare, 0));
      const ev = { cfg, cap, sel, ends, endCov, endUnc, endByWin, J: sel.J + w * endCov };
      if (!best || (ev.sel.complete && !best.sel.complete) || (ev.sel.complete === best.sel.complete && ev.J > best.J + 1e-9)) best = ev;
    });
    return best;
  }
  function betterEval(a, b) { // deterministic preference
    if (!b) return true;
    if (a.sel.complete !== b.sel.complete) return a.sel.complete;
    if (Math.abs(a.J - b.J) > 1e-6) return a.J > b.J;
    if (a.cfg.length !== b.cfg.length) return a.cfg.length < b.cfg.length;
    return cfgKey(a.cfg) < cfgKey(b.cfg);
  }
  function windowSavings(data, P, ev) {
    return ev.cfg.map((x, i) => ev.sel.winCovered[i].reduce((a, c) => a + covYen(coverOf(data, P, x.id, c.id), c.fare), 0) + ev.endByWin[i] - x.price);
  }
  function searchAuto(data, P, o, cands, ypp, considered) {
    const pool = [];
    let best = evalCfg(data, P, o, cands, [], ypp);
    pool.push(best);
    if (o.maxPasses === 0) return evalCfg(data, P, o, cands, [], ypp, true);
    const list = hubPasses(o.hub, data);
    const variants = [];
    list.forEach(p => data.PASSWIN[p.id].o.forEach(([L, price]) => {
      if (L > MAX_AUTO_WINDOW) return;
      const nCov = cands.filter(c => coverOf(data, P, p.id, c.id, o)).length;
      if (nCov < 2) return;
      variants.push({ id: p.id, L, price, name: passName(p) });
    }));
    const strict = ev => ev.cfg.map((x, i) => ev.sel.winCovered[i].filter(c => coverOf(data, P, x.id, c.id, o).conf !== "route").reduce((a, c) => a + covYen(coverOf(data, P, x.id, c.id, o), c.fare), 0) + ev.endByWin[i] - x.price);
    const ok = ev => ev && ev.sel.complete && ev.sel.winCovered.every(w => w.length >= 2) && strict(ev).every(s => s > 0);
    const singles = [];
    variants.forEach(v => {
      const ev = evalCfg(data, P, o, cands, [v], ypp);
      if (!ev) return;
      const sv = windowSavings(data, P, ev)[0];
      considered.push({ id: v.id, name: v.name, L: v.L, price: v.price, covered: ev.sel.winCovered[0].length, saving: sv, J: ev.J, ok: ok(ev) });
      if (ok(ev)) { singles.push(ev); pool.push(ev); if (betterEval(ev, best)) best = ev; }
    });
    singles.sort((a, b) => b.J - a.J || cmpStr(cfgKey(a.cfg), cfgKey(b.cfg)));
    const top = singles.slice(0, 10).map(e => e.cfg[0]);
    const tryCombo = combo => {
      if (new Set(combo.map(x => x.id)).size !== combo.length) return;
      if (combo.reduce((a, x) => a + x.L, 0) > o.days) return;    // multi-pass windows must fit untruncated
      const orders = [combo];
      if (combo.some(x => airportLeg(data, P, o, x.id, "arrival") || airportLeg(data, P, o, x.id, "departure"))) orders.push(combo.slice().reverse());
      orders.forEach(cb => {
        const ev = evalCfg(data, P, o, cands, cb, ypp);
        if (ok(ev)) { pool.push(ev); if (betterEval(ev, best)) best = ev; }
      });
    };
    if (o.maxPasses >= 2) for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) tryCombo([top[i], top[j]]);
    if (o.maxPasses >= 3) {
      const t6 = top.slice(0, 6);
      for (let i = 0; i < t6.length; i++) for (let j = i + 1; j < t6.length; j++) for (let k = j + 1; k < t6.length; k++) tryCombo([t6[i], t6[j], t6[k]]);
    }
    // polish the best few configurations (plus "no pass") with local search, keep the best acceptable one
    pool.sort((a, b) => (betterEval(a, b) ? -1 : 1));
    const short = pool.slice(0, 6);
    if (!short.some(e => !e.cfg.length)) short.push(pool.find(e => !e.cfg.length));
    let fin = null;
    short.forEach(e => {
      const pe = evalCfg(data, P, o, cands, e.cfg, ypp, true);
      if (pe && (!pe.cfg.length || ok(pe)) && betterEval(pe, fin)) fin = pe;
    });
    return fin || best;
  }
  function searchSelect(data, P, o, cands, ypp) {
    const per = o.passes.map(s => {
      const p = data.PASSCAT.find(x => x.id === s.id);
      return data.PASSWIN[s.id].o.filter(v => !s.days || v[0] === s.days).map(([L, price]) => ({ id: s.id, L, price, name: passName(p) }));
    });
    let combos = [[]];
    per.forEach(vs => { const nx = []; combos.forEach(c => vs.forEach(v => nx.push(c.concat([v])))); combos = nx; });
    let best = null;
    combos.forEach(c => (o.keepPassOrder ? [c] : permutations(c)).forEach(cfg => {
      const ev = evalCfg(data, P, o, cands, cfg, ypp, true);
      if (ev && betterEval(ev, best)) best = ev;
    }));
    return best;
  }

  // ------------------------------------------------------------------ scheduling
  function makeUnits(items, allowBlock) {
    const units = [], ov = items.filter(x => allowBlock && x.c.overnight);
    items.filter(x => !(allowBlock && x.c.overnight)).forEach(x => units.push({ items: [x], long: x.c.long, mins: x.c.mins, id: x.c.id }));
    if (ov.length) units.push({ items: ov, long: true, block: true, mins: Math.max.apply(null, ov.map(x => x.c.mins)), id: ov[0].c.id });
    return units;
  }
  function orderBlock(items, data) {
    const NO = data.northOrder || [];
    const rank = id => { const i = NO.indexOf(id); return i < 0 ? 999 : i; };
    if (NO.length && items.every(x => rank(x.c.id) < 999)) return items.slice().sort((a, b) => rank(a.c.id) - rank(b.c.id) || cmpStr(a.c.id, b.c.id));
    // otherwise: outward chain — nearest to base first, then nearest neighbour (pairMin or distance)
    const rest = items.slice().sort((a, b) => a.c.mins - b.c.mins || cmpStr(a.c.id, b.c.id)), out = [rest.shift()];
    while (rest.length) {
      const last = out[out.length - 1].c;
      const dist = x => { const pm = data.pairMin ? data.pairMin(last.id, x.c.id) : null; if (pm != null) return pm; return last.pos && x.c.pos ? hav(last.pos, x.c.pos) : 9999; };
      rest.sort((a, b) => dist(a) - dist(b) || cmpStr(a.c.id, b.c.id));
      out.push(rest.shift());
    }
    return out;
  }
  // Greedy sequencing that keeps runs of long days <= R. state = {run}
  function sequence(units, R, state, opts) {
    const out = [], left = units.slice(), viol = [];
    const sortLong = (a, b) => (b.block ? 1 : 0) - (a.block ? 1 : 0) || b.mins - a.mins || cmpStr(a.id, b.id);
    const sortShort = (a, b) => (b.items[0].c.city ? 1 : 0) - (a.items[0].c.city ? 1 : 0) || a.mins - b.mins || cmpStr(a.id, b.id);
    while (left.length) {
      const longs = left.filter(u => u.long).sort(sortLong), shorts = left.filter(u => !u.long).sort(sortShort);
      const longDays = longs.reduce((a, u) => a + u.items.length, 0);
      let pick;
      if (opts && opts.blockFirst && longs.some(u => u.block) && !out.length) pick = longs.find(u => u.block);
      else if (state.run < R && longs.length && (!shorts.length || longDays >= shorts.length * R)) pick = longs[0];
      else if (shorts.length) pick = shorts[0];
      else pick = longs[0];
      if (pick.long && state.run >= R) viol.push(pick.items[0].c.id);
      left.splice(left.indexOf(pick), 1);
      out.push(pick);
      state.run = pick.long ? (pick.block ? R : state.run + pick.items.length) : 0;
    }
    return { units: out, viol };
  }
  function schedule(data, P, o, ev) {
    const R = PACE[o.pace].run, cfg = ev.cfg, cap = ev.cap, ch = ev.sel.chosen;
    // windows ordered: given order for select+keepPassOrder or truncation; else farthest average trip first
    let order = cfg.map((x, i) => i);
    if (!(o.strategy === "select" && o.keepPassOrder) && !cap.trunc && !cap.spillArr && !cap.spillDep) {
      const avg = i => { const it = ch.filter(x => x.t === i); return it.length ? it.reduce((a, x) => a + x.c.mins, 0) / it.length : 0; };
      order.sort((a, b) => avg(b) - avg(a) || cmpStr(cfg[a].id, cfg[b].id));
      // spill/truncation layouts depend on original order; only reorder in the free case
    }
    const outItems = ch.filter(x => x.t === "out");
    const outUnits = makeUnits(outItems, o.allowOvernight);
    const O = cap.out;
    // light first day after arrival, a city/shopping day before departure
    const takeOut = pref => {
      const singles = outUnits.filter(u => !u.block);
      if (!singles.length) return null;
      singles.sort(pref);
      const u = singles[0]; outUnits.splice(outUnits.indexOf(u), 1); return u;
    };
    const lightFirst = (a, b) => (b.items[0].c.city ? 1 : 0) - (a.items[0].c.city ? 1 : 0) || a.mins - b.mins || cmpStr(a.id, b.id);
    const shopLast = (a, b) => {
      const s = u => (u.items[0].c.city ? 2 : 0) + ((P.themes[u.id] || []).includes("shop") ? 1 : 0);
      return s(b) - s(a) || a.mins - b.mins || cmpStr(a.id, b.id);
    };
    const hasStart = O >= 1 && o.arrival && !cap.spillArr && (o.pace !== "packed" || O >= 2);
    const startU = hasStart ? takeOut(lightFirst) : null;
    const endU = O - (startU ? 1 : 0) >= 1 && o.departure && !cap.spillDep ? takeOut(shopLast) : null;
    const k = order.length;
    // middle outside units: spread between windows when there are 2+ windows, else after the windows
    const mids = Array.from({ length: Math.max(1, k) }, () => []);
    const midUnits = outUnits.slice().sort((a, b) => cmpStr(a.id, b.id));
    midUnits.forEach((u, i) => { const slot = k >= 2 ? Math.min(k - 1, i % (k - 1)) : 0; mids[slot].push(u); });
    const days = [], viol = [], state = { run: 0 }, winPos = {};
    const push = (x, extra) => days.push(Object.assign({ c: x.c, t: x.t, reuse: x.reuse, flag: x.flag }, extra || {}));
    const pushUnits = (units, segRole) => units.forEach(u => {
      const items = u.block ? orderBlock(u.items, data) : u.items;
      items.forEach((x, j) => push(x, { block: u.block ? { i: j, n: items.length } : null, seg: segRole }));
    });
    if (o.arrival) days.push({ end: "arrival" });
    if (startU) { pushUnits([startU], "start"); state.run = 0; }
    // a single window that ends on departure day: outside days must come before it
    if (k === 1 && cap.spillDep && mids[0].length) {
      const r0 = sequence(mids[0], R, state, {});
      viol.push.apply(viol, r0.viol);
      pushUnits(r0.units, "out");
      mids[0] = [];
    }
    order.forEach((wi, idx) => {
      const items = ch.filter(x => x.t === wi);
      const isLastSeg = idx === k - 1 && !endU && !(mids[Math.min(k - 1, idx)] || []).length;
      const r = sequence(makeUnits(items, o.allowOvernight), R, state, { blockFirst: isLastSeg });
      viol.push.apply(viol, r.viol);
      winPos[wi] = { first: days.length };
      pushUnits(r.units, "win");
      winPos[wi].last = days.length - 1;
      const m = k >= 2 ? (idx < k - 1 ? mids[idx] : []) : mids[0];
      if (m && m.length) {
        const r2 = sequence(m, R, state, { blockFirst: !endU && idx === k - 1 });
        viol.push.apply(viol, r2.viol);
        pushUnits(r2.units, "out");
      }
    });
    if (!k && mids[0].length) {
      const r = sequence(mids[0], R, state, { blockFirst: !endU });
      viol.push.apply(viol, r.viol);
      pushUnits(r.units, "out");
    }
    if (endU) pushUnits([endU], "end");
    if (o.departure) days.push({ end: "departure" });
    // pass windows in calendar days (1-based)
    const wins = order.map(wi => {
      const p = winPos[wi], L = cap.Leff[wi];
      let start;
      if (p.last >= p.first) start = p.first + 1; else start = null;
      if (wi === 0 && cap.spillArr) start = 1;
      if (start == null) start = (p.first || 0) + 1;
      if (wi === cfg.length - 1 && cap.spillDep) start = o.days - L + 1;
      return { wi, start, end: start + L - 1 };
    });
    return { days, wins, viol };
  }

  // ------------------------------------------------------------------ assemble result
  function dayWhy(data, P, o, d, n, passOfDay, coveredBy) {
    const c = d.c, m = c.m, why = [];
    const s = c.s, note = noteOf(m, o.month);
    why.push("เดือน" + MONTH_TH[o.month] + " เหมาะ " + s + "/5" + (note ? ": " + note : ""));
    if (c.matched.length) why.push("ตรงธีมที่เลือก: " + c.matched.map(t => THEME_TH[t]).join(", "));
    else if (o.themes.length) why.push("ไม่ตรงธีมที่เลือกโดยตรง แต่คะแนนรวม (ความนิยม/ฤดูกาล/ค่าเดินทาง) ดีที่สุดในวันที่เหลือ");
    why.push("ความนิยม " + c.pop.p + "/5" + (c.pop.src === "default" ? " (ยังไม่มีข้อมูล ใช้ค่ากลาง 3)" : (((data.popularity || {})[c.id] || {}).why ? " — " + data.popularity[c.id].why : "")));
    if (c.city) why.push("วันในเมือง เดินทางสั้น (~" + c.mins + " นาที) ใช้ IC card จ่ายตามจริง ~" + yen(c.fare));
    else why.push("เดินทางเที่ยวเดียวราว " + c.mins + " นาที" + (c.long ? " (วันไกล ≥120 นาที)" : "") + " ค่าตั๋วไป-กลับ ~" + yen(c.fare));
    if (passOfDay) {
      if (coveredBy) why.push("อยู่ในช่วง " + passOfDay.name + " และพาสครอบคลุมเส้นทางนี้ ประหยัดค่าตั๋ว ~" + yen(covYen(coveredBy, c.fare)) + (coveredBy.pay ? " (ยังต้องจ่ายเองอีก ~" + yen(Math.min(coveredBy.pay, c.fare)) + ")" : "") + ({ unverified: " (ความครอบคลุมยังไม่ยืนยัน ควรเช็ค)", derived: " (อนุมานจากเส้นทาง JR ควรเช็ค)", route: " (ตามรายการพาสเอกชน ค่าตั๋วจริงตามเส้นทางพาสอาจต่ำกว่า)", partial: " (ครอบคลุมเฉพาะรถไฟหลัก: " + partialWhy(data, passOfDay.id, c.id) + ")" }[coveredBy.conf] || ""));
      else {
        const pw = partialWhy(data, passOfDay.id, c.id);
        why.push("อยู่ในช่วง " + passOfDay.name + " แต่พาสไม่ครอบคลุมวันนี้" + (pw ? " (ครอบคลุมบางส่วน: " + pw + ")" : "") + " จ่ายตามจริง ~" + yen(c.fare) + (c.city ? " — วันพักในช่วงพาสตามจังหวะทริป" : ""));
      }
    } else {
      why.push(c.city || c.fare <= 3000 ? "อยู่นอกช่วงพาส: เลือกที่ใกล้/ค่ารถถูก จ่ายตามจริง ~" + yen(c.fare) : "อยู่นอกช่วงพาส: จ่ายตามจริง ~" + yen(c.fare) + " (คุ้มเพราะคะแนนสูงกว่าตัวเลือกที่ถูกกว่า)");
    }
    const ev = (data.events || []).filter(e => e.city === c.id && (e.months || []).includes(o.month));
    if (ev.length) why.push("มีอีเวนต์เดือนนี้: " + ev.map(e => e.name + ((d => d ? " (" + d + ")" : "")(((e.confirmed2027 || e.yr) && e.dates2027) || e.datesTypical))).join("; "));
    if (d.block) why.push("ทริปค้างคืนต่อเนื่อง วันที่ " + (n - d.block.i) + "–" + (n - d.block.i + d.block.n - 1) + ": คืนนี้" + (d.block.i === d.block.n - 1 ? "นอนนอกฐานคืนสุดท้าย แล้วกลับฐานเช้าวันถัดไป" : "นอนนอกฐาน (ฝากกระเป๋าใหญ่ไว้ที่โรงแรมฐาน)"));
    else if (m.overnight === true) why.push("ที่นี่แนะนำให้ค้างคืน 1 คืน (ไป-กลับวันเดียวเหนื่อยมาก)");
    if (d.seg === "start") why.push(c.city ? "วันแรกหลังลงเครื่อง: วันเบา ๆ ในเมืองใกล้ที่พัก ให้ปรับตัวจากไฟลต์กลางคืน" : "วันแรกหลังลงเครื่อง: เลือกที่เดินทางสั้นที่สุดที่เหลือ (~" + c.mins + " นาที) ให้ปรับตัวจากไฟลต์กลางคืน");
    if (d.seg === "end") why.push(c.city ? "วันก่อนกลับ: วันเบา ๆ ในเมือง เก็บของฝาก/ช้อปปิ้ง ไม่เสี่ยงตกรถไฟไกล" : "วันก่อนกลับ: ไม่มีวันในเมืองเหลือ จึงเลือกที่เดินทางสั้นที่สุดที่เหลือ (~" + c.mins + " นาที) กลับที่พักให้เร็ว");
    if (d.afterBlock) why.push("เช้าวันนี้ต้องเดินทางกลับฐานจาก " + d.afterBlock.short + " (~" + d.afterBlock.mins + " นาที) จึงเป็นวันเบา" + (c.city ? "" : " — ถ้าเหนื่อยให้ตัดเหลือครึ่งวัน"));
    if (d.rest) why.push("วันพัก/วันเบา: แทรกหลังวันเดินทางไกลติดกัน ตามจังหวะทริปแบบ" + PACE[o.pace].label);
    if (d.reuse) why.push("กลับมาเมืองนี้อีกครั้งเป็นวันเก็บตก/พักผ่อน เพราะไม่มีที่อื่นที่เหมาะพอในเดือนนี้");
    if (d.flag === "must") why.push("ผู้ใช้กำหนดให้รวมที่นี่");
    if (c.forcedWhy) why.push("หมายเหตุ: ปกติจะถูกคัดออก (" + ({ month: "คะแนนเดือนต่ำ", overnight: "ต้องค้างคืน", minutes: "เดินทางนานเกินกำหนด" })[c.forcedWhy] + ") แต่รวมไว้ตามที่ผู้ใช้กำหนด");
    const cl = (m.closures || []).filter(Boolean);
    if (cl.length) why.push("ข้อจำกัด/วันปิด: " + String(cl[0]).slice(0, 160) + (String(cl[0]).length > 160 ? "…" : ""));
    return why;
  }

  function finalize(data, P, o, ev, extraWarn, considered) {
    const MOD = data.MOD, sch = schedule(data, P, o, ev);
    let cfg = ev.cfg;
    const N = o.days, warnings = extraWarn.slice();
    // the cities and their order are settled: take the cheapest tickets for exactly these days (not when the user picked the passes; o.cheapest = a ready-made plan rebuilt to another length)
    if ((o.strategy === "auto" && o.maxPasses > 0) || o.cheapest) {
      const t = passTable(sch.days.map(d => (d.end ? d.end : d.c.id)), data, sch.wins.map(w => ({ id: cfg[w.wi].id, price: cfg[w.wi].price, start: w.start, end: w.end })), P), set = t.cheap.set;
      if (set.length <= Math.max(1, o.maxPasses) && (t.own ? t.own.total : t.base) - t.cheap.total > 300) {
        cfg = set.map(w => ({ id: w.id, name: w.name, L: w.L, price: w.price }));
        sch.wins = set.map((w, i) => ({ wi: i, start: w.s + 1, end: w.e }));
      }
    }
    const winOfDay = {};
    sch.wins.forEach(w => { for (let n = w.start; n <= w.end; n++) winOfDay[n] = w.wi; });
    // mark rest days: a short/city day right after a run of R long days
    const R = PACE[o.pace].run;
    let run = 0;
    sch.days.forEach(d => { if (d.end) { run = 0; return; } if (d.c.long) run++; else { d.rest = run > 0 && run >= R; run = 0; } });
    // the day after an overnight block starts with the trip back to base
    sch.days.forEach((d, i) => {
      const prev = sch.days[i - 1];
      if (prev && !prev.end && prev.block && prev.block.i === prev.block.n - 1) {
        if (d.end) { if (d.end === "departure") d.afterBlockDep = true; return; }
        d.afterBlock = { short: shortT(prev.c.m), mins: prev.c.mins };
        if (!d.c.city) warnings.push("วันที่ " + (i + 1) + ": เช้าต้องกลับจาก " + shortT(prev.c.m) + " (~" + prev.c.mins + " นาที) แล้วต่อด้วย " + shortT(d.c.m) + " (~" + d.c.mins + " นาที) อาจแน่นเกินไป พิจารณาตัดเหลือครึ่งวันหรือสลับกับวันในเมือง");
      }
    });
    const days = [], perDay = [];
    let payPerRide = 0, uncovered = 0, localExtras = 0;
    const passCoverage = cfg.map(() => ({ days: [], fare: 0, conf: new Set() }));
    sch.days.forEach((d, i) => {
      const n = i + 1, wi = winOfDay[n], pw = wi != null ? cfg[wi] : null;
      let m, why, fare, extra = 0, cov = null;
      if (d.end) {
        m = MOD[d.end] || { id: d.end, kind: d.end, title: d.end === "arrival" ? "วันมาถึง" : "วันกลับ" };
        const leg = pw ? airportLeg(data, P, o, pw.id, m.id) : null;
        cov = leg ? { conf: leg.conf, pay: leg.pay || 0 } : null;
        fare = leg ? leg.fare : fareOf(m);
        const single = singleLegLabel(data, m), rule = AIRPORT_RULES[data.hubId];
        why = [d.end === "arrival" ? "วันแรก: เดินทางจากสนามบินเข้าที่พัก เที่ยวเบา ๆ ใกล้ที่พัก" : "วันสุดท้าย: เดินทางไปสนามบิน เผื่อเวลาเช็คอิน"];
        if (leg) {
          why.push((leg.label ? "ใช้ " + leg.label + " (รวมในพาส " + pw.name + ")" : "ใช้รถไฟสนามบินที่รวมในพาส " + pw.name + " (ตามข้อมูลความครอบคลุมของฐานนี้)") + " ค่าตั๋วปกติ ~" + yen(leg.full) + " นับเป็นส่วนที่พาสนี้ประหยัด");
          if (leg.note) why.push(leg.note);
          if (rule && fareOf(m) && fareOf(m) < leg.full) why.push("หมายเหตุ: ถ้าไม่มีพาส ตั๋ว " + rule.single + " ~" + yen(fareOf(m)) + " ถูกกว่า ส่วนประหยัดจริงเทียบ " + rule.single + " จึงเป็น ~" + yen(fareOf(m)));
          if (leg.conf === "unverified" || leg.conf === "partial") why.push("ความครอบคลุมรถสนามบินมาจากข้อมูลที่ยังไม่ยืนยัน ควรเช็ค");
        } else {
          why.push("ซื้อตั๋ว " + single + " เป็นเที่ยว ~" + yen(fare) + (pw ? " — พาส " + pw.name + " ยังนับวันนี้ (ช่วงพาสยาวกว่าวันเที่ยว) แต่ไม่ครอบคลุมรถสนามบินนี้" : " (ไม่มีพาสที่ใช้ได้วันนี้)"));
        }
      } else {
        m = d.c.m; fare = d.c.fare; extra = d.c.extra;
        cov = pw ? coverOf(data, P, pw.id, m.id, o) : null;
        why = dayWhy(data, P, o, d, n, pw, cov);
      }
      const byPass = covYen(cov, fare);
      if (cov) { passCoverage[wi].days.push(n); passCoverage[wi].fare += byPass; passCoverage[wi].conf.add(cov.conf); }
      payPerRide += fare; uncovered += fare - byPass; localExtras += extra;
      days.push({
        n, mod: m.id, kind: m.kind, title: m.title || m.id, short: shortT(m), minutes: minsOf(m),
        passId: pw ? pw.id : null, covered: !!cov, fare, overnight: !!(d.block), why
      });
      perDay.push({ n, mod: m.id, fare, covered: !!cov, payPerRide: fare, withPasses: fare - byPass, extra });
    });
    const passes = sch.wins.slice().sort((a, b) => a.start - b.start).map(w => {
      const x = cfg[w.wi], pc = passCoverage[w.wi], p = data.PASSCAT.find(y => y.id === x.id) || {};
      const saving = pc.fare - x.price;
      const arith = "ราคา " + yen(x.price) + " เทียบค่าตั๋วไป-กลับที่พาสครอบคลุม " + pc.days.length + " วัน รวม " + yen(pc.fare) + " → " + (saving >= 0 ? "ประหยัด " + yen(saving) : "ขาดทุน " + yen(-saving));
      return {
        id: x.id, name: x.name, days: x.L, price: x.price, startDay: w.start, endDay: w.end, usedDays: w.end - w.start + 1,
        truncated: w.end - w.start + 1 < x.L, consecutive: !!(data.PASSWIN[x.id] || {}).c, validity: p.v || "",
        coveredDays: pc.days, coveredFare: pc.fare, saving, arithmetic: arith,
        coverageConfidence: pc.conf.has("unverified") ? "unverified" : pc.conf.has("derived") ? "derived" : pc.conf.has("route") ? "route" : pc.conf.has("partial") ? "partial" : "verified"
      };
    });
    const priceSum = passes.reduce((a, p) => a + p.price, 0);
    const withPasses = priceSum + uncovered;
    const cost = { payPerRide, withPasses, saving: payPerRide - withPasses, passPrices: priceSum, uncoveredFares: uncovered, localExtras, perDay, currency: "JPY", perPerson: true };

    // ---- warnings (honest about data quality)
    const dd = days.filter(d => d.kind !== "arrival" && d.kind !== "departure");
    dd.forEach(d => {
      const m = MOD[d.mod], s = scoreOf(m, o.month);
      if (s === 3) warnings.push("วันที่ " + d.n + " " + d.short + ": เดือน" + MONTH_TH[o.month] + " ได้แค่ 3/5" + (noteOf(m, o.month) ? " — " + noteOf(m, o.month) : ""));
      if (s === 2) warnings.push("วันที่ " + d.n + " " + d.short + ": เดือนนี้ไม่ค่อยเหมาะ (2/5) ใส่ไว้เพราะตัวเลือกที่ดีกว่าหมดแล้ว" + (noteOf(m, o.month) ? " — " + noteOf(m, o.month) : ""));
      if (s <= 1) warnings.push("วันที่ " + d.n + " " + d.short + ": เดือนนี้แทบไม่เหมาะ (" + s + "/5) แต่รวมไว้ตามที่ผู้ใช้กำหนด");
      const mo = MONTH_TH[o.month];
      (m.closures || []).filter(cl => String(cl).includes(mo)).slice(0, 1).forEach(cl => { warnings.push("วันที่ " + d.n + " " + d.short + ": มีข้อจำกัดที่เกี่ยวกับเดือน" + mo + " — " + String(cl).slice(0, 140) + (String(cl).length > 140 ? "…" : "")); });
      if (m.away) warnings.push("วันที่ " + d.n + " " + d.short + ": ข้อมูลเมืองไกลแบบย่อ (ค่าโดยสาร ~" + yen(fareOf(m)) + " และคะแนนเดือนเป็นค่าประมาณ) ควรเช็คตารางรถและราคาอีกครั้ง");
      if (!fareOf(m)) warnings.push("วันที่ " + d.n + " " + d.short + ": ไม่มีข้อมูลค่าโดยสาร คิดเป็น ¥0");
    });
    const est = dd.filter(d => RX_EST.test(((MOD[d.mod] || {}).fare || {}).note || "")).length;
    if (est) warnings.push("ค่าโดยสาร " + est + " จาก " + dd.length + " วันเป็นค่าประมาณจากฐานข้อมูล (ตั๋วไป-กลับต่อผู้ใหญ่ 1 คน) ควรเช็คกับ Jorudan/Navitime ก่อนซื้อพาส");
    passes.forEach(p => {
      if (p.coverageConfidence === "unverified") warnings.push(p.name + ": ความครอบคลุมบางวันมาจากข้อมูลที่ยังไม่ยืนยัน ควรตรวจเส้นทางกับเว็บทางการ");
      if (p.coverageConfidence === "derived") warnings.push(p.name + ": ฐานนี้ไม่มีแผนที่ความครอบคลุมของพาสนี้ จึงประเมินจากเส้นทาง JR — รถเอกชน เช่น Tobu ไม่ครอบคลุม ควรเช็ค");
      if (p.coverageConfidence === "route") warnings.push(p.name + ": ความครอบคลุมมาจากรายการพาสรถไฟเอกชน ส่วนค่าตั๋วเทียบใช้เส้นทางหลัก (มักเป็น JR/ชินคันเซ็น) เส้นทางของพาสอาจช้ากว่าและค่าตั๋วจริงต่ำกว่า ส่วนที่ประหยัดจึงอาจน้อยกว่าที่แสดง");
      if (p.coverageConfidence === "partial") warnings.push(p.name + ": บางวันพาสครอบคลุมเฉพาะช่วงรถไฟหลัก รถบัส/รถเอกชนช่วงท้ายต้องจ่ายเอง (รวมในค่าเดินทางแล้ว)");
      if (p.saving < 0) warnings.push(p.name + " ไม่คุ้มในแผนนี้: " + p.arithmetic + (o.strategy === "select" ? " (คงพาสไว้ตามที่ผู้ใช้เลือก)" : ""));
      if (p.truncated) warnings.push(p.name + " แบบ " + p.days + " วัน แต่ใช้ได้จริงในทริปนี้ " + p.usedDays + " วัน (ทริปจบก่อนพาสหมดอายุ)");
      if (p.consecutive) warnings.push(p.name + ": ใช้ได้ " + p.days + " วันติดต่อกัน (วันที่ " + p.startDay + "–" + p.endDay + ") ต้องเปิดใช้งานวันที่ " + p.startDay);
      const cat = data.PASSCAT.find(y => y.id === p.id) || {};
      if (/weekend|holiday|เสาร์|อาทิตย์/i.test(cat.v || "")) warnings.push(p.name + ": ใช้ได้เฉพาะบางวัน (" + cat.v + ") ระบบไม่รู้วันในสัปดาห์ของทริป ควรเช็ค");
      if (cat.cf && cat.cf !== "high") warnings.push(p.name + ": ควรตรวจราคาและเงื่อนไขกับเว็บทางการอีกครั้ง");
    });
    // overnight block right before departure
    if (o.departure && days.length >= 2 && days[days.length - 2].overnight) warnings.push("ทริปค้างคืนจบวันก่อนวันกลับ: ต้องกลับฐานเช้าวันสุดท้ายก่อนไปสนามบิน เผื่อเวลาให้มาก");
    if (sch.viol.length) warnings.push("มีวันเดินทางไกลติดกันเกิน " + R + " วันตามจังหวะแบบ" + PACE[o.pace].label + " เพราะไม่มีวันพัก/วันใกล้ที่เหมาะพอให้แทรก (" + [...new Set(sch.viol)].map(id => shortT(MOD[id])).join(", ") + ")");
    if (ev.sel.relaxed.length) {
      if (ev.sel.relaxed.includes(3)) warnings.push("ตัวเลือกในเดือนนี้มีไม่พอ จึงใช้วันในเมืองซ้ำเป็นวันพัก/เก็บตก");
      if (ev.sel.relaxed.includes(5)) warnings.push("ตัวเลือกไม่พอ จึงมีบางวันที่พื้นที่ใกล้กับวันอื่น (อาจซ้ำซ้อนบางจุด)");
    }
    const ct = cityTarget(o), cityGot = days.filter(d => d.kind === "city").length;
    if (o.strategy === "select" && cityGot < ct) warnings.push("ช่วงพาสที่เลือกกินวันเที่ยวเกือบทั้งหมด จึงมีวันในเมือง/วันพัก " + cityGot + " วัน (จังหวะแบบ" + PACE[o.pace].label + " ปกติควรมี ~" + ct + " วัน) ถ้าอยากพักมากขึ้นให้เพิ่มจำนวนวันหรือลดพาส");
    if (o.budgetJPY != null && withPasses > o.budgetJPY) warnings.push("ค่าเดินทางประมาณ " + yen(withPasses) + " เกินงบ " + yen(o.budgetJPY) + " (แผนนี้ถูกที่สุดเท่าที่หาได้ภายใต้เงื่อนไขอื่น)");

    // ---- pass explanation for auto/none
    const passNotes = [];
    if (o.strategy === "auto") {
      if (!passes.length) passNotes.push("ไม่มีพาสที่คุ้มกับแผนนี้ (ทุกพาสที่ลองแล้วประหยัดได้ไม่ถึงราคาพาส หรือครอบคลุมน้อยกว่า 2 วัน) ใช้ IC card / ตั๋วเดี่ยวจ่ายตามจริง");
      passes.forEach(p => passNotes.push("เลือก " + p.name + " " + p.days + " วัน (วันที่ " + p.startDay + "–" + p.endDay + "): " + p.arithmetic));
      const chosenIds = passes.map(p => p.id);
      const others = {};
      (considered || []).filter(x => !chosenIds.includes(x.id)).forEach(x => { if (!others[x.id] || x.saving > others[x.id].saving) others[x.id] = x; });
      Object.values(others).sort((a, b) => b.saving - a.saving || cmpStr(a.id, b.id)).slice(0, 3).forEach(x =>
        passNotes.push("ไม่เลือก " + x.name + " " + x.L + " วัน: ถ้าใช้จะครอบคลุม " + x.covered + " วัน " + (x.saving > 0 ? "ประหยัด " + yen(x.saving) + " แต่คะแนนรวมของแผนต่ำกว่าแผนที่เลือก" : "ขาดทุน " + yen(-x.saving))));
    } else if (o.strategy === "select" || passes.length) passes.forEach(p => passNotes.push(p.name + " " + p.days + " วัน (วันที่ " + p.startDay + "–" + p.endDay + "): " + p.arithmetic));
    else passNotes.push("ไม่ใช้พาส: จ่ายตามจริงด้วย IC card / ตั๋วเดี่ยว");

    // ---- theme fit: say how many days really serve the chosen theme(s) instead of filling quietly with other days
    let themeFit = null;
    if (o.themes.length && dd.length) {
      const hit = dd.filter(d => MOD[d.mod] && themeMatch(data, P, MOD[d.mod], o.month, o.themes).length).length;
      const avail = Object.keys(MOD).filter(id => { const m = MOD[id]; return m && (m.kind === "daytrip" || m.kind === "city") && scoreOf(m, o.month) >= 2 && !(data.only && data.only[id] && data.only[id].indexOf(o.month) < 0) && themeMatch(data, P, m, o.month, o.themes).length; }).length;
      themeFit = { hit, days: dd.length, available: avail };
      if (hit / dd.length < 0.6) warnings.unshift("ตรงธีม" + o.themes.map(t => THEME_TH[t]).join(", ") + " " + hit + " จาก " + dd.length + " วัน: เดือน" + MONTH_TH[o.month] + " มีที่เที่ยวตรงธีมนี้ราว " + avail + " แห่ง วันที่เหลือระบบเติมด้วยที่เที่ยวยอดนิยม" + (avail + 2 < N ? " ถ้าอยากได้ทริปที่ตรงธีมเกือบทุกวัน ลองลดเหลือราว " + Math.max(3, avail + 2) + " วัน หรือเพิ่มธีมอื่น" : " ลองเพิ่มธีมอื่นเพื่อให้วันที่เหลือตรงความชอบมากขึ้น"));
    }
    const scoreList = dd.map(d => scoreOf(MOD[d.mod], o.month));
    const meanScore = scoreList.length ? round(scoreList.reduce((a, b) => a + b, 0) / scoreList.length, 2) : 0;
    const nTrip = dd.filter(d => d.kind === "daytrip").length, nCity = dd.filter(d => d.kind === "city").length;
    const summary = "แผน " + N + " วัน ฐาน" + (HUB_TH[o.hub] || o.hub) + " เดือน" + MONTH_TH[o.month] + " จังหวะ" + PACE[o.pace].label + ": " +
      "เดย์ทริป " + nTrip + " วัน วันในเมือง " + nCity + " วัน" + (o.arrival ? " + วันมาถึง" : "") + (o.departure ? " + วันกลับ" : "") +
      (o.themes.length ? " · ธีม " + o.themes.map(t => THEME_TH[t]).join(", ") : "") +  // theme fit is in result.themeFit and, when low, in the first warning (keeps the summary matching the English templates)
      " · " + (passes.length ? "ใช้ " + passes.map(p => p.name + " (วันที่ " + p.startDay + "–" + p.endDay + ")").join(" + ") : "ไม่ใช้พาส") +
      " · ค่าเดินทางประมาณ " + yen(withPasses) + " ต่อคน (ตั๋วเดี่ยวทั้งหมด " + yen(payPerRide) + (cost.saving > 0 ? " ประหยัด " + yen(cost.saving) : cost.saving < 0 ? " แพงกว่าตั๋วเดี่ยว " + yen(-cost.saving) : "") + ")" +
      " · คะแนนเดือนเฉลี่ย " + meanScore + "/5";
    return {
      ok: true, version: VERSION, hub: o.hub, month: o.month, totalDays: N, options: publicOpts(o),
      days, passes, cost, warnings: [...new Set(warnings)], passNotes, summary, themeFit,
      stats: { meanMonthScore: meanScore, minMonthScore: scoreList.length ? Math.min.apply(null, scoreList) : 0, daytrips: nTrip, cityDays: nCity, objective: round(ev.J, 3) }
    };
  }
  function publicOpts(o) {
    const x = Object.assign({}, o); delete x.free; return x;
  }

  // ------------------------------------------------------------------ main entry
  function core(opts, data, tweak) {
    if (!data || !data.MOD || !data.PASSCAT || !data.PASSWIN) return { ok: false, error: "ข้อมูลไม่ครบ ต้องมี MOD, PASSCAT, PASSWIN" };
    const nz = normalizeOpts(opts, data);
    if (nz.errs.length) return { ok: false, error: nz.errs.join(" · "), errors: nz.errs };
    const o = Object.assign(nz.o, tweak || {});
    const P = prep(data);
    const warn = nz.warn.slice();
    let { cands, rejected } = buildCandidates(data, P, o);
    const needDays = o.free;
    // relax the one-way cap if the pool is too thin for the requested days
    const usable = () => cands.filter(c => !c.city).length + Math.min(2 * cands.filter(c => c.city).length, needDays);
    if (usable() < needDays) {
      const extra = rejected.filter(r => r.why === "minutes").map(r => r.id);
      if (extra.length) {
        const o2 = Object.assign({}, o, { maxOneWayMin: 9999 });
        const b2 = buildCandidates(data, P, o2);
        cands = b2.cands; rejected = b2.rejected;
        warn.push("ตัวเลือกที่เดินทางไม่เกิน " + o.maxOneWayMin + " นาทีมีไม่พอสำหรับ " + needDays + " วัน จึงยอมให้มีวันที่ไกลกว่านั้น");
      }
    }
    if (!cands.length) return { ok: false, error: "ไม่มีสถานที่ที่เหมาะกับเดือน" + MONTH_TH[o.month] + " ภายใต้เงื่อนไขที่เลือก" };
    if (o.strategy === "select") {
      for (const s of o.passes) {
        const p = data.PASSCAT.find(x => x.id === s.id);
        const all = Object.keys(data.MOD).filter(id => !isEnd(data.MOD[id]) && coverOf(data, P, s.id, id));
        const inPool = cands.filter(c => coverOf(data, P, s.id, c.id));
        if (!all.length) return { ok: false, error: "พาส " + passName(p) + " ไม่ครอบคลุมสถานที่ใดในฐานข้อมูลของฐาน" + (HUB_TH[o.hub] || o.hub) + " จึงวางแผนกับพาสนี้ไม่ได้" };
        if (!inPool.length) {
          const why = all.map(id => { const r = rejected.find(x => x.id === id); return shortT(data.MOD[id]) + (r ? " (" + ({ month: "เดือนนี้ไม่เหมาะ", overnight: "ต้องค้างคืน", minutes: "ไกลเกินกำหนด", avoid: "ถูกตัดออก" })[r.why] + ")" : ""); });
          return { ok: false, error: "พาส " + passName(p) + " ครอบคลุมเฉพาะ " + why.join(", ") + " ซึ่งถูกคัดออกด้วยเงื่อนไขปัจจุบัน ลองเปิดให้ค้างคืน เพิ่มเวลาเดินทางสูงสุด หรือเปลี่ยนเดือน" };
        }
        if (!(p.h || []).includes(o.hub)) warn.push("พาส " + passName(p) + " ไม่ได้ถูกแนะนำสำหรับฐาน" + (HUB_TH[o.hub] || o.hub) + " ในแคตตาล็อก แต่ใช้ตามที่เลือก");
      }
      const minT = o.passes.map(s => s.days || Math.min.apply(null, data.PASSWIN[s.id].o.map(v => v[0])));
      const tot = minT.reduce((a, b) => a + b, 0), mx = Math.max.apply(null, minT);
      if (tot - mx + 1 > o.days) return { ok: false, error: "พาสที่เลือกรวมกันอย่างน้อย " + tot + " วัน วางแบบไม่ทับกันในทริป " + o.days + " วันไม่ได้ (แม้ตัดพาสใบสุดท้ายให้สั้นลง) ลองเพิ่มจำนวนวันหรือลดพาส" };
    }
    // search with the requested cost weight; tighten it if a budget cap is exceeded
    const search = pool => {
      let ypp = o.yenPerPoint, res = null, budgetNote = false;
      for (let attempt = 0; attempt < 6; attempt++) {
        const considered = [];
        const ev = o.strategy === "none" || (o.strategy === "auto" && o.maxPasses === 0) ? evalCfg(data, P, o, pool, [], ypp, true)
          : o.strategy === "select" ? searchSelect(data, P, o, pool, ypp) : searchAuto(data, P, o, pool, ypp, considered);
        if (!ev) break;
        res = { ev, considered, budgetNote };
        if (o.budgetJPY == null || ev.sel.cost + ev.endUnc <= o.budgetJPY) break;
        ypp = ypp / 2; budgetNote = true; res.budgetNote = true;
      }
      return res;
    };
    let best = search(cands);
    // not enough distinct places within the one-way cap: widen it step by step before giving up
    for (const cap of [o.maxOneWayMin + 60, 9999]) {
      if (!best || best.ev.sel.complete || !rejected.some(r => r.why === "minutes")) break;
      const b2 = buildCandidates(data, P, Object.assign({}, o, { maxOneWayMin: cap }));
      const r2 = search(b2.cands);
      if (r2) { best = r2; cands = b2.cands; rejected = b2.rejected; warn.push("ที่เที่ยวที่เดินทางไม่เกิน " + o.maxOneWayMin + " นาทีมีไม่พอ (ไม่ซ้ำพื้นที่) สำหรับ " + o.free + " วัน จึงขยายเป็น" + (cap > 2000 ? "ไม่จำกัดเวลา" : "ไม่เกิน " + cap + " นาที")); }
    }
    if (best && best.budgetNote) warn.push("ปรับแผนให้ประหยัดขึ้นเพื่อให้อยู่ในงบค่าเดินทาง " + yen(o.budgetJPY));
    if (!best) return { ok: false, error: "จัดวางพาสให้อยู่ในทริปไม่ได้ (ช่วงพาสยาวเกินจำนวนวัน)" };
    if (!best.ev.sel.complete) return { ok: false, error: "สถานที่ที่เข้าเงื่อนไขมีไม่พอสำหรับ " + o.free + " วันเที่ยว ลองลดจำนวนวัน เพิ่มเวลาเดินทางสูงสุด หรือลดรายการ avoid" };
    return finalize(data, P, o, best.ev, warn, best.considered);
  }


  function generate(opts, data) {
    const main = core(opts, data);
    if (!main.ok) return main;
    const alt = (label, tweak) => {
      const r = core(opts, data, tweak);
      if (!r.ok) return { label, ok: false, error: r.error };
      const same = r.days.map(d => d.mod).join(",") === main.days.map(d => d.mod).join(",") && r.passes.map(p => p.id + p.startDay).join() === main.passes.map(p => p.id + p.startDay).join();
      return {
        label, ok: true, sameAsMain: same, days: r.days.map(d => d.mod),
        passes: r.passes.map(p => ({ id: p.id, name: p.name, days: p.days, startDay: p.startDay, endDay: p.endDay, price: p.price, saving: p.saving })),
        cost: { payPerRide: r.cost.payPerRide, withPasses: r.cost.withPasses, saving: r.cost.saving },
        meanMonthScore: r.stats.meanMonthScore, summary: r.summary
      };
    };
    const ypp = main.options.yenPerPoint;
    main.alternatives = [
      alt("ประหยัดกว่า (เน้นค่าเดินทางถูก)", { yenPerPoint: ypp / 4 }),
      alt("ยอดนิยมที่สุด (เน้นที่เที่ยวดัง)", { popExp: 2.5, yenPerPoint: ypp * 3 })
    ];
    return main;
  }

  // ------------------------------------------------------------------ adapters
  // XPASS (data/xpass.json) uses its own ids; map the ones that exist in PASSCAT.
  const XPASS_ALIAS = { "tobu-nikko-pass-all-area": "nikko-pass-all-area", "tobu-nikko-pass-world-heritage": "nikko-pass-world-heritage-area" };
  const XPASS_SKIP = ["jr-pass-7day", "jr-east-pass", "jr-tokyo-wide-pass", "tokyo-metro-24h", "toei-one-day", "keisei-skyliner-tst", "tokyo-free-kippu", "metro-toei-common-1day", "hokuriku-arch-pass"];
  function xpassCoverOf(xpass, passcat) {
    const out = {}, ids = new Set((passcat || []).map(p => p.id));
    (xpass || []).forEach(x => {
      if (!x || XPASS_SKIP.includes(x.id) || x.conf === "low") return;
      const id = XPASS_ALIAS[x.id] || x.id;
      if (!ids.has(id)) return;
      out[id] = [...new Set((out[id] || []).concat(x.cover || []))];
    });
    return out;
  }
  function planFreqOf(plans, starters) {
    const f = {};
    (plans || []).forEach(p => (p.days || []).forEach(d => { if (d && d.mod) f[d.mod] = (f[d.mod] || 0) + 1; }));
    (starters || []).forEach(s => (s.days || []).forEach(o => (o || []).forEach(id => { f[id] = (f[id] || 0) + 1; })));
    return f;
  }
  function makePairMin(pairs) {
    if (!pairs) return null;
    return (a, b) => (pairs[a + "|" + b] != null ? pairs[a + "|" + b] : pairs[b + "|" + a] != null ? pairs[b + "|" + a] : null);
  }
  /**
   * Build engine data from the JSON files.
   *  hubId, hubJson (parsed data/hub_<id>.json), modules (parsed data/modules.json; Tokyo only),
   *  passcat (array), passwin (object), xpass (array, optional), popularity (optional),
   *  pairs (object "a|b": minutes, optional), northOrder (array, optional), plans (data/plans.json, optional),
   *  events (data/events.json, Tokyo only; hub events are always included)
   */
  function fromHubFiles(a) {
    const hub = (a.hubJson && (a.hubJson.hub || a.hubJson)) || {};
    let mods;
    if (a.hubId === "tokyo") {
      mods = (a.modules || []).concat(hub.mods || []).map(m => {
        const ex = (hub.monthsExtra || {})[m.id];
        return ex ? Object.assign({}, m, { months: Object.assign({}, m.months, ex) }) : m;
      });
    } else mods = hub.mods || [];
    const MOD = {};
    mods.forEach(m => { if (m && m.id && !MOD[m.id]) MOD[m.id] = m; });
    const pos = {};
    Object.keys(hub.pos || {}).forEach(id => { const p = parseGps(hub.pos[id]); if (p) pos[id] = p; });
    mods.forEach(m => { if (m.away && !pos[m.id] && hub.away && hub.away[m.away]) pos[m.id] = parseGps(hub.away[m.away]); });
    return {
      hubId: a.hubId, MOD, PASSCAT: a.passcat || [], PASSWIN: a.passwin || {}, cover: hub.cover || {}, pos,
      popularity: a.popularity || {}, xpassCover: xpassCoverOf(a.xpass, a.passcat),
      events: (a.hubId === "tokyo" ? (a.events || []) : []).concat(hub.events || []).filter(e => e && MOD[e.city]),
      pairMin: makePairMin(a.pairs), northOrder: a.hubId === "tokyo" ? (a.northOrder || []) : [], only: a.only || {}, aiThemes: a.aiThemes || null,
      planFreq: planFreqOf((hub.plans || []).concat(a.hubId === "tokyo" ? (a.plans || []) : []), hub.starters)
    };
  }
  /**
   * Build engine data inside index.html from its globals (call after MOD/PASSCAT/PASSWIN exist):
   *   PlanEngine.fromPageGlobals({ MOD, PASSCAT, PASSWIN, XPASS, HUBDATA, HB, pairMin, NORTH_ORDER, EVENTS, POPULARITY, PLANS })
   */
  function fromPageGlobals(g) {
    const hubId = (g.HB && g.HB.id) || g.hubId, hub = (g.HUBDATA || {})[hubId] || {};
    const pos = {};
    Object.keys(hub.pos || {}).forEach(id => { const p = parseGps(hub.pos[id]); if (p) pos[id] = p; });
    Object.keys(g.MOD || {}).forEach(id => { const m = g.MOD[id]; if (m && m.away && !pos[id] && hub.away && hub.away[m.away]) pos[id] = parseGps(hub.away[m.away]); });
    const MOD = {};
    Object.keys(g.MOD || {}).forEach(id => { if (id.indexOf("+") < 0) MOD[id] = g.MOD[id]; });   // skip runtime combos "a+b"
    return {
      hubId, MOD, PASSCAT: g.PASSCAT || [], PASSWIN: g.PASSWIN || {}, cover: hub.cover || {}, pos,
      popularity: g.POPULARITY || {}, xpassCover: xpassCoverOf(g.XPASS, g.PASSCAT),
      events: (Array.isArray(g.EVENTS) ? g.EVENTS : (hub.events || [])).filter(e => e && MOD[e.city]),
      pairMin: typeof g.pairMin === "function" ? g.pairMin : null, northOrder: hubId === "tokyo" ? (g.NORTH_ORDER || []) : [], only: g.ONLY || {}, aiThemes: g.AITHEMES || null,
      planFreq: planFreqOf((hub.plans || []).concat(hubId === "tokyo" && Array.isArray(g.PLANS) ? g.PLANS : []), hub.starters)
    };
  }

  // ------------------------------------------------------------------ text rendering
  function formatPlanText(plan) {
    if (!plan || !plan.ok) return "สร้างแผนไม่ได้: " + (plan && plan.error);
    const L = [];
    L.push(plan.summary);
    L.push("");
    plan.days.forEach(d => {
      L.push("วันที่ " + d.n + ": " + d.title + (d.passId ? "  [" + (plan.passes.find(p => p.id === d.passId) || {}).name + (d.covered ? " ✓" : " –") + "]" : ""));
      d.why.forEach(w => L.push("    · " + w));
    });
    L.push("");
    L.push("พาส:");
    if (!plan.passes.length) L.push("    · ไม่ใช้พาส");
    plan.passes.forEach(p => L.push("    · " + p.name + " " + p.days + " วัน " + yen(p.price) + " ใช้วันที่ " + p.startDay + "–" + p.endDay + " ครอบคลุมวันที่ " + (p.coveredDays.join(", ") || "-") + " → " + p.arithmetic));
    plan.passNotes.forEach(n => L.push("    › " + n));
    const c = plan.cost;
    L.push("ค่าเดินทาง (ต่อผู้ใหญ่ 1 คน): ตั๋วเดี่ยวทั้งหมด " + yen(c.payPerRide) + " · ใช้พาส " + yen(c.withPasses) + " (ราคาพาส " + yen(c.passPrices) + " + ตั๋วนอกพาส " + yen(c.uncoveredFares) + ") · ส่วนต่าง " + yen(c.saving));
    if (plan.warnings.length) { L.push("ข้อควรระวัง:"); plan.warnings.forEach(w => L.push("    ! " + w)); }
    if (plan.alternatives) plan.alternatives.forEach(a => L.push("ทางเลือก " + a.label + ": " + (a.ok ? (a.sameAsMain ? "เหมือนแผนหลัก" : a.days.join(" → ") + " · " + yen(a.cost.withPasses)) : a.error)));
    return L.join("\n");
  }

  // ------------------------------------------------------------------ one pass calculation for every card
  // ids = the module of each trip day, in order. Compares every pass of the hub with buying single tickets for exactly these days.
  //  base  = all fares as single tickets (airport trips included), rows = each pass at its best start day, cheapest total first,
  //  best  = the set of non-overlapping passes that saves the most ([] = single tickets are cheapest), total = what the trip then costs.
  // Same fares and coverage rules as generate(), so a generated plan's own cost equals the row of its pass. Only sure rows (`sure`) can win:
  // not coverage that is unverified or priced on another railway, and not tickets sold for weekends/holidays only.
  // own (optional) = the passes a plan already uses: [{id, price, start, end}] (1-based days) -> out.own = {list, total}
  // cheap = the same as best/total but never the same pass twice in one trip (JR West's rule on that is unclear), {set, total}.
  const MIN_GAIN = 300; // yen: fares are estimates, so a smaller saving is not a reason to buy a pass
  function passTable(ids, data, own, prepped) {
    const P = prepped || prep(data), N = ids.length, o = { hub: data.hubId, strategy: "select" }, sum = a => a.reduce((x, y) => x + y, 0);
    const fare = ids.map(id => fareOf((data.MOD || {})[id])), base = sum(fare), rows = [], wins = [];
    hubPasses(data.hubId, data).forEach(p => {
      const some = /weekend|holiday|เสาร์|อาทิตย์/i.test(p.v || ""), cov = ids.map(id => { const m = (data.MOD || {})[id]; return !m ? null : isEnd(m) ? airportLeg(data, P, o, p.id, id) : coverOf(data, P, p.id, id, o); });
      let top = null;
      data.PASSWIN[p.id].o.forEach(([L, price]) => {
        for (let s = 0; s < N; s++) {
          const e = Math.min(N, s + L), dd = []; for (let d = s; d < e; d++) if (covYen(cov[d], fare[d]) > 0) dd.push(d);
          if (!dd.length || dd[0] !== s) continue; // a window starts on a day it is used
          const val = sum(dd.map(d => covYen(cov[d], fare[d]))), cf = dd.map(d => cov[d].conf), sure = !some && !cf.some(c => c === "route" || c === "unverified");
          const w = { id: p.id, name: passName(p), L, price, s, e, days: dd.map(d => d + 1), val, gain: val - price, total: base - val + price, sure, some, part: cf.includes("partial") };
          if (!top || w.gain > top.gain) top = w;
          if (sure && w.gain >= MIN_GAIN) wins.push(w);
        }
      });
      if (top) rows.push(top);
    });
    rows.sort((a, b) => a.total - b.total || cmpStr(a.id, b.id));
    const dp = [{ g: 0, set: [] }]; // best set of windows that ends by day i
    for (let i = 1; i <= N; i++) { let b = dp[i - 1]; wins.forEach(w => { if (w.e === i && dp[w.s].g + w.gain > b.g + 1) b = { g: dp[w.s].g + w.gain, set: dp[w.s].set.concat([w]) }; }); dp.push(b); }
    let mine = null;
    if (own && own.length) {
      const list = own.map(q => { const dd = []; let val = 0; for (let d = q.start; d <= Math.min(N, q.end); d++) { const id = ids[d - 1], m = (data.MOD || {})[id], cov = !m ? null : isEnd(m) ? airportLeg(data, P, o, q.id, id) : coverOf(data, P, q.id, id, o), v = covYen(cov, fare[d - 1]); if (v > 0) { dd.push(d); val += v; } } return Object.assign({}, q, { days: dd, val, gain: val - q.price }); });
      mine = { list, total: base - sum(list.map(x => x.gain)) };
    }
    const set = dp[N].set, one = rows.find(w => w.sure && w.gain >= MIN_GAIN), cheap = new Set(set.map(w => w.id)).size === set.length ? { set, total: base - dp[N].g } : one ? { set: [one], total: one.total } : { set: [], total: base };
    return { base, fare, rows, best: set, gain: dp[N].g, total: base - dp[N].g, cheap, own: mine };
  }

  return { VERSION, TABLES, MT_RULES, MONTHS, THEMES, THEME_TH, PACE, generate, passTable, listPassOptions, fromHubFiles, fromPageGlobals, formatPlanText, _internal: { capacities, inferThemes, coverOf, prep } };
});


;
(async () => {
  const HUBDATA = JSON.parse(document.getElementById("hubdata").textContent);
  const __HUBS = ["osaka", "sendai", "nagoya", "fukuoka", "sapporo", "okinawa", "tokyo"];
  const __xhr = u => { const x = new XMLHttpRequest(); x.open("GET", u, false); x.send(null); if (x.status && x.status !== 200) throw new Error(u + " " + x.status); return x.responseText; };
  // D: the English dictionary for this file (fetched by the caller); undefined = fetch it synchronously (rare fallback paths only)
  const __fill = (h, d, D, dn) => { if (window.__EN) { if (D === undefined) D = window.__enDict(dn || ("hub_" + h)); if (D) d = window.__trWalk(d, D); } HUBDATA[h] = d.hub; HUBDATA._photos[h] = d.photos; HUBDATA._dmaps[h] = d.dmaps; };
  const __getJ = async u => { try { const pr = (window.__pre || {})[u]; if (pr) delete window.__pre[u]; const r = await (pr || fetch(u)); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const __enTx = (t, D) => { if (!D) return t; try { return JSON.stringify(window.__trWalk(JSON.parse(t), D)); } catch (e) { return t; } };
  const __B = (() => { let b = "tokyo"; try { b = (JSON.parse(localStorage.getItem("jp:state")) || {}).base || "tokyo"; } catch (e) { } return __HUBS.includes(b) ? b : "tokyo"; })();
  try { const __g = u => ((window.__pre || {})[u] || fetch(u)).then(r => { if (!r.ok) throw new Error(u + " " + r.status); return r.text(); });
    const __need = ["data/hub_" + __B + ".json"].concat(__B === "tokyo" ? ["data/plans.json", "data/modules.json"] : []);
    const __enN = window.__EN ? ["emb", "hub_" + __B].concat(__B === "tokyo" ? ["plans", "modules"] : []) : [];
    const [__txt, __enD] = await Promise.all([Promise.all(__need.map(__g)), Promise.all(__enN.map(n => __getJ("data/en/" + n + ".json")))]);
    if (window.__EN) window.__enEmb(__enD[0]);
    __fill(__B, JSON.parse(__txt[0]), window.__EN ? __enD[1] : null); if (__B === "tokyo") { document.getElementById("plans").textContent = window.__EN ? __enTx(__txt[1], __enD[2]) : __txt[1]; document.getElementById("modules").textContent = window.__EN ? __enTx(__txt[2], __enD[3]) : __txt[2]; } }
  catch (e) { document.body.innerHTML = '<p style="padding:32px;color:#fff;font:16px system-ui">โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้า</p>'; throw e; }
  const __loadHub = async h => { if (!HUBDATA[h] || !HUBDATA[h]._stub) return; try { const [d, D] = await Promise.all([__getJ("data/hubmap_" + h + ".json"), window.__EN ? __getJ("data/en/hubmap_" + h + ".json") : null]); if (d && HUBDATA[h]._stub) __fill(h, d, D); } catch (e) { } };
  const HUBCFG = {
    tokyo: { id: "tokyo", short: "Tokyo", ic: "Suica", kanji: "東京", jp: "上野から、みんなで", name: "Tokyo", coord: [35.7141, 139.7774], modes: [["all", "ทั้งหมด"], ["city", "เที่ยวในเมือง"], ["wide", "JR Tokyo Wide Pass"], ["east", "JR East Pass"], ["hakone", "Hakone + Fuji"]], px: null,
      flightQ: "Flights to TYO from BKK" },
    ...{"osaka": {"id": "osaka", "short": "Namba", "ic": "ICOCA", "kanji": "大阪", "jp": "難波から、みんなで", "name": "Osaka Namba", "coord": [34.6659, 135.5013], "modes": [["all", "ทั้งหมด"], ["osaka", "แพลน Namba"]], "px": {"flight": 13000, "hotelNight": 3000, "asOf": "ประมาณการ ไม่ใช่ข้อมูลสด"}, "flightQ": "Flights to KIX from BKK", "hotelQ": "Namba Osaka", "airName": "Osaka (KIX)", "passNote": "แพลนของฐานนี้คำนวณแล้วว่าส่วนใหญ่ไม่ต้องซื้อ Pass ใช้ ICOCA จ่ายตามจริงถูกกว่า ยกเว้นแพลน Koyasan ที่ตั๋ว Nankai คุ้ม"}, "sendai": {"id": "sendai", "short": "Sendai", "ic": "Suica", "kanji": "仙台", "jp": "仙台から、みんなで", "name": "Sendai Station", "coord": [38.2601, 140.8824], "modes": [["all", "ทั้งหมด"], ["sendai", "แพลน Sendai"]], "px": {"flight": 16000, "hotelNight": 3000, "asOf": "ประมาณการ ไม่ใช่ข้อมูลสด"}, "flightQ": "Flights to SDJ from BKK", "hotelQ": "Sendai Station", "airName": "Sendai (SDJ)", "passNote": "ดูผลเทียบ Pass กับตั๋วเดี่ยวในแต่ละแพลน (ตัวเลขอยู่ในหมายเหตุงบ)"}, "nagoya": {"id": "nagoya", "short": "Nagoya", "ic": "manaca / Suica", "kanji": "名古屋", "jp": "名古屋から、みんなで", "name": "Nagoya Station", "coord": [35.1709, 136.8815], "modes": [["all", "ทั้งหมด"], ["nagoya", "แพลน Nagoya"]], "px": {"flight": 12000, "hotelNight": 2800, "asOf": "ประมาณการ ไม่ใช่ข้อมูลสด"}, "flightQ": "Flights to NGO from BKK", "hotelQ": "Nagoya Station", "airName": "Nagoya (NGO)", "passNote": "ดูผลเทียบ Pass กับตั๋วเดี่ยวในแต่ละแพลน (ตัวเลขอยู่ในหมายเหตุงบ)"}, "fukuoka": {"id": "fukuoka", "short": "Hakata", "ic": "SUGOCA / Suica", "kanji": "福岡", "jp": "博多から、みんなで", "name": "Fukuoka Hakata", "coord": [33.5902, 130.4207], "modes": [["all", "ทั้งหมด"], ["fukuoka", "แพลน Hakata"]], "px": {"flight": 10000, "hotelNight": 2800, "asOf": "ประมาณการ ไม่ใช่ข้อมูลสด"}, "flightQ": "Flights to FUK from BKK", "hotelQ": "Hakata Station", "airName": "Fukuoka (FUK)", "passNote": "ดูผลเทียบ Pass กับตั๋วเดี่ยวในแต่ละแพลน (ตัวเลขอยู่ในหมายเหตุงบ)"}, "sapporo": {"id": "sapporo", "short": "Sapporo", "ic": "Kitaca / Suica", "kanji": "札幌", "jp": "札幌から、みんなで", "name": "Sapporo Station", "coord": [43.0687, 141.3508], "modes": [["all", "ทั้งหมด"], ["sapporo", "แพลน Sapporo"]], "px": {"flight": 17000, "hotelNight": 4000, "asOf": "ประมาณการ ไม่ใช่ข้อมูลสด"}, "flightQ": "Flights to CTS from BKK", "hotelQ": "Sapporo Station", "airName": "Sapporo (CTS)", "passNote": "ดูผลเทียบ Pass กับตั๋วเดี่ยวในแต่ละแพลน (ตัวเลขอยู่ในหมายเหตุงบ)"}, "okinawa": {"id": "okinawa", "short": "Naha", "ic": "OKICA", "kanji": "那覇", "jp": "那覇から、みんなで", "name": "Naha (Asahibashi)", "coord": [26.2124, 127.6792], "modes": [["all", "ทั้งหมด"], ["okinawa", "แพลน Naha"]], "px": {"flight": 15000, "hotelNight": 3500, "asOf": "ประมาณการ ไม่ใช่ข้อมูลสด"}, "flightQ": "Flights to OKA from BKK", "hotelQ": "Asahibashi Naha", "airName": "Okinawa (OKA)", "passNote": "โอกินาวาไม่มีพาสรวมแบบ JR ตัวเลขค่าเดินทางในแต่ละวันเที่ยวเป็นตั๋วเดี่ยว บัส Yui Rail เรือ หรือตั๋วเครื่องบิน พร้อมหมายเหตุราคารถเช่า"}} };
  const HB = (() => { let b = "tokyo"; try { b = (JSON.parse(localStorage.getItem("jp:state")) || {}).base || "tokyo"; } catch (e) { } return HUBCFG[b] || HUBCFG.tokyo; })();
  const MODS_RAW = JSON.parse(document.getElementById("modules").textContent), TX = HUBDATA.tokyo || { mods: [], plans: [], monthsExtra: {} };
  const fillDay = (d, M) => { const m = d.mod && M[d.mod]; if (m && m.day) ["title", "area", "transit", "passUsed", "must", "planB", "season", "stops", "eats"].forEach(k => { if (!(k in d) && k in m.day) { d[k] = JSON.parse(JSON.stringify(m.day[k])); const t = m.day._th && m.day._th[k]; if (t) d._th = Object.assign({}, d._th, { [k]: t }); } }); return d; };
  const PLANS = HB.id === "tokyo" ? (() => { const P = JSON.parse(document.getElementById("plans").textContent), M = Object.fromEntries(MODS_RAW.concat(TX.mods).map(m => [m.id, m])); TX.plans.forEach(p => { p.days.forEach(d => fillDay(d, M)); P.push(p); }); return P; })() : (() => { const hp = HUBDATA[HB.id].plans, mm = Object.fromEntries(HUBDATA[HB.id].mods.map(m => [m.id, m])); hp.forEach(p => { if (p.gen || p.car) p.days.forEach(d => { const m = mm[d.mod]; if (m && m.day) ["title", "area", "transit", "must", "planB", "stops", "eats"].forEach(k => { if (!(k in d) && k in m.day) { d[k] = m.day[k]; const t = m.day._th && m.day._th[k]; if (t) d._th = Object.assign({}, d._th, { [k]: t }); } }); }); }); return hp; })();
  const GUIDE = JSON.parse(document.getElementById("guide").textContent);
  const PASSTH = JSON.parse(document.getElementById("passth").textContent);
  const PASSCAT = JSON.parse(document.getElementById("passcat").textContent), JPMAP = JSON.parse(document.getElementById("jpmap").textContent);
  const PHOTOS = JSON.parse(document.getElementById("photos").textContent); Object.assign(PHOTOS, (HUBDATA._photos || {})[HB.id] || {});
  const PMON = JSON.parse(document.getElementById("pmon").textContent);
  // photos are packed into atlases (img/atNN.jpg, 448x280 cells, 6 per row); cut them back into per-photo data URLs before anything renders
  let PHR = false;
  let AERIAL = {}; fetch("data/aerial.json").then(r => r.ok ? r.json() : {}).then(j => { AERIAL = j || {}; }).catch(() => { }); // GSI aerial tiles: hover tooltip only (see scripts/add_gsi_aerial.py)
  const PH_READY = (async () => { try {
    const AT = {"01": "at01_ff2e42bb.webp", "02": "at02_0bcf3e2a.webp", "03": "at03_056ff625.webp", "04": "at04_6511ad89.webp", "05": "at05_e04c35e1.webp", "06": "at06_498aaf06.webp", "07": "at07_dcd414de.webp", "08": "at08_e75f64cd.webp", "09": "at09_f5c3cb5e.webp", "10": "at10_a0f3aa59.webp", "11": "at11_9135a5f5.webp", "12": "at12_eb5d592c.webp", "13": "at13_7f119758.webp", "14": "at14_52d53d25.webp", "15": "at15_7440d2b7.webp", "16": "at16_2ba4d64b.webp", "17": "at17_4883f7d9.webp", "18": "at18_fa335484.webp", "19": "at19_6f538ade.webp", "20": "at20_ea6890e5.webp", "21": "at21_008b2758.webp", "22": "at22_d2e58d75.webp", "23": "at23_d20a2f38.webp", "24": "at24_05260f74.webp", "25": "at25_ba59bd63.webp", "26": "at26_3667ad9d.webp", "27": "at27_5f397fc0.webp", "28": "at28_17ff04be.webp", "29": "at29_8e004cbf.webp", "30": "at30_8808c698.webp", "31": "at31_54805126.webp", "32": "at32_8597af8c.webp", "33": "at33_7d594e22.webp", "34": "at34_014ef91f.webp", "35": "at35_57e63020.webp", "36": "at36_12347d61.webp", "37": "at37_abd64f52.webp", "38": "at38_a23f00e8.webp", "39": "at39_76fdc644.webp", "40": "at40_95e2a8ad.webp", "41": "at41_6a0179ce.webp", "42": "at42_9b349bca.webp", "43": "at43_dd5e75ed.webp", "44": "at44_118d1788.webp", "45": "at45_ac1a560e.webp", "46": "at46_2a160cce.webp", "47": "at47_606b8d54.webp", "48": "at48_639d5f64.webp", "49": "at49_1b3cb654.webp", "50": "at50_cdbd5ee1.webp", "51": "at51_b5457ca6.webp", "52": "at52_4ccac26b.webp", "53": "at53_62ea7119.webp", "54": "at54_503f4ac2.webp", "55": "at55_82f00c5e.webp", "56": "at56_64737f72.webp", "57": "at57_9ee8e266.webp", "58": "at58_f21af1ea.webp", "59": "at59_8b8c1e19.webp", "60": "at60_4841511e.webp", "61": "at61_8e4e3ccd.webp", "62": "at62_b85800e8.webp", "63": "at63_e8c8d1a1.webp", "64": "at64_0fff1786.webp", "65": "at65_46f573ea.webp", "66": "at66_e6e90f26.webp", "67": "at67_0a19fb09.webp", "68": "at68_6dda37e7.webp", "69": "at69_1184cbb1.webp", "70": "at70_e8164cf9.webp", "71": "at71_ae9c11cb.webp", "72": "at72_46df3ef1.webp", "73": "at73_b66bad3c.webp", "74": "at74_26263039.webp", "75": "at75_7b886e67.webp", "76": "at76_3a8278bc.webp", "77": "at77_3eabaf3a.webp", "78": "at78_10c40005.webp", "79": "at79_405ddf93.webp", "80": "at80_c61eac91.webp", "81": "at81_a4780216.webp", "82": "at82_c1aa4db9.webp", "83": "at83_36ecd18c.webp", "84": "at84_e2704491.webp", "85": "at85_a8b56dca.webp", "86": "at86_413ead3e.webp", "87": "at87_7d5da429.webp", "88": "at88_95a8cbe0.webp", "90": "at90_cda95790.webp", "91": "at91_43f9eaad.webp", "92": "at92_2abf305f.webp", "93": "at93_acdca432.webp", "94": "at94_d5fab568.webp", "95": "at95_5c0b78f4.webp", "96": "at96_a79d2229.webp", "97": "at97_95eab852.webp", "98": "at98_37128dd1.webp", "99": "at99_982499a2.webp", "100": "at100_5db61326.webp", "101": "at101_124e0750.webp", "102": "at102_46f5711a.webp", "103": "at103_a3114f9a.webp", "104": "at104_7ce08467.webp", "105": "at105_e2c10e54.webp", "106": "at106_7bc6d249.webp", "107": "at107_ef9f112b.webp", "108": "at108_1c93198f.webp", "109": "at109_d034f6da.webp", "110": "at110_01652920.webp", "111": "at111_e8ad574d.webp", "112": "at112_aac7be03.webp", "113": "at113_cec7e6cd.webp", "114": "at114_d0499892.webp", "115": "at115_35c6d33d.webp", "116": "at116_64c9758a.webp", "117": "at117_811671cd.webp", "118": "at118_af8fbd66.webp", "119": "at119_acdca432.webp", "120": "at120_bf108247.webp", "121": "at121_e799870f.webp", "122": "at122_acdca432.webp", "123": "at123_bf108247.webp", "124": "at124_5abc6acf.webp", "125": "at125_acdca432.webp", "126": "at126_bf108247.webp", "127": "at127_2d6981f2.webp", "128": "at128_acdca432.webp", "129": "at129_0d348169.webp", "130": "at130_5e93f236.webp", "131": "at131_ca5def97.webp", "132": "at132_acdca432.webp", "133": "at133_0c7b5390.webp"}; window.__AT = AT; /* atlases are only used for hover-tooltip sprites; list photos are single small files img/p/NN_k.webp */
    const items = []; const walk = o => { if (o && typeof o === "object") { if (typeof o.f === "string" && /^at\d+:\d+$/.test(o.f)) items.push(o); else Object.values(o).forEach(walk); } };
    walk(PHOTOS); walk(PMON);
    for (const o of items) { const [n, k] = o.f.slice(2).split(":"); const u = "img/p/" + n + "_" + k + ".webp"; Object.defineProperty(o, "f", { value: u, enumerable: true, configurable: true, writable: true }); }
  } catch (e) { } })();
  // a photo may have season versions (photo.z = [{m: [months], s: "sp"|"au", f, a, l, p}]): the month is the visitor's, or the plan's own when the plan is not made for that month (or "all months" is on)
  const planMo = p => { const ms = p && p.months; return ms && ms.length && (S.mall || !ms.includes(S.month)) ? ms[0] : S.month; };
  let PHPL = {}; const phMonth = () => { if (S.tab !== "plan") return S.month; if (PHPL.id !== S.planId || !PHPL.p) PHPL = { id: S.planId, p: PLANS.find(x => x.id === S.planId) }; return planMo(PHPL.p); };
  const phOf = (name, mo) => { if (!PHR) return null; const M = mo || phMonth(), m = PMON[name] && PMON[name][M]; if (m) return m; const q = PHOTOS[name]; return (q && q.z && q.z.find(x => x.m.includes(M))) || q; };
  const DMAPS = JSON.parse(document.getElementById("dmaps").textContent); Object.assign(DMAPS, (HUBDATA._dmaps || {})[HB.id] || {});
  PLANS.forEach(p => p.days.forEach(d => { if (!d.mod && !d.bgk && DMAPS[p.id + "-d" + d.n]) d.bgk = p.id + "-d" + d.n; }));
  const MODE_KJ = {city:"街",wide:"広",east:"東",hakone:"富",zone:"線",osaka:"関",sendai:"仙",nagoya:"名",fukuoka:"福",sapporo:"札",okinawa:"沖"};
  const MODE_NAME = {city:"ในเมือง",wide:"Tokyo Wide",east:"JR East",hakone:"Hakone·Fuji",zone:"Pass โซน",osaka:"Kansai",sendai:"Tohoku",nagoya:"Chubu",fukuoka:"Kyushu",sapporo:"Hokkaido",okinawa:"Okinawa"}; MODE_NAME.auto = "แผนอัตโนมัติ"; MODE_KJ.auto = "自"; MODE_NAME.car = "แผนขับรถ"; MODE_KJ.car = "車";
  const THEMES = [["sakura","ซากุระ"],["foliage","ใบไม้เปลี่ยนสี"],["shop","ช้อปปิ้ง"],["food","สายกิน"],["nature","ธรรมชาติ"],["onsen","ออนเซ็น"],["snow","หิมะ & ฤดูหนาว"],["photo","ถ่ายรูป/วิวสวย"],["festival","เทศกาล/อีเวนต์"],["culture","ประวัติศาสตร์/วัฒนธรรม"],["night","ไนต์ไลฟ์/ซาเก"],["anime","อนิเมะ/ป๊อปคัลเจอร์"],["park","สวนสนุก"],["chill","ชิลๆ เดินน้อย"]];
  const TH = Object.fromEntries(THEMES);
  const store = { get(k){ try { return JSON.parse(localStorage.getItem("jp:"+k)); } catch { return null; } },
                  set(k,v){ try { localStorage.setItem("jp:"+k, JSON.stringify(v)); } catch {} } };
  const S = Object.assign({ tab:"pick", mode:"all", themes:[], len:6, planId:null, day:0 }, store.get("state") || {});
  S.base = HB.id;
  if (S.planId && !PLANS.find(p => p.id === S.planId)) S.planId = null;
  // self-drive plans: the module day was written for public transport, so drop the station / bus terminal / ferry stops and the train-based clock times
  const CAR_TRANSIT_RX = /Terminal|Station|Airport|Port|Ferry|ターミナル|駅|空港|港|สถานี|เทอร์มินัล|ท่าเรือ|ขึ้นรถ|นั่งรถ|ยุยเรล|รถด่วน|รถบัส|รถไฟ|Skyliner|Shinkansen/i;
  const MIX3H = [[/\s*และคืนรถให้ทันก่อนเช็คอินอย่างน้อย 3 ชม\./, " และคืนรถที่สนามบิน แล้วเที่ยวต่อด้วยรถไฟ"], [/,?\s*(?:and )?return the car at least 3 h before check-in/i, ", and return the car at the airport (the trip then continues by train)"]];
  // the same days in the same months stored under two ids: only the first one is listed (a shared link to the other still opens)
  { const seen = new Map(); PLANS.forEach(p => { if (p.car || !(p.days || []).length || !p.days.every(d => d.mod)) return; const k = p.days.map(d => d.mod).join(","), L = seen.get(k) || []; if (L.some(q => !q.months || !p.months || q.months.some(m => p.months.includes(m)))) p._dup = true; else { L.push(p); seen.set(k, L); } }); }
  PLANS.filter(p => p.car && p.carPlan && p.carPlan.mix).forEach(p => { const fx = d => { if (d && d.transit) MIX3H.forEach(([a, b]) => { d.transit = d.transit.replace(a, b); }); }; p.days.forEach(fx); ((p.en || {}).days || []).forEach(fx); });
  PLANS.filter(p => p.car).forEach(p => p.days.forEach(d => { if (d._carFixed) return; d._carFixed = 1; if (d.cityTrain) { d.transit = [d.intro, d.transit, d.outro].filter(Boolean).join(" · "); return; } d.stops = (d.stops || []).filter(s => !CAR_TRANSIT_RX.test(thOf(s, "name") || "")).map(s => Object.assign({}, s, { time: "" })); }));
  // The user's changes to a plan day are stored as operations (EDITS[planId][day n] = {b: which day it was made on, ops: [...]}) and replayed on the current
  // day, so later data fixes reach edited days; when that day number now holds another day, the edit is left out. Entries with "stops" are full copies from older versions.
  // Code that changes a day works on a copy, never in place: rawDays keeps the plan's own days by reference.
  const RAWD = new WeakMap(), rawDays = p => { let r = RAWD.get(p); if (!r) RAWD.set(p, r = p.days.slice()); return r; };
  let EDITS = store.get("edits") || {};
  const dayKey = d => d.mod || d.bgk || "", copyOf = o => JSON.parse(JSON.stringify(o));
  // a stop is remembered by place and position, not by name (names change with the language and with text fixes)
  const stopAt = (list, r) => { const g = pg(r.g), c = (list || []).map((s, i) => ({ i, k: g && pg(s.gps) ? hav(g, pg(s.gps)) : g || pg(s.gps) ? 9 : 0 })).filter(x => x.k < 0.2).sort((a, b) => Math.abs(a.i - r.i) - Math.abs(b.i - r.i)); return c.length ? c[0].i : -1; };
  const editOp = (d, o) => {
    if (o.t === "shift") d.stops.forEach(x => { const m = tmNum(x.time); if (m != null) x.time = tmStr(Math.max(0, m + o.v)); });
    else if (o.t === "rm") { const k = stopAt(d.stops, o); if (k >= 0 && d.stops.length > 1) d.stops.splice(k, 1); }
    else if (o.t === "add") { const m = MOD[o.m], L = m ? ((m.day || {}).stops || []).concat(m.more || []) : [], k = stopAt(L, o); if (k >= 0) { const c = copyOf(L[k]); c.time = ""; c.star = false; d.stops.push(c); } }
    else if (o.t === "swap") { const m = MOD[o.m]; if (!m) return; const md = copyOf(m.day); ["title", "area", "transit", "must", "planB", "season", "stops", "eats"].forEach(k => { if (md[k] != null) d[k] = md[k]; }); d.mod = m.id; delete d.bgk; delete d.board; delete d.whyFull; d.suggest = md.suggest || undefined; } };
  const editDay = (d, e) => { if (!e) return d; if (e.stops) return copyOf(e); if (!Array.isArray(e.ops) || e.b !== dayKey(d)) return d; const c = copyOf(d); c.stops = c.stops || []; e.ops.forEach(o => editOp(c, o)); c.aiEdited = c.userEdited = true; return c; };
  const editPlan = p => { const raw = rawDays(p), ed = EDITS[p.id]; p.days = ed ? raw.map(d => editDay(d, ed[d.n])) : raw.slice(); };
  const applyEdits = () => PLANS.forEach(p => { if (EDITS[p.id] || RAWD.has(p)) editPlan(p); });
  const saveEdits = () => store.set("edits", EDITS);
  let anim = true;
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const EMO = /(\p{Extended_Pictographic}|\p{Regional_Indicator}|️|‍)/gu;
  const E = s => esc(String(s ?? "").replace(EMO, "").trim());
  const safeUrl = u => (typeof u === "string" && /^https:\/\//.test(u)) ? u : null;
  // ---------- phone-only density helpers (max-width 600px, same breakpoint as the CSS): the desktop layout is untouched
  const MOB = () => { try { return window.matchMedia("(max-width:600px)").matches; } catch (e) { return false; } };
  try { window.matchMedia("(max-width:600px)").addEventListener("change", () => { try { draw(); } catch (e) { /* not ready yet */ } }); } catch (e) { /* old browser */ }
  // Build-your-own page on a phone: the option chips (month, style, travel mode, days, Pass, pace ...) are turned into drop-downs.
  // The drop-downs only press the original buttons, so the planner logic is untouched; wide screens keep the chips.
  const fireAct = (a, v) => { const x = document.createElement("button"); x.dataset.act = a; if (v != null) x.dataset.v = v; document.body.appendChild(x); x.click(); x.remove(); };
  const mobLib = () => {
    const pick = document.querySelector("#app .pick:not(.apnew)"); if (!pick || pick.classList.contains("mfx") || !pick.querySelector("button[data-act]")) return; // the build-your-own settings row already uses drop-downs
    const LBL = { month: tx("เดือนที่ไป", "Month"), lt: tx("แนวที่ชอบ", "Style"), mode: tx("วิธีเดินทาง", "Travel"), len: tx("จำนวนวัน", "Days"), strat: tx("Pass", "Pass"), maxP: tx("Pass สูงสุด", "Max passes"), pace: tx("จังหวะ", "Pace"), maxMin: tx("เดินทางไกลสุด", "Longest leg"), over: tx("เมืองไกลที่ต้องค้าง", "Far overnight towns") };
    const by = {}, order = [];
    pick.querySelectorAll("button[data-act]").forEach(b => {
      const a = b.dataset.act, v = b.dataset.v || ""; let key, val;
      if (a === "month" || a === "len") { key = a; val = v; } else if (a === "lt") { key = "lt"; val = v; } else if (a === "ltall") { key = "lt"; val = ""; }
      else if (a === "apset") { const i = v.indexOf(":"); key = v.slice(0, i); val = v.slice(i + 1); } else return;
      if (!by[key]) { by[key] = { act: a === "ltall" ? "lt" : a, opts: [], cur: "" }; order.push(key); }
      const g = by[key], on = b.getAttribute("aria-pressed") === "true"; g.opts.push([val, b.textContent.trim()]); if (on) g.cur = val;
    });
    const html = order.filter(k => LBL[k] && !(k === "maxP" && by.strat && by.strat.cur === "none")).map(k => {
      const g = by[k]; let opts = g.opts, cur = g.cur;
      if (k === "over") { opts = [["0", tx("ไม่รวม", "No")], ["1", opts[0][1]]]; cur = g.cur === "1" ? "1" : "0"; }
      if (k === "lt") { opts = opts.map(o => o[0] === "" ? ["", tx("ทุกแนว", "All styles")] : o); }
      return `<label class="msel"><span>${E(LBL[k])}</span><select data-mk="${k}" data-ma="${g.act}" data-mcur="${esc(cur)}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${E(l)}</option>`).join("")}</select></label>`;
    }).join("");
    pick.classList.add("mfx"); pick.insertAdjacentHTML("afterbegin", `<div class="mfilter m2">${html}</div>`);
  };
  // Phone chrome: scrolling down hides the header, tab bar and floating buttons, scrolling up brings them back (CSS class on <html>, phone only)
  (() => {
    try { if (!document.getElementById("topScrim")) { const sc = document.createElement("div"); sc.id = "topScrim"; sc.setAttribute("aria-hidden", "true"); document.body.appendChild(sc); } } catch (e) { /* no body yet */ }
    const root = document.documentElement; let ly = window.scrollY, tick = false;
    const upd = () => { tick = false; if (!MOB()) { root.classList.remove("chrome-hide"); return; } const y = window.scrollY, d = y - ly;
      if (y < 90) root.classList.remove("chrome-hide"); else if (d > 8) root.classList.add("chrome-hide"); else if (d < -6) root.classList.remove("chrome-hide");
      if (Math.abs(d) > 6) ly = y; };
    window.addEventListener("scroll", () => { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
  })();
  // Plan page on a phone: day count and share/copy/print become drop-downs that press the original (hidden) buttons; stop text becomes bullets; map-source captions are dropped.
  const miniToast = msg => { let t = document.getElementById("miniToast"); if (!t) { t = document.createElement("div"); t.id = "miniToast"; t.setAttribute("role", "status"); document.body.appendChild(t); } t.textContent = msg; t.classList.add("on"); clearTimeout(miniToast.h); miniToast.h = setTimeout(() => t.classList.remove("on"), 2400); };
  const mobPlan = () => {
    const act = document.querySelector("#app header.ph .actions"); if (!act || act.classList.contains("mpx")) return;
    const lens = [...act.querySelectorAll('button[data-act="len"]')];
    let html = "";
    if (lens.length) html += `<label class="msel"><span>${E(tx("จำนวนวัน", "Days"))}</span><select data-mp="len">${lens.map(b => `<option value="${esc(b.dataset.v)}"${b.getAttribute("aria-pressed") === "true" ? " selected" : ""}>${E(b.textContent.trim())}</option>`).join("")}</select></label>`;
    html += `<label class="msel"><span>${E(tx("แชร์ · คัดลอก · พิมพ์", "Share, copy, print"))}</span><select data-mp="out"><option value="">${E(tx("เลือก…", "Choose…"))}</option><option value="share">${E(tx("แชร์ลิงก์แพลนนี้", "Share this plan link"))}</option><option value="copy">${E(tx("คัดลอกสรุป (วางใน LINE)", "Copy summary (paste in LINE)"))}</option><option value="img">${E(tx("แชร์เป็นรูป", "Share as image"))}</option><option value="ps">${E(tx("พิมพ์/PDF แบบย่อ", "Print / PDF, short"))}</option><option value="pf">${E(tx("พิมพ์/PDF แบบเต็ม (มีรูป)", "Print / PDF, full (with photos)"))}</option></select></label>`;
    const fv = act.querySelector('button[data-act="fav"]'); if (fv) html += `<button type="button" class="btn mfav" data-act="fav" data-id="${esc(fv.dataset.id)}" aria-pressed="${fv.getAttribute("aria-pressed")}">${esc(fv.textContent.trim())}</button>`;
    act.classList.add("mpx"); act.insertAdjacentHTML("afterbegin", `<div class="mfilter m2 mpbar">${html}</div>`);
  };
  const hiBullets = txt => {
    const ul = document.createElement("ul"); ul.className = "hi-list";
    const add = (parent, text, alt) => { const li = document.createElement("li"); if (alt) li.className = "alt"; li.textContent = text; parent.appendChild(li); return li; };
    String(txt).split(" | ").forEach((alt, ai) => {
      alt.split(/;\s+/).forEach((seg, si) => { seg = seg.trim(); if (!seg) return; const isAlt = ai > 0 && si === 0;
        const c = seg.indexOf(": "); const rest = c > 0 ? seg.slice(c + 2) : "";
        const items = rest ? rest.split(/,\s+(?![^()]*\))/).map(x => x.trim()).filter(Boolean) : [];
        if (c > 0 && c < 90 && items.length >= 3 && !/[.!?]\s/.test(rest) && items.every(x => x.length <= 60 && !/^(?:and|or|but|which|so)\s/i.test(x))) { // a real list; running text with commas stays one sentence
          const li = add(ul, seg.slice(0, c + 1), isAlt); const sub = document.createElement("ul"); items.forEach(x => add(sub, x, false)); li.appendChild(sub); }
        else add(ul, seg, isAlt); });
    });
    return ul;
  };
  const mobDay = () => {
    document.querySelectorAll("#app .dh .note:not(.n1)").forEach(n => { if (n.dataset.nt) return; n.dataset.nt = "1"; n.classList.add("ncl"); });
    document.querySelectorAll("#app .dh .facts .wide:not(.keep)").forEach(w => { if (w.dataset.nt) return; const dd = w.querySelector("dd"); if (dd && dd.textContent.length > 110) { w.dataset.nt = "1"; w.classList.add("ncl"); } });
    document.querySelectorAll("#app .st-body p.hi").forEach(p => { if (p.dataset.b) return; const t = p.textContent; if (t.length < 70) { p.dataset.b = "1"; return; } p.replaceWith(hiBullets(t)); });
    document.querySelectorAll("#app p.mp-note").forEach(p => { if (/OpenStreetMap|OpenFreeMap/.test(p.textContent)) p.remove(); });
  };
  // Pass options and the Season page on a phone: option chips become drop-downs (they press the original hidden buttons); the two wide tables become cards / a 12-month bar.
  const mobPass = () => {
    document.querySelectorAll("#app .kmapcard .kside .step").forEach(step => {
      if (step.dataset.m || !step.querySelector('[data-act="pcat"],[data-act="hpass"]')) return; step.dataset.m = "1";
      const groups = []; let g = { label: "", opts: [] }, cur = "";
      groups.push(g);
      [...step.children].forEach(c => {
        if (c.classList.contains("label")) { g = { label: c.textContent.trim(), opts: [] }; groups.push(g); return; }
        c.querySelectorAll('button[data-act="pcat"], button[data-act="hpass"], button[data-act="hubpass"]').forEach(b => {
          const hub = b.dataset.act === "hubpass", v = b.dataset.act + "|" + (b.dataset.v || ""); let lab = b.textContent.trim(); if (!hub && /^อีก \d+/.test(lab)) return;
          (hub ? (groups.find(x => x.label === "§") || groups[groups.push({ label: "§", opts: [] }) - 1]) : g).opts.push([v, lab]);
          if (b.getAttribute("aria-pressed") === "true") cur = v;
        });
      });
      const hubGroup = groups.find(x => x.label === "§"); if (hubGroup) hubGroup.label = tx("เพิ่มเติม", "More");
      const html = groups.filter(x => x.opts.length).map(x => x.label ? `<optgroup label="${esc(x.label)}">${x.opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${E(l)}</option>`).join("")}</optgroup>` : x.opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${E(l)}</option>`).join("")).join("");
      const fold = step.closest("details.mapfold"); (fold || step).insertAdjacentHTML("beforebegin", `<label class="msel mpc"${fold ? ' style="margin:0 0 12px"' : ""}><span>${E(tx("Pass / หมวดทริป", "Pass / trip type"))}</span><select data-mpc>${html}</select></label>`);
      step.style.display = "none";
    });
  };
  const mobSeason = () => {
    const fm = [...document.querySelectorAll('#app [data-act="fmon"]')];
    if (fm.length && !fm[0].parentElement.dataset.m) {
      const box = fm[0].parentElement; box.dataset.m = "1"; const cur = (fm.find(b => b.getAttribute("aria-pressed") === "true") || { dataset: {} }).dataset.v || "";
      box.insertAdjacentHTML("beforebegin", `<label class="msel" style="max-width:240px"><span>${E(tx("เดือน", "Month"))}</span><select data-mfm>${fm.map(b => `<option value="${esc(b.dataset.v)}"${b.dataset.v === cur ? " selected" : ""}>${E(b.textContent.trim())}</option>`).join("")}</select></label>`);
      box.style.display = "none";
    }
    document.querySelectorAll("#app table.cmp").forEach(tb => {
      if (tb.dataset.m) return; tb.dataset.m = "1";
      const wrap = tb.closest(".tblwrap") || tb, heads = [...tb.querySelectorAll("thead th")].map(th => th.textContent.trim()), rows = [...tb.querySelectorAll("tbody tr")];
      if (heads.length === 13) { // flowers x 12 months: one name line + a 12-cell bar per flower
        const g = document.createElement("div"); g.className = "gantt"; const head = document.createElement("div"); head.className = "gmon";
        heads.slice(1).forEach(h => { const sp = document.createElement("span"); sp.textContent = h; head.appendChild(sp); }); g.appendChild(head);
        rows.forEach(tr => { const tds = [...tr.children], row = document.createElement("div"); row.className = "grow";
          const nm = document.createElement("div"); nm.className = "gname"; nm.textContent = tds[0].textContent.trim(); row.appendChild(nm);
          const bar = document.createElement("div"); bar.className = "gbar";
          tds.slice(1).forEach(td => { const c = document.createElement("i"), sp = td.querySelector("span"); if (sp) c.style.background = sp.style.background; if (td.style.background && td.style.background !== "transparent") c.classList.add("now"); bar.appendChild(c); });
          row.appendChild(bar); g.appendChild(row); });
        wrap.insertAdjacentElement("afterend", g); wrap.style.display = "none";
      } else { // city table: one line per city + a thin timeline on a shared date axis (recommended range as a bar, dot = expected peak); falls back to cards when dates cannot be read
        const MN = { "ม.ค.": 1, "ก.พ.": 2, "มี.ค.": 3, "เม.ย.": 4, "พ.ค.": 5, "มิ.ย.": 6, "ก.ค.": 7, "ส.ค.": 8, "ก.ย.": 9, "ต.ค.": 10, "พ.ย.": 11, "ธ.ค.": 12 }, CUM = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334], NAMES = Object.keys(MN);
        const DRE = /(\d{1,2})\s*(ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)/g;
        const doy = m => CUM[MN[m[2]] - 1] + (+m[1]), lab = d => { let mi = 11; while (CUM[mi] >= d) mi--; return (d - CUM[mi]) + " " + NAMES[mi]; };
        const data = rows.map(tr => { const tds = [...tr.children]; let peak = null, peakTxt = "", peakHead = "", a = null, b = null, rangeTxt = "", rangeHead = "";
          tds.slice(2).forEach((td, ix) => { const t = td.textContent.trim(), ms = [...t.matchAll(DRE)], head = (heads[ix + 2] || "").replace(/\s*\(.*?\)\s*/g, "").trim();
            if (ms.length === 2 && /[–-]/.test(t) && a === null) { a = doy(ms[0]); b = doy(ms[1]); rangeTxt = t; rangeHead = head; }
            else if (ms.length === 1 && peak === null) { peak = doy(ms[0]); peakTxt = t; peakHead = head; } });
          return { tr, tds, peak, peakTxt, peakHead, a, b, rangeTxt, rangeHead }; });
        const ok = data.filter(d => d.a !== null && d.b !== null && d.b >= d.a);
        let node = null;
        if (ok.length >= 2) {
          const lo = Math.min(...ok.map(d => Math.min(d.a, d.peak == null ? d.a : d.peak))) - 2, hi = Math.max(...ok.map(d => Math.max(d.b, d.peak == null ? d.b : d.peak))) + 2, span = Math.max(1, hi - lo), pct = v => (100 * (v - lo) / span).toFixed(1) + "%";
          node = document.createElement("div"); node.className = "cmin";
          const ax = document.createElement("div"); ax.className = "cax"; [lab(lo), lab(Math.round((lo + hi) / 2)), lab(hi)].forEach(t => { const sp = document.createElement("span"); sp.textContent = t; ax.appendChild(sp); }); node.appendChild(ax);
          data.forEach(d => { const row = document.createElement("div"); row.className = "crow"; if (d.tr.style.background) row.classList.add("hi");
            const top = document.createElement("div"); top.className = "cr-top"; const nm = document.createElement("b"); nm.textContent = d.tds[0].textContent.trim(); top.appendChild(nm);
            if (d.tds[1]) { const st = document.createElement("span"); st.className = "tc-st"; [...d.tds[1].childNodes].forEach(n => st.appendChild(n.cloneNode(true))); top.appendChild(st); } row.appendChild(top);
            if (d.a !== null && d.b !== null && d.b >= d.a) { const bar = document.createElement("div"); bar.className = "cbar"; const fill = document.createElement("i"); fill.style.left = pct(d.a); fill.style.width = (100 * (d.b - d.a + 1) / span).toFixed(1) + "%"; bar.appendChild(fill);
              if (d.peak !== null) { const dot = document.createElement("u"); dot.style.left = pct(d.peak); bar.appendChild(dot); } row.appendChild(bar); }
            const sub = document.createElement("div"); sub.className = "cr-sub"; sub.textContent = [d.peakTxt ? (d.peakHead + " " + d.peakTxt).trim() : "", d.rangeTxt ? (d.rangeHead + " " + d.rangeTxt).trim() : ""].filter(Boolean).join(" · "); if (sub.textContent) row.appendChild(sub);
            node.appendChild(row); });
        } else {
          node = document.createElement("div"); node.className = "tcards";
          rows.forEach(tr => { const tds = [...tr.children], card = document.createElement("div"); card.className = "tcard"; if (tr.style.background) card.style.background = tr.style.background;
            const top = document.createElement("div"); top.className = "tc-top"; const nm = document.createElement("b"); nm.textContent = tds[0].textContent.trim(); top.appendChild(nm);
            if (tds[1]) { const st = document.createElement("span"); st.className = "tc-st"; [...tds[1].childNodes].forEach(n => st.appendChild(n.cloneNode(true))); top.appendChild(st); } card.appendChild(top);
            tds.slice(2).forEach((td, ix) => { const t = td.textContent.trim(); if (!t || t === "—" || t === "-") return; const r = document.createElement("div"); r.className = "tc-row";
              const k = document.createElement("span"); k.textContent = heads[ix + 2] || ""; const v = document.createElement("span"); v.textContent = t; r.appendChild(k); r.appendChild(v); card.appendChild(r); });
            node.appendChild(card); });
        }
        wrap.insertAdjacentElement("afterend", node); wrap.style.display = "none";
      }
    });
  };
  // Generic phone rule: a single-choice chip group with 5+ options becomes a drop-down (the hidden chips are pressed on change); trip page actions become two drop-downs.
  const MG_SKIP = new Set(["ptab", "ttab", "itab", "viewday", "todaygo", "pcity", "themes", "lt", "ltall", "sel", "stripgo", "kfilt", "pmap", "hmv", "cq", "pcat", "hpass", "hubpass", "apset", "len", "fmon", "lenstep", "hpmore", "tab", "mall", "month_"]);
  let mgN = 0;
  const mobChips = () => {
    document.querySelectorAll("#app .chips").forEach(c => {
      if (c.dataset.mg || c.offsetParent === null || c.closest(".mfilter, .itabs, .ptabs, [data-m]")) return;
      const bs = [...c.querySelectorAll(":scope > button[data-act]")]; if (bs.length < 5) return;
      const acts = new Set(bs.map(b => b.dataset.act)); if (acts.size !== 1) return; const act = [...acts][0]; if (MG_SKIP.has(act) && act !== "month") return;
      if (bs.filter(b => b.getAttribute("aria-pressed") === "true").length > 1) return;
      const id = String(++mgN); c.dataset.mg = id; const step = c.closest(".step"), lab = step && step.querySelector(":scope > .label"), cur = bs.findIndex(b => b.getAttribute("aria-pressed") === "true");
      const label = lab ? lab.textContent.trim().replace(/^\d+\s*/, "") : (act === "month" ? tx("เดือนที่ไป", "Month") : tx("เลือก", "Choose"));
      c.insertAdjacentHTML("beforebegin", `<label class="msel mg"><span>${E(label)}</span><select data-mg="${id}">${bs.map((b, i) => `<option value="${i}"${i === cur ? " selected" : ""}>${E(b.textContent.trim())}</option>`).join("")}</select></label>`);
      c.style.display = "none"; if (lab) lab.style.display = "none";
    });
  };
  const mobTrip = () => {
    const act = [...document.querySelectorAll("#app .actions")].find(a => a.querySelector('[data-act="copytrip"]')); if (!act || act.classList.contains("mpx")) return;
    const o = (v, l) => `<option value="${v}">${E(l)}</option>`;
    const html = `<label class="msel"><span>${E(tx("แชร์ · คัดลอก · พิมพ์", "Share, copy, print"))}</span><select data-mt="out"><option value="">${E(tx("เลือก…", "Choose…"))}</option>${o("copy", tx("คัดลอกสรุปส่งเพื่อน", "Copy summary"))}${o("code", tx("แชร์ทริป (รหัส)", "Share trip (code)"))}${o("imp", tx("นำเข้าทริป", "Import a trip"))}${o("ps", tx("พิมพ์/PDF แบบย่อ", "Print / PDF, short"))}${o("pf", tx("พิมพ์/PDF แบบเต็ม (มีรูป)", "Print / PDF, full"))}</select></label><label class="msel"><span>${E(tx("เพิ่มวัน", "Add a day"))}</span><select data-mt="add"><option value="">${E(tx("เลือก…", "Choose…"))}</option>${o("arr", tx("+ วันมาถึง", "+ Arrival day"))}${o("dep", tx("+ วันกลับ", "+ Departure day"))}</select></label>`;
    act.classList.add("mpx", "mpx2"); act.insertAdjacentHTML("afterbegin", `<div class="mfilter m2 mpbar">${html}</div>`);
    document.querySelectorAll("#app p.sub").forEach(p => { if (/A\/B\/C/.test(p.textContent)) p.remove(); });
  };
  document.addEventListener("click", e => { const n = e.target.closest && e.target.closest("#app .dh [data-nt]"); if (!n || e.target.closest("a, button, summary, details")) return; n.classList.toggle("ncl"); });
  const howBtn = () => `<button class="howbtn" type="button" data-act="howto" aria-expanded="${!!S.how}">${E(tx("วิธีใช้", "How to use"))} ${S.how ? "▴" : "▾"}</button>`;
  const ic = (id, cls = "") => `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const yen = n => (typeof n === "number" && n > 0) ? "¥" + n.toLocaleString("en-US") : (n === 0 ? (window.__EN ? "Free" : "ฟรี") : "—");
  const PASS_NAME = { wide: "Wide Pass", east: "JR East Pass", other: "Pass เฉพาะทาง", none: "ไม่ใช้ Pass" };
  function thOf(o, k) { const t = o && o._th && o._th[k]; return t && t[0] === o[k] ? t[1] : o && o[k]; } // a function declaration: it is used above this line while the plans are prepared
  const passInfo = d => { if (d && d._pk) return d._pk; const t = String((d && thOf(d, "passUsed")) || ""), head = t.split("—")[0];
    if (!t || /^\s*(none|ยังไม่ใช้|ตั๋วเดี่ยว)/i.test(t)) return "none";
    { const hd = head.replace(/\([^)]*(ใช้ไม่ได้|ไม่ครอบคลุม)[^)]*\)/g, "").replace(/[;,]?\s*(Tokyo\s+)?Wide(\s*Pass)?\s*(ใช้ไม่ได้|ไม่ครอบคลุม)[^;,)]*/gi, ""), iw = hd.search(/wide/i), ie = hd.search(/east\s*pass/i);
      if (iw >= 0 && (ie < 0 || iw < ie)) return "wide"; if (ie >= 0) return "east"; }
    if (/วันที่\s*\d+\s*\/\s*\d+/.test(head) || (/pass|ticket|passport/i.test(head) && !/ไม่ใช้/.test(head))) return "other";
    return "none"; };
  const passBadge2 = d => { const k = passInfo(d); return `<em class="pkb pk-${k}">${k === "none" ? "จ่ายตามเที่ยว" : k === "wide" ? "Wide" : k === "east" ? "East" : "Pass"}</em>`; };
  const dayRange = a => a.map(i => "D" + (i + 1)).join(", ");
  const passNm = d => d._pn || (m => m ? m[0].replace(/\s+(?:day|วันที่|วัน)\s*\d.*$/i, "").trim() : "")(/^[A-Za-z0-9'’&+\-–. \u0e00-\u0e7f]*(?:Pass(?:port)?|Ticket)\b[^(—;:·/]*/i.exec(String(d.passUsed || "").replace(/^ใช้\s*/, ""))) || PASS_NAME[passInfo(d)];
  function passSummary(days) {
    const byN = new Map(), none = [], cnt = n => tx(n + " วัน", n + (n === 1 ? " day" : " days")); days.forEach((d, i) => { if (passInfo(d) === "none") { none.push(i); return; } let nm = passNm(d); nm = [...byN.keys()].find(k => k.toLowerCase() === String(nm).toLowerCase()) || nm; if (!byN.has(nm)) byN.set(nm, []); byN.get(nm).push(i); });
    const parts = [], gaps = []; byN.forEach((ix, nm) => { parts.push(`<b>${E(nm)}</b>: ${dayRange(ix)} (${cnt(ix.length)})`); if (ix[ix.length - 1] - ix[0] + 1 !== ix.length && passInfo(days[ix[0]]) !== "other") gaps.push(nm); });
    if (none.length) parts.push(`<b>${byN.size ? tx("ไม่ต้องใช้ Pass จ่ายตามเที่ยวด้วย " + HB.ic, "No pass needed, pay per ride with " + HB.ic) : tx("ไม่ต้องซื้อ Pass จ่ายตามเที่ยวด้วย " + HB.ic, "No pass to buy, pay per ride with " + HB.ic)}</b>: ${dayRange(none)}`);
    return parts.join("<br>") + gaps.map(nm => `<br><span class="sub">⚠ ${E(nm)} ${tx("ใช้ได้เฉพาะวันที่ต่อเนื่องกัน ควรจัดวันที่ใช้ Pass ให้ติดกัน", "only works on consecutive days: keep its days together")}</span>`).join("");
  }
  const dayFare = d => { const m = d && d.mod && MOD[d.mod]; return m && m.fare && m.fare.singleRT ? m.fare.singleRT : null; };
  const curOpt = p => p.gen ? "cur" : S.passOpt || (p.mode === "east" ? "A" : "cur");
  function applyPassOpt(p, days) {
    const po = curOpt(p);
    if (p.mode !== "east" || p.sakura || p.gen || po === "cur" || days.length < 4) return days;
    const n0 = days.length; let ds = days.slice();
    if (po === "A") {
      // merge the arrival day into the nearest trip day, fill the freed day with an extra JR East trip
      const first = ds[0], last = ds[n0 - 1], mid = ds.slice(1, -1);
      const mins = d => { const m = d.mod && MOD[d.mod]; return m && m.fromUeno && m.fromUeno.minutes ? m.fromUeno.minutes : 999; };
      const isCity = d => { const m = d.mod && MOD[d.mod]; return !!(d.optional || (m && m.kind === "city")); };
      let idx = mid.map((_, i) => i).filter(i => !isCity(mid[i])); if (!idx.length) idx = mid.map((_, i) => i);
      let bi = idx[0]; idx.forEach(i => { if (mins(mid[i]) < mins(mid[bi])) bi = i; });
      const pick = mid[bi], rest = mid.filter((_, i) => i !== bi);
      const lead = Object.assign({}, pick, { title: "วันแรก (ถึงสนามบินเช้า): " + pick.title, transit: "จากสนามบินขึ้น Narita Express ไป Tokyo/Ueno (JR East Pass ครอบคลุม) ฝากกระเป๋าใหญ่ที่โรงแรม Ueno หรือล็อกเกอร์ แล้วต่อ → " + (pick.transit || "") });
      const ex = extraDays(p, 0);
      ds = [lead].concat(rest, ex ? [ex] : [], [last]);
    }
    const n = ds.length, k = Math.min(5, n), from = po === "A" ? 0 : n - k;
    return ds.map((d, i) => {
      const inW = i >= from && i < from + k, j = i - from + 1;
      if (!inW) return Object.assign({}, d, { _pk: "none", passUsed: "ตั๋วเดี่ยว / Suica (นอกช่วง JR East Pass — " + (i === n - 1 ? "ช้อปแล้วไปสนามบินด้วย Skyliner/ตั๋วเดี่ยว" : "ไม่ใช้ Pass") + ")" });
      let t = String(thOf(d, "passUsed") || ""), en = "JR East Pass day " + j + "/5" + (i === n - 1 ? ": last shopping, then the Narita Express or Tokyo Monorail to the airport (covered; Skyliner is not)" : ": use the JR East Pass today");
      const wasEast = passInfo(d) === "east";
      if (wasEast) { t = t.replace(/วันที่ \d+\s*\/\s*\d+/, "วันที่ " + j + "/5"); en = LANG === "en" && d.passUsed !== t ? String(d.passUsed || "").replace(/\bday \d+\s*\/\s*\d+/i, "day " + j + "/5") : t; }
      else t = "JR East Pass วันที่ " + j + "/5" + (i === n - 1 ? " — ช้อปปิ้งสุดท้ายแล้วไปสนามบินด้วย Narita Express / Tokyo Monorail (ครอบคลุม; Skyliner ไม่ครอบคลุม)" : " — วันนี้ใช้ JR East Pass");
      if (po === "A" && i === 0) { t = "JR East Pass วันที่ 1/5 — เปิดใช้ที่สนามบิน (Narita Express ครอบคลุม; Skyliner ไม่ครอบคลุม)"; en = "JR East Pass day 1/5: activate it at the airport (Narita Express is covered, Skyliner is not)"; }
      if (LANG === "en") return Object.assign({}, d, { _pk: "east", passUsed: en, _th: Object.assign({}, d._th, { passUsed: [en, t] }) }); // code that reads this text as data gets the Thai (thOf)
      return Object.assign({}, d, { _pk: "east", passUsed: t });
    });
  }
  function passPlanCard(p, days) {
    if (p.mode === "east") {
      const n = days.length, k = Math.min(5, n);
      const opt = (v, l) => `<button class="chip" aria-pressed="${curOpt(p) === v}" data-act="passopt" data-v="${v}">${l}</button>`;
      const paid = days.map((d, i) => ({ d, i })).filter(x => passInfo(x.d) === "east");
      const fares = paid.map(x => dayFare(x.d)), known = fares.filter(x => x != null), sum = known.reduce((a, b) => a + b, 0);
      const exp = { cur: "ตามแพลนเดิม: ใช้ Pass เฉพาะวันที่ไปเมืองไกล วันมาถึงและวันกลับใช้ตั๋วเดี่ยว",
        A: `แนะนำ (ถ้าเครื่องถึงเช้า ก่อน ~11:00): เปิด Pass วันแรกที่สนามบิน ขึ้น Narita Express แล้วไปเที่ยวเมืองที่ใกล้ที่สุดของแพลนต่อเลย (รวมวันมาถึงเข้ากับวันเที่ยว) ใช้ Pass ครบ ${k} วัน D1–D${k}; วันสุดท้ายช้อป + ไปสนามบินด้วยตั๋วเดี่ยว/Skyliner`,
        B: `ถ้าเครื่องถึงสาย/เย็น: เริ่ม Pass วันที่ 2 ใช้ครบ ${k} วัน D${n - k + 1}–D${n} วันสุดท้ายช้อปปิ้งแล้วไปสนามบินด้วย Narita Express หรือ Tokyo Monorail (Pass ครอบคลุม)` }[curOpt(p)] || "";
      const worth = known.length === paid.length && paid.length ? `ค่าตั๋วเดี่ยวไป-กลับของวันที่ใช้ Pass รวม ~${yen(sum)} เทียบ Pass ${yen(35000)} → ${sum > 35000 ? "ประหยัดประมาณ " + yen(sum - 35000) : "ตั๋วเดี่ยวถูกกว่า Pass ประมาณ " + yen(35000 - sum)}` : (known.length ? `ค่าตั๋วเดี่ยวที่ทราบ ~${yen(sum)} (บางวันยังไม่มีข้อมูล) เทียบ Pass ${yen(35000)}` : "ยังไม่มีค่าโดยสารรายวันของแพลนนี้ — ดูตัวช่วยเลือก Pass ในแท็บ \"ทริปของฉัน\"");
      return sec(`${ic("ticket", "sm")} ${tx("ใช้ JR East Pass ให้คุ้ม (5 วันติดกัน)", "Get the most from the JR East Pass (5 days in a row)")}`, "", `<div class="chips">${opt("cur", "ตามแพลน")}${opt("A", "A · ถึงเช้า เริ่มวันแรก")}${opt("B", "B · ถึงสาย เริ่มวันที่ 2")}</div><p style="margin:10px 0 0">${E(exp)}</p><p class="sub" style="margin:6px 0 0">${E(worth)}</p>`, 1);
    }
    if (p.mode === "wide" || days.some(d => passInfo(d) === "wide")) {
      const non = days.map((d, i) => ({ d, i })).filter(x => passInfo(x.d) === "none" && !(x.d.mod === "arrival" || x.d.mod === "departure"));
      const tripNon = non.filter(x => dayFare(x.d) != null && dayFare(x.d) > 2500), sum = tripNon.reduce((a, x) => a + dayFare(x.d), 0);
      const lines = [];
      if (non.length) lines.push(`วันนอกช่วง Wide Pass (${non.map(x => "D" + (x.i + 1)).join(", ")}): เที่ยวในเมืองใช้ <b>Tokyo Subway Ticket 24 ชม. ¥1,000</b> (ถ้านั่งเมโทรเกิน ~4 เที่ยว) หรือ Suica จ่ายตามเที่ยว`);
      if (tripNon.length) lines.push(`วันที่ไปเมืองไกลนอกช่วง Pass (${tripNon.map(x => "D" + (x.i + 1)).join(", ")}) ค่าตั๋วเดี่ยวรวม ~${yen(sum)} — ${sum >= 16000 && tripNon.length >= 3 ? "เกิน ¥16,000 ถือว่า <b>ซื้อ Wide Pass ชุดที่ 2</b> ได้คุ้ม (ใช้ 3 วันติดกัน)" : "ยังไม่ถึงจุดคุ้มของ Wide Pass ชุดที่ 2 (¥16,000 ต่อ 3 วัน) ซื้อตั๋วเดี่ยวถูกกว่า"}`);
      else lines.push(`ซื้อ <b>Wide Pass ชุดที่ 2 (¥16,000)</b> เมื่อมีวันไปเมืองไกลติดกัน 3 วันและค่าตั๋วเดี่ยวรวมเกิน ¥16,000 (ซื้อแยกชุดได้ ใช้เป็นคนละช่วง)`);
      lines.push("วันมาถึง/วันกลับ: Wide Pass ไม่ครอบคลุม Skyliner — ใช้ตั๋วเดี่ยวหรือ Narita Express/Keikyu");
      return sec(`${ic("ticket", "sm")} วันนอก Wide Pass ใช้ตั๋วอะไรดี`, "", lines.map(l => `<p style="margin:6px 0 0">${l}</p>`).join(""), 1);
    }
    return "";
  }
  // ---------- base / hub advisor: stay in Tokyo, or move the base north for far Tohoku days
  const LEGACY_MOD = [[/เซนได|Sendai|Matsushima|มัตสึชิมะ/i, "sendai-matsushima"], [/Yamadera|ยามาเดระ|Yamagata|ยามากาตะ/i, "yamagata-yamadera-ginzan"], [/Zao|ซาโอ/i, "zao-juhyo"],
    [/Hiraizumi|ฮิไรอิซึมิ|Morioka|โมริโอกะ/i, "morioka-hiraizumi"], [/Kakunodate|คาคุโนะ/i, "kakunodate-tazawako"], [/Aizu|ไอสึ/i, "aizu-wakamatsu-ouchijuku"]];
  const modOfDay = d => d.mod && MOD[d.mod] ? d.mod : (LEGACY_MOD.find(x => x[0].test(String(thOf(d, "title") || "") + " " + String(thOf(d, "area") || ""))) || [])[1] || null;
  function hubCard(days, who) {
    if (HB.id !== "tokyo") return "";
    const tU = id => (MOD[id] && MOD[id].fromUeno && MOD[id].fromUeno.minutes) || 0;
    const trip = days.map((d, i) => ({ i, id: modOfDay(d) })).filter(x => x.id && MOD[x.id].kind === "daytrip" && tU(x.id) > 0);
    if (trip.length < 2) return "";
    const TR = NORTH_ORDER.filter(id => MOD[id]);
    const est = (id, hub) => hub === "ueno" ? 2 * tU(id) : id === hub ? 30 : (TR.includes(id) && TR.includes(hub)) ? 2 * (Math.abs(tU(id) - tU(hub)) + 30) : 2 * (tU(id) + tU(hub));
    const far = trip.filter(x => tU(x.id) >= 150);
    const base = trip.reduce((a, x) => a + est(x.id, "ueno"), 0);
    const opts = [{ hub: "ueno", s: 0, total: base }];
    ["sendai-matsushima", "morioka-hiraizumi", "fukushima-iizaka", "aomori-city", "akita-city"].filter(h => MOD[h]).forEach(h => {
      for (let sIdx = 0; sIdx < trip.length; sIdx++) {
        let tot = trip.reduce((a, x, k) => a + (k < sIdx ? est(x.id, "ueno") : est(x.id, h)), 0) + 2 * tU(h);
        opts.push({ hub: h, s: sIdx, total: tot });
      }
    });
    const best = opts.slice().sort((a, b) => a.total - b.total);
    const top = [], seen = new Set(); best.forEach(o => { const k = o.hub; if (!seen.has(k) && top.length < 3) { seen.add(k); top.push(o); } });
    const hr = m => (m / 60).toFixed(1).replace(/\.0$/, "") + " ชม.";
    const row = o => { const nm = o.hub === "ueno" ? "Tokyo เป็นฐานทุกคืน" : "ย้ายฐานไป " + E(shortT(MOD[o.hub])) + (o.s === 0 ? " ตั้งแต่คืนแรก" : " ตั้งแต่ D" + (trip[o.s].i + 1)), diff = base - o.total;
      return `<li><b>${nm}</b> <span class="sub">นั่งรถรวม ~${hr(o.total)}/คน${o.hub === "ueno" ? "" : diff > 0 ? " · ประหยัด ~" + hr(diff) : " · ไม่ประหยัด"}</span></li>`; };
    const win = top.find(o => o.hub !== "ueno" && base - o.total >= 120 && far.length >= 2);
    const msg = win ? `แพลนนี้ไปเมืองไกลหลายวัน แนะนำ <b>ย้ายฐานไป ${E(shortT(MOD[win.hub]))}</b>${win.s === 0 ? " ตั้งแต่วันแรก" : " ตั้งแต่ D" + (trip[win.s].i + 1)} แล้วเที่ยวเมืองรอบๆ จากนั้นย้ายกลับ Tokyo ก่อนบิน (ประหยัดเวลานั่งรถ ~${hr(base - win.total)}/คน)` : `ฐาน Tokyo ที่เดียวยังพอไหว — ไปเช้า-กลับค่ำได้ (เฉลี่ยนั่งรถไป-กลับ ~${hr(base / trip.length)}/วัน) ไม่ต้องย้ายโรงแรม`;
    return sec(`${ic("route", "sm")} ฐานที่พัก: Tokyo หรือย้ายเมือง`, E(who || ""), `<p style="margin:0">${msg}</p><ul class="plain" style="margin-top:8px">${top.map(row).join("")}</ul><p class="sub" style="margin:8px 0 0">ประมาณจากเวลา Tokyo → เมืองในเพจ (ไม่ใช่ตารางเดินรถจริง) ยังไม่รวมค่าห้องและเวลาย้ายกระเป๋า เช็คตารางก่อนจอง</p>`, 1);
  }
  const LEN_MIN = 3, LEN_MAX = 15, XCACHE = {};
  function extraDays(p, k) {
    const key = p.id + "|" + S.month + "|" + k; if (XCACHE[key]) return XCACHE[key];
    const txt = p.days.map(d => (thOf(d, "title") || "") + " " + (thOf(d, "area") || "")).join(" ").toLowerCase();
    const used = new Set(p.days.map(d => d.mod).filter(Boolean));
    const okPass = m => p.mode === "wide" ? !!(m.passes && m.passes.tokyoWide) : p.mode === "east" ? !!(m.passes && m.passes.jrEast) : true;
    const okMode = m => p.mode === "city" ? (m.kind === "city" || cmin(m) * 2 <= 200) : p.mode === "hakone" ? cmin(m) * 2 <= 300 : true;
    const cand = MODS.filter(m => m.kind !== "arrival" && m.kind !== "departure" && !m.overnight && !used.has(m.id) && okPass(m) && okMode(m) && mscore(m, S.month) >= 3 && !txt.includes(shortT({ id: m.id, title: thOf(m, "title") }).toLowerCase().split(/[ \/(]/)[0]))
      .sort((a, b) => (mscore(b, S.month) * 100 - cmin(b)) - (mscore(a, S.month) * 100 - cmin(a)));
    const m = cand[k]; if (!m) return null;
    const day = modDay(m);
    return XCACHE[key] = Object.assign(day, { n: 100 + k, mod: m.id, optional: false, extra: true, title: "วันเสริม: " + day.title, passUsed: "ตั๋วเดี่ยว / " + HB.ic + " — " + (m.fare && m.fare.singleRT ? "ประมาณ ¥" + m.fare.singleRT.toLocaleString("en-US") + " ไป-กลับ " : "") + "(วันเสริม ไม่ใช้ Pass ของแพลนนี้ ซื้อตามเที่ยว)" });
  }
  function renumberPass(ds) {
    let k = 0, any = false; const out = ds.map(d => { const t = String(thOf(d, "passUsed") || ""), head = t.split("—")[0], mm = /วันที่\s*(\d+)\s*\/\s*(\d+)/.exec(head);
      if (!mm || d._pk) return d; any = true; k++; if (+mm[1] === k) return d; return Object.assign({}, d, { passUsed: t.replace(/วันที่\s*\d+\s*\/\s*(\d+)/, "วันที่ " + k + "/$1") }); });
    return any ? out : ds;
  }
  const planDays = p => {
    if (p.nDays) return renumberPass(p.days.slice());
    const len = Math.max(LEN_MIN, Math.min(LEN_MAX, S.len || 6)); let ds = p.days.slice();
    if (ds.length > len) {
      for (let i = ds.length - 1; i > 0 && ds.length > len; i--) if (ds[i].optional && i < ds.length - 1) ds.splice(i, 1);
      while (ds.length > len && ds.length > 3) ds.splice(ds.length - 2, 1);
    } else if (ds.length < len) {
      const ex = []; for (let k = 0; k < len - ds.length; k++) { const e = extraDays(p, k); if (e) ex.push(e); }
      if (ex.length) ds = ds.slice(0, -1).concat(ex, ds.slice(-1));
    }
    return renumberPass(ds);
  };
  const lenCtl = () => `<div class="seg">${[4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(n => `<button class="chip" aria-pressed="${S.len === n}" data-act="len" data-v="${n}">${n} วัน</button>`).join("")}</div><div class="seg" aria-label="กำหนดจำนวนวันเอง"><button class="chip" data-act="lenstep" data-v="-1" aria-label="ลดหนึ่งวัน">−</button><span class="chip" aria-live="polite" style="pointer-events:none">${S.len} วัน</span><button class="chip" data-act="lenstep" data-v="1" aria-label="เพิ่มหนึ่งวัน">+</button></div>`;
  const SEAS_TH = { sakura: ["mar", "apr", "may"], snow: ["nov", "dec", "jan", "feb", "mar", "apr"] };
  const themesEff = p => S.mall ? (p.themes || []) : (p.themes || []).filter(t => !SEAS_TH[t] || SEAS_TH[t].includes(S.month));
  const score = p => { const th = themesEff(p); return S.themes.reduce((n, t) => n + (t === "foliage" && !["sep", "oct", "nov", "dec"].includes(S.month) ? 0 : th.includes(t) ? (th[0] === t ? 2 : 1) : 0), 0); };
  const cur = () => { let p = PLANS.find(x => x.id === S.planId); if (p && p.gen && (p._orig || p).nDays) { adaptGen(p); p = PLANS.find(x => x.id === S.planId); } return p; };
  const nd = p => (p._orig || p).nDays;
  const aiOk = p => !!(p && p._ai && !p._orig && (S.mall || !S.month || (p.months || []).includes(S.month))); const pen = (p, k) => (aiOk(p) && p._ai[k]) || (LANG === "en" && p && p.en && p.en[k]) || (p && p[k]);
  const dayTr = (p, d, i) => { const e = LANG === "en" && p && p.en && p.en.days; return (e && e[i] && e[i].transit) || d.transit; };
  // the pass names a generated title ends with (" · Pass A + Pass B"); cards and the plan page show the pass on its own line
  const cutPass = (p, t) => { (p.passes || []).filter(q => q.adult).forEach(q => { const nm = q.name.replace(/\s*\d+ (?:วัน|days?)$/, ""); ["·", "+"].forEach(c => { const i = t.lastIndexOf(" " + c + " " + nm); if (i > 0) t = t.slice(0, i) + t.slice(i + nm.length + 3); }); }); return t.trim(); };
  const planTitle = p => { if (aiOk(p)) return p._ai.title; const t = String(pen(p, "title") || ""); if (LANG === "en" && p && p.en && p.en.title) return t; let n = 0; try { n = planDays(p).length; } catch (e) { } if (!n) return t;
    let out = p.gen || p.auto ? cutPass(p, t) : p.sakura ? t : t.replace(/\s*\|[^|]*(?:Pass|พาส)[^|]*$/i, "").replace(/\s*\([^()]*(?:ไม่ซื้อพาส|ไม่คุ้ม)[^()]*\)$/, ""), done = !!p.car;
    // only the plan's own length is rewritten to the length it opens at; "Kansai WIDE 5 วัน" or "Disney 2 วัน" inside a title stay as they are
    const own = nd(p) || (p.days || []).length; if (!done) out = out.replace(new RegExp("(^|\\D)" + (p.nDays && p._orig ? "\\d{1,2}" : own) + "(\\s*วัน(?!\\s*แรก)|-day\\b|\\s+[Dd]ays?\\b)"), (m, a, b) => { done = true; return a + n + b; });
    if (!done && LANG !== "en") { const ci = out.search(/[:：]/), head = ci > 0 ? out.slice(0, ci) : out; out = ci > 0 && /[\u0E00-\u0E7F]/.test(head) && !/pass|¥|ตั๋ว|พาส|\d\s*วัน/i.test(head) ? head + " " + n + " วัน" + out.slice(ci) : n + " วัน — " + out; } // a Thai title without a day count gets one, so every card names the length it opens at
    if (!S.mall && MTH[S.month] && (!p.months || !p.months.length || p.months.includes(S.month))) out = out.replace(PT_MON, "(" + MTH[S.month] + ")"); return out; }; // month relabel only for a month the plan is made for (else the title names a month its tagline/costs were not computed for)
  const PT_MON = (() => { const M = String.raw`(?:ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)`; return new RegExp(String.raw`\(\s*` + M + String.raw`(?:\s*[/–,\-]\s*` + M + String.raw`)*\s*\)`); })();

  const ADAPT = {};
  function adaptGen(p) {
    const base = p._orig || p, len = Math.max(LEN_MIN, Math.min(LEN_MAX, S.len || 6)), i = PLANS.findIndex(x => x.id === p.id);
    if (i < 0) return;
    if (len === base.nDays) { if (p._orig) { PLANS[i] = base; editPlan(base); } return; }
    if (p.nDays === len && p._orig && p.months && p.months.includes(S.month) === ((p._orig.months || []).includes(S.month))) return;
    const np = adaptFor(base);
    if (np) { PLANS[i] = np; editPlan(np); }
  }
  function adaptFor(base) { // the generated plan rebuilt to the chosen day count and month (cached); null when it is already that length or cannot be rebuilt
    const len = Math.max(LEN_MIN, Math.min(LEN_MAX, S.len || 6)); if (!base.gen || !base.nDays || len === base.nDays) return null;
    const mo = (base.months || []).includes(S.month) ? S.month : (base.months || [S.month])[0], key = [base.id, len, mo].join("|");
    let np = ADAPT[key];
    if (np === undefined) {
      np = null;
      const ids = base.days.map(d => d.mod).filter(id => id && MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure");
      const tier = planCat(base) === "h:city" ? 45 : planCat(base) === "h:near" ? 100 : 150, xp = (base.xpass || []).filter(x => PASSWIN[x]);
      const tryGen = must => { try { const r = PlanEngine.generate({ hub: HB.id, month: mo, days: len, themes: [], mustInclude: must, passStrategy: len > 7 ? "auto" : xp.length ? "select" : "none", passes: len > 7 ? [] : xp, maxPasses: len > 7 ? Math.min(3, Math.ceil(len / 5)) : xp.length, cheapest: true, pace: "normal", maxOneWayMin: tier }, apData()); return r && r.ok ? r : null; } catch (e) { return null; } };
      const r = tryGen(ids.slice(0, Math.max(1, len - 2))) || tryGen([]);
      if (r) { np = apToPlan(r); np.id = base.id; np.mode = base.mode; np.gen = true; np.auto = false; np.hub = base.hub; np.months = base.months; np.themes = base.themes; np.hideAI = base.hideAI; np._orig = base; np.title = cutPass(base, base.title).replace(/\d+ วัน/, len + " วัน") + (r.passes.length ? " · " + r.passes.map(x => x.name).join(" + ") : ""); np.warnings = [`ปรับจากแผน ${base.nDays} วันเป็น ${len} วันอัตโนมัติ (เติมหรือตัดวันตามเดือน ${MTH[mo]} และ Pass เดิม)`].concat(np.warnings || []); }
      ADAPT[key] = np;
    }
    return np;
  }
  const save = () => store.set("state", { base:S.base, mode:S.mode, themes:S.themes, len:S.len, planId:S.planId, day:S.day, tab:S.tab, month:S.month, people:S.people, rooms:S.rooms, lt:S.lt, chk:S.chk, trip:(() => { try { return TRIPMINE ? TRIP : undefined; } catch (e) { return undefined; } })(), sel:S.sel, want:S.want, planDays:S.planDays, pairOn:S.pairOn, arrOn:S.arrOn, depOn:S.depOn, pcat:S.pcat, pmap:S.pmap, pxw:S.pxw, lpass:S.lpass, hsel:S.hsel, hcity:S.hcity, fwin:S.fwin, pxn:S.pxn, pxd:S.pxd, pxt:S.pxt, tstart:S.tstart, spend:S.spend, spcap:S.spcap, fav:S.fav, tripAt:S.tripAt });
  const render = () => { const y0 = window.scrollY; draw(); save(); navSync(y0); };
  // Back/Forward: every change of tab or plan is one history entry that remembers the tab, plan, day and scroll position; a day or sub-tab change only updates the current entry
  let navCur = null;
  const navKey = () => ({ nt: 1, h: HB.id, tab: S.tab, p: S.tab === "plan" ? S.planId || null : null, d: S.day || 0, td: S.tday || 0 });
  const navPut = (how, o) => { navCur = o; try { history[how + "State"](o, "", location.pathname + location.search); } catch (e) { /* sandboxed page: Back leaves the site as before */ } };
  const navSync = y0 => { const n = navKey(); if (!navCur) return navPut("replace", n); if (navCur.tab === n.tab && navCur.p === n.p) { if (navCur.d !== n.d || navCur.td !== n.td) navPut("replace", Object.assign(n, { y: navCur.y || 0 })); return; } navPut("replace", Object.assign({}, navCur, { y: Math.round(y0 || 0) })); navPut("push", n); };
  const navScroll = y => { const f = () => window.scrollTo({ top: y || 0, behavior: "instant" }); f(); requestAnimationFrame(f); setTimeout(f, 250); };
  window.addEventListener("popstate", e => { const n = e.state; if (!n || !n.nt) return; const sh = document.getElementById("spSheet"); if (sh) sh.remove();
    if (n.h !== HB.id) return switchBase(n.h, n.tab, { planId: n.p, day: n.d, tday: n.td }, true);
    navCur = n; S.tab = n.tab; if (n.p && PLANS.some(x => x.id === n.p)) S.planId = n.p; else if (n.tab === "plan" && !cur()) S.tab = "pick"; S.day = n.d || 0; S.tday = Math.max(0, Math.min(n.td || 0, TRIP.days.length - 1)); draw(); save(); navScroll(n.y); });
  { let t = 0; window.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(() => { if (navCur && Math.abs((navCur.y || 0) - window.scrollY) > 40) navPut("replace", Object.assign({}, navCur, { y: Math.round(window.scrollY) })); }, 500); }, { passive: true }); }
  const autoToday = () => { if (!/^\d{4}-\d{2}-\d{2}$/.test(S.tstart || "") || !TRIP || !TRIP.days) return; const n = new Date(), k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(S.tstart + "T00:00:00")) / 864e5), key = S.tstart + ":" + k; if (!(k >= 0 && k < TRIP.days.length)) return; let seen = null; try { seen = sessionStorage.getItem("jp:autoday"); } catch (e) { /* blocked: then jump every time */ } if (seen === key) return; try { sessionStorage.setItem("jp:autoday", key); } catch (e) { } S.tday = k; S.ttab = "days"; };
  const go = tab => { S.tab = tab; if (tab === "trip") autoToday(); anim = true; render(); window.scrollTo({ top: 0 }); };
  const sec = (title, aside, body, i = 0, cls = "") => `<section class="glass rv ${cls}" style="--i:${i}"><div class="sec-h"><h2>${title}</h2>${aside ? `<span class="aside">${aside}</span>` : ""}</div>${body}</section>`;

  let loadOthers = () => { };
  // small data files (prices, seasons, exchange rate) arrive one by one after the first paint: redraw once for all of them, and only when the page really changes
  let bgT = 0, bgAt = 0, lastV = ""; const bgDraw = (...tabs) => { if (tabs.length && !tabs.includes(S.tab)) return; const now = Date.now(); if (!bgT) bgAt = now; clearTimeout(bgT); bgT = setTimeout(() => { bgT = 0; draw(true); }, Math.max(0, Math.min(300, bgAt + 1500 - now))); };
  function draw(soft) {
    const grp = ["pick", "plan", "cmp"].includes(S.tab) ? "pick" : S.tab; document.querySelectorAll(".tab").forEach(el => el.setAttribute("aria-selected", String(el.dataset.tab === grp)));
    if (S.tab !== "season") { const o = document.getElementById("spSheet"); if (o) o.remove(); }
    const p = cur(); $("#selPill").textContent = grp === "pick" ? (p ? planTitle(p) : "แพลนสำเร็จรูป") : TRIPMINE ? `ทริปของฉัน · ${TRIP.days.length} วัน` : tx("ยังไม่มีทริป", "No trip yet"); $("#selPill").dataset.tab = grp === "pick" ? (p ? "plan" : "pick") : "trip";
    const v = ({ season: vSeason, px: vPx, lib: vLib, trip: vTrip, pick: () => favStrip() + seasonPromo() + vPick(), plan: vPlan, cmp: vCmp, info: () => infoView() }[S.tab] || (() => { S.tab = "pick"; return vPick(); }))();
    if (soft && v === lastV) return; if (!soft && bgT) { clearTimeout(bgT); bgT = 0; } lastV = v;
    $("#app").innerHTML = `<section class="view ${anim ? "anim" : ""}">${v}</section>`;
    anim = false;
    try { document.getElementById("app").dataset.pass = S.pcat && S.pcat !== "all" ? "1" : "0"; } catch (e) { /* no app yet */ }
    try { const hd = document.querySelector("header.top"); if (hd) document.documentElement.style.setProperty("--hdrb", (parseFloat(getComputedStyle(hd).top) || 0) + hd.offsetHeight + 6 + "px"); } catch (e) { /* no header yet */ }
    try { if (MOB() && S.tab === "lib") mobLib(); } catch (e) { console.warn("mobLib", e && e.message); }
    try { if (MOB()) { if (S.tab === "plan") mobPlan(); mobDay(); mobPass(); if (S.tab === "season") mobSeason(); if (S.tab === "trip") mobTrip(); mobChips(); } } catch (e) { console.warn("mobPlan", e && e.message); }
    try { postProcess(); i18nShell(); } catch (e) { console.warn("pp", e && e.message); } initRegionMaps(); setTimeout(initDayMaps, 0); setTimeout(initIgMaps, 0); setTimeout(initSeasonMap, 0);
  }

  const PIC_ALLOC = {}, PIC_NM = {};
  const PIC_STOP = new Set(["pass", "east", "wide", "jr", "tokyo", "suica", "pasmo", "fuji", "แพลน", "วัน", "ไป", "กลับ", "ด้วย", "เส้นทาง", "เป็น", "ต้นไม้", "ของ", "และ", "ที่", "the", "and", "day", "trip", "zone"]);
  const picTokens = p => String((p.title || "") + " " + (p.tagline || "")).toLowerCase().split(/[\s·—–,/+:()\[\]\-]+/).filter(t => t.length >= 3 && !PIC_STOP.has(t) && !/^\d/.test(t));
  const PL_STOP = new Set(["lake", "mount", "the", "old", "station", "park", "castle", "shrine", "temple", "onsen", "hot", "spring", "ueno", "tokyo", "kyu", "shin", "garden", "gardens", "street", "bridge", "falls", "ropeway", "town", "city", "market"]);
  const placeId = n => { const w = (String(n).match(/[A-Za-z][A-Za-z'\-]{3,}/g) || []).map(x => x.toLowerCase()).filter(x => !PL_STOP.has(x)); return w.slice(0, 2).join(" ") || String(n).toLowerCase().replace(/[^฀-๿a-z]+/g, "").slice(0, 8); };
  // season seen in a photo, from its file name (or ph.s: "sp"/"au"/"wi"): a February card must not show a cherry-blossom picnic
  const PH_SEAS = [["sp", /sakura|cherry|blossom|hanami|桜|花見|\bplum\b|梅/i, ["jan", "feb", "mar", "apr", "may"]], ["au", /autumn|(?:^|[^a-z])fall(?:$|[^a-z])|foliage|k[oō]y[oō]|momiji|紅葉|黄葉/i, ["sep", "oct", "nov", "dec"]], ["wi", /snow|winter|juhyo|樹氷|雪|illuminat/i, ["nov", "dec", "jan", "feb", "mar"]]], PH_SMEMO = {};
  const offSeason = ph => { if (S.mall || !S.month) return false; const k = ph.p || ph.f; let s = PH_SMEMO[k]; if (s === undefined) { let u = String(ph.p || ""); try { u = decodeURIComponent(u); } catch (e) { } u = u.split("/").pop(); s = PH_SMEMO[k] = PH_SEAS.find(x => ph.s ? x[0] === ph.s : x[1].test(u)) || null; } return !!s && !s[2].includes(S.month); };
  function picCands(p) {
    const n = p.days.length, toks = picTokens(p), out = [], pm = planMo(p), th = p.sakura || (p.themes || []).includes("sakura") ? "sp" : p.foliage || (p.themes || []).includes("foliage") ? "au" : "";
    p.days.forEach((d, di) => (d.stops || []).forEach(st => { const ph = phOf(st.name, pm); if (!ph || !ph.f) return; const mid = n < 3 || (di > 0 && di < n - 1);
      const txt = (st.name + " " + (d.title || "") + " " + (d.area || "")).toLowerCase(), hits = toks.filter(t => txt.includes(t)).length;
      const generic = /ameyoko|アメ横|อาเมโยโกะ|haneda|narita|skyliner|สนามบิน|เช็คอิน|เช็คเอาท์|ฝากกระเป๋า|tokyo station|ueno park|อุเอโนะ/i.test(st.name) ? 40 : 0, stn = /^\s*(สถานี|station)|station\b|สถานี\s/i.test(st.name) ? 18 : 0;
      PIC_NM[ph.f] = st.name; out.push({ di, f: ph.f, id: ph.p || ph.f, pl: placeId(st.name), score: (st.star ? 0 : 10) + (mid ? 0 : 30) + generic + stn + (offSeason(ph) ? 200 : 0) - (th && ph.s === th ? 60 : 0) - 20 * Math.min(hits, 2) }); }));
    return out;
  }
  function picAlloc() {
    if (!PHR) return {};
    const AK = [S.month, S.mall ? 1 : 0, S.len || 6, PLANS.length].join("|");
    if (PIC_ALLOC[AK]) return PIC_ALLOC[AK];
    const picVis = p => (S.mall || !p.months || p.months.includes(S.month)) && (!nd(p) || (p.gen ? Math.abs(nd(p) - (S.len || 6)) <= 1 : nd(p) === (S.len || 6)) || (p.gen && (S.len || 6) > 10 && nd(p) >= 7));
    const info = PLANS.filter(picVis).map(p => ({ p, c: picCands(p) })), usedI = new Set(), usedP = new Set(), res = {}, reuse = {};
    const fr = {}; info.forEach(x => new Set(x.c.map(y => y.pl)).forEach(f => { fr[f] = (fr[f] || 0) + 1; }));
    info.sort((a, b) => new Set(a.c.map(y => y.pl)).size - new Set(b.c.map(y => y.pl)).size);
    info.forEach(({ p, c }) => {
      const cand = c.slice().sort((a, b) => (a.score + 3 * (fr[a.pl] || 1)) - (b.score + 3 * (fr[b.pl] || 1))), pick = [], ids = new Set(), pls = new Set(), days = new Set();
      const ok = (x, strictDay) => pick.length < 3 && !usedI.has(x.id) && !usedP.has(x.pl) && !ids.has(x.id) && !pls.has(x.pl) && (!strictDay || !days.has(x.di));
      const take = x => { pick.push(x.f); ids.add(x.id); pls.add(x.pl); days.add(x.di); };
      cand.forEach(x => { if (ok(x, true)) take(x); }); cand.forEach(x => { if (ok(x, false)) take(x); });
      ids.forEach(i => usedI.add(i)); pls.forEach(i => usedP.add(i)); res[p.id] = pick; reuse[p.id] = cand;
    });
    // plans that came up short: borrow their own least-used photos so no card is empty
    const cnt = {}; Object.values(res).flat().forEach(f => { cnt[f] = (cnt[f] || 0) + 1; });
    info.forEach(({ p }) => { const pick = res[p.id]; if (pick.length >= 3) return; const have = new Set(pick), pls = new Set();
      reuse[p.id].slice().sort((a, b) => ((cnt[a.f] || 0) - (cnt[b.f] || 0)) || a.score - b.score).forEach(x => { if (pick.length < 3 && !have.has(x.f) && !pls.has(x.pl)) { pick.push(x.f); have.add(x.f); pls.add(x.pl); cnt[x.f] = (cnt[x.f] || 0) + 1; } }); });
    // the big (first) photo must differ on every card
    const heroUsed = new Set();
    info.forEach(({ p }) => { const pick = res[p.id] || [], pool = pick.concat((reuse[p.id] || []).map(x => x.f)); const hero = pool.find(f => !heroUsed.has(f)); if (hero === undefined) return; heroUsed.add(hero); res[p.id] = [hero].concat(pick.filter(f => f !== hero)).slice(0, 3); });
    return PIC_ALLOC[AK] = res;
  }
  const planPics = p => { const a = picAlloc()[p.id]; if (a) return a; const seen = new Set(), pk = []; picCands(p).sort((x, y) => x.score - y.score).forEach(x => { if (pk.length < 3 && !seen.has(x.pl)) { seen.add(x.pl); pk.push(x.f); } }); return pk; };
  function cardCollage(p) {
    const ps = planPics(p); if (!ps.length) return ""; if (/^[DFG]$/.test(S.cs || "")) return `<div class="pcol pcol-1"><img class="pi" src="${esc(ps[0])}" alt="" loading="lazy" decoding="async" data-ph="${esc(PIC_NM[ps[0]] || "")}"></div>`;
    const im = (f, c) => `<img class="pi ${c || ""}" src="${esc(f)}" alt="" loading="lazy" decoding="async" data-ph="${esc(PIC_NM[f] || "")}">`, st = S.cs || "A";
    if (ps.length === 1) return `<div class="pcol pcol-1">${im(ps[0])}</div>`;
    if (st === "B") return `<div class="pcol pcol-B n${ps.length}">${ps.map(f => im(f)).join("")}</div>`;
    if (st === "C") return `<div class="pcol pcol-C">${im(ps[0], "c1")}<div class="circ">${ps.slice(1).map(f => im(f)).join("")}</div></div>`;
    return `<div class="pcol pcol-A${ps.length === 2 ? " n2" : ""}">${im(ps[0], "a1")}${ps.slice(1).map(f => im(f)).join("")}</div>`;
  }
  const PX_BASE = HB.px || {"flight": 15396, "hotelNight": 3286, "asOf": "21 ต.ค. 2026"};
  // flight and hotel for the chosen month: cheapest return fare and median room price from the monthly files; the hub's fixed estimate until they are loaded
  const pxAvg = () => { const ym = ymForMonth(S.month), fr = fareFor(ym), hp = hotelFor(ym, 1); return { flight: fr ? fr.p : PX_BASE.flight, hotelNight: hp || PX_BASE.hotelNight, ym: fr ? ym : "", hym: hp ? ym : "", asOf: fr ? PXM.asOf : PX_BASE.asOf, hAsOf: hp ? HOTELPX.asOf : PX_BASE.asOf }; };
  const yenMid = t => { const m = String(t || "").match(/¥\s?([\d,]+)(?:\s*[–-]\s*¥?\s?([\d,]+))?/); if (!m) return 0; const a = +m[1].replace(/,/g, ""), b = m[2] ? +m[2].replace(/,/g, "") : a; return (a + b) / 2; };
  const TRANS_RE = /บัส|รถ|skyliner|express|ตั๋ว|\bjr\b|metro|suica|pass|ไป-กลับ|locker|ล็อกเกอร์|ฝากกระเป๋า|taxi|แท็กซี่/i, FOODSEG_RE = /ชิม|เครป|กิน|อาหาร|ซื้อ|ขนม|ของฝาก|snack|เบียร์|ดื่ม/i;
  // entry fees of a stop; always read from the Thai text (_cost keeps it in English mode) so both languages give the same budget
  const actOfStop = st => st && st.cost ? Math.min(2000, String(st._cost || st.cost).split(/[;+]|\s\/\s/).filter(seg => /¥/.test(seg) && !TRANS_RE.test(seg) && !FOODSEG_RE.test(seg)).reduce((a, seg) => a + yenMid(seg), 0)) : 0;
  const foodOfDay = d => { const mids = (d.eats || []).map(e => yenMid(thOf(e, "price"))).filter(x => x > 0).sort((a, b) => a - b); if (!mids.length) return 3500; return Math.max(2500, Math.min(6000, mids[Math.floor(mids.length / 2)] * 2.5)); };
  function planFoodAct(days) {
    const food = days.reduce((a, d) => a + foodOfDay(d), 0), stops = days.flatMap(d => d.stops || []), paid = stops.filter(st => actOfStop(st) > 0), act = paid.reduce((a, st) => a + actOfStop(st), 0);
    return { food, act, paid: paid.length, foodDays: days.filter(d => (d.eats || []).some(e => yenMid(thOf(e, "price")) > 0)).length };
  }
  // transport of a plan per person: its budget + added days + the airport trips when the plan's own figure does not already contain them (generated plans add the arrival/departure fares; the others say so in their note)
  const planTrans = (p, days) => { const tb = p.transportBudget || {}, base = tb.adultJPY || 0, swap = (p.gen || p.auto) && !p.car && days.some((d, i) => (rawDays(p)[i] || d).mod !== d.mod), rc = swap ? planCalc(p, days) : null, inc = !!(p.car || p.gen || p.auto || /skyliner|สนามบิน|airport|KIX|NRT|HND|\bARR\b/i.test(String(tb.note || "")));
    const f = k => (MOD[k] && MOD[k].fare && MOD[k].fare.singleRT) || 0, air = inc ? 0 : f("arrival") + f("departure"), extra = days.filter(d => d.extra).reduce((a, d) => a + (dayFare(d) || 2000), 0);
    if (rc) { const t = Math.round(rc.own ? rc.own.total : rc.base); return { base: t, air: 0, extra: 0, inc: true, trans: t }; }
    return { base, air, extra, inc, trans: base + air + extra }; };
  function planCostNums(p) {
    const days = planDays(p), n = days.length, nights = Math.max(0, n - 1), rate = rateNow();
    const { trans } = planTrans(p, days), fa = planFoodAct(days), other = (trans + fa.food + fa.act) * rate;
    const av = pxAvg(), fl1 = av.flight, hot1 = av.hotelNight / 2 * nights;
    return { n, other, trans, avg: fl1 + hot1 + other, flight: fl1, hotel: hot1 };
  }
  const costFoot = p => { const c = planCostNums(p), k = v => Math.round(v / 100) * 100;
    return `<span class="cost" title="รวมตั๋วบินเฉลี่ย ${thb(k(c.flight))} + โรงแรมเฉลี่ย ${thb(k(c.hotel))} (2 คน/ห้อง) + เดินทาง/อาหาร/กิจกรรมในญี่ปุ่น ${thb(k(c.other))}"><b>~${thb(k(c.avg))}</b><span>${tx(c.n + " วัน · ต่อคน", c.n + " days · per person")}</span><span>${tx("รวมตั๋วบิน + โรงแรม + อาหาร", "incl. flights + hotel + food")}</span></span>`; };
  function card(p, s, i, rank) {
    if (p.gen) p = adaptFor(p._orig || p) || p._orig || p; // show a generated plan as it will open: rebuilt to the chosen day count (title, route, cost), not its stored length
    const sty = "E", col = cardCollage(p);
    const L0 = S.len || 6, tm0 = /(\d+)\s*วัน/.exec(p.title || ""), base0 = nd(p) || (tm0 ? +tm0[1] : 0), dispTitle = planTitle(p);
    const midD = (p.days || []).filter(d => d.mod && !/^(arrival|departure)$|arrival$|departure$/.test(d.mod) && d.passUsed != null), noP = d => String(thOf(d, "passUsed")).startsWith("ไม่ใช้พาส"), underN = midD.filter(d => !noP(d)).length, nPass = new Set(p.xpass || []).size;
    const patTxt = !midD.length ? "" : !underN ? "ไม่ใช้พาส" : underN === midD.length ? (nPass > 1 ? "พาสคลุมทุกวัน · " + nPass + " ใบ" : "พาสคลุมทุกวัน") : nPass > 1 ? "มิกซ์ " + nPass + " พาส + ตั๋วเดี่ยว" : "พาส 1 ใบ + ตั๋วเดี่ยว";
    const route = (() => { const n = p.days.length; return p.days.map((d, di) => ({ d, di })).filter(x => x.di > 0 && x.di < n - 1).map(({ d, di }) => { const id = modOfDay(d); const nm = id && MOD[id] ? shortT(MOD[id]) : String(d.area || d.title || "").split(/[·/→]/)[0].trim().slice(0, 22); return { n: di + 1, nm, pop: id ? (((POPULARITY[id] || {}).p) || 0) : 0 }; }); })();
    const strip = `<p class="proute">${(route.length > 5 ? route.slice().sort((x, y) => y.pop - x.pop || x.n - y.n).slice(0, 5).sort((x, y) => x.n - y.n) : route).map(r => E(r.nm)).join(" → ")}${route.length > 5 ? " …" : ""}</p>`;
    const th3 = themesEff(p).slice().sort((x, y) => S.themes.includes(y) - S.themes.includes(x)).slice(0, 3).map(t => `<span class="tag ${S.themes.includes(t) ? "shu" : ""}">${esc(TH[t] || t)}</span>`).join(""), cn = planCostNums(p), kk = v => Math.round(v / 100) * 100;
    const stats = sty === "F" ? `<div class="pstats"><div><span>งบ/คน</span><b>~${thb(kk(cn.avg))}</b></div><div><span>วัน</span><b>${cn.n}</b></div><div><span>Pass</span><b>${E(((p.passes || [])[0] || {}).name && !/suica/i.test(p.passes[0].name) ? p.passes[0].name.replace(/\s*\(.*$/, "").replace(/^(JR\s+)?(Tokyo\s+)?/i, "").slice(0, 12) : "ตั๋วเดี่ยว")}</b></div></div>` : "";
    const th = themesEff(p).slice(0, 5).map(t => `<span class="tag ${S.themes.includes(t) ? "shu" : ""}">${esc(TH[t] || t)}</span>`).join("");
    const pass = (p.passes || []).map(x => x.name).join(" + ") || HB.ic; const lg = (S.month === "apr" && p.april ? `<span class="tag ok">${esc("เม.ย. " + starStr(p.april.stars))}</span>` : "") + (p.legacy ? `<span class="tag">แพลนเดิม · ปรับฐาน Tokyo</span>` : "") + (p.sakura ? `<span class="tag ok">ซากุระ Top 100</span>` : "");
    return `<button class="pc pc-${sty} rv ${p.id === S.planId ? "sel" : ""} ${S.themes.length && !s ? "dim" : ""}" style="--i:${i}" data-mode="${esc(p.mode)}" data-act="open" data-id="${esc(p.id)}">
      <div class="cover ${col ? "has-col" : ""}">${col}<span class="modetag">${esc(MODE_NAME[p.mode] || p.mode)}</span>${S.themes.length && s ? `<span class="match">${ic("check","sm")}ตรงแนว</span>` : ""}<span class="kj" aria-hidden="true">${MODE_KJ[p.mode] || "旅"}</span></div>
      <div class="pc-body"><h3>${E(dispTitle)}</h3>${strip}
      <div class="row">${p.nDays && p.nDays !== L0 ? `<span class="tag warn" title="${esc(tx("แพลนนี้ออกแบบไว้ " + p.nDays + " วัน แสดงเพราะใกล้กับ " + L0 + " วันที่เลือก", "This plan is " + p.nDays + " days, shown because it is close to the " + L0 + " days you chose"))}">${esc(tx("แพลน " + p.nDays + " วัน (เลือกไว้ " + L0 + " วัน)", p.nDays + "-day plan (you chose " + L0 + ")"))}</span>` : ""}${p.overnight ? `<span class="tag">ค้างคืน</span>` : ""}${th3}</div></div>
      <div class="pc-foot"><span class="pass"></span>${costFoot(p)}</div>
    </button>`;
  }
  // ---------- plan picker: Kanto map + whole-region map (OpenStreetMap backgrounds) + plans grouped by pass
  const KMAPS = { kanto: { img: "img/kanto_map.webp", w: 801, h: 968, lon0: 138.4, lon1: 140.6, my0: 0.6517715781342543, my1: 0.6981748242262712, label: "ใกล้ Tokyo (Kanto)" },
    wide: { img: "img/tokyo_wide2.webp", w: 1500, h: 1951, lon0: 136.4429666082568, lon1: 143.0070333917432, my0: 0.6369290155441228, my1: 0.7858629665445437, label: "ทั้งภูมิภาค ถึง Aomori" } };
  (HUBDATA._maps = HUBDATA._maps || {}).tokyo = { near: KMAPS.kanto, wide: KMAPS.wide };
  S.pmap = innerWidth >= 720 ? "wide" : "kanto";
  const mercY = lat => Math.asinh(Math.tan(lat * Math.PI / 180));
  const kx = (lon, M) => ((lon - M.lon0) / (M.lon1 - M.lon0) * 100);
  const ky = (lat, M) => ((M.my1 - mercY(lat)) / (M.my1 - M.my0) * 100);
  const UENO = HB.coord;
  // id: [label, lat, lon, label side on Kanto map, optional side on whole-region map]
  const CITYPOS = { "tokyo-disneyland": ["Disneyland", 35.6327, 139.8814, "r"], "tokyo-disneysea": ["DisneySea", 35.6273, 139.8844, "r"], "fuji-q-highland": ["Fuji-Q", 35.4873, 138.7816, "l"], "sanrio-puroland": ["Puroland", 35.6246, 139.4294, "l"], "yomiuriland": ["Yomiuriland", 35.629, 139.517, "l"], "tokyo-city-rides": ["Dome/Hanayashiki", 35.7044, 139.7542, "l"], "mitaka-ghibli-inokashira": ["Mitaka", 35.701, 139.574, "r"], "tachikawa-showa-kinen": ["Showa Kinen", 35.707, 139.397, "r"], "fussa-ome-sake": ["Fussa/Ome", 35.754, 139.279, "r"], "nakano-ogikubo": ["Nakano", 35.708, 139.651, "r"], "yanaka-nezu": ["Yanaka", 35.721, 139.769, "r"], "kiyosumi-monzen-nakacho": ["Kiyosumi", 35.679, 139.798, "r"], "bunkyo-suidobashi": ["Bunkyo", 35.704, 139.752, "r"], "marunouchi-yurakucho": ["Marunouchi", 35.682, 139.77, "r"], "oku-nikko-yumoto": ["Oku-Nikko", 36.747, 139.561, "r"], "nagatoro-hodosan": ["Nagatoro", 36.094, 139.109, "r"], "hachimantai-appi": ["Hachimantai", 40.0, 140.97, "r"], "fukushima-iizaka": ["Fukushima", 37.76, 140.46, "r"], "shiroishi-zao-fox": ["Shiroishi", 38.0, 140.62, "l"], "kitakata": ["Kitakata", 37.65, 139.87, "l"], "yonezawa": ["Yonezawa", 37.91, 140.11, "l"], "tsuruoka-haguro": ["Tsuruoka", 38.73, 139.83, "l"], "naruko-onsen": ["Naruko", 38.74, 140.72, "l"], "ichinoseki-geibikei": ["Ichinoseki", 38.93, 141.13, "r"], "tono": ["Tono", 39.33, 141.53, "r"], "nyuto-onsen": ["Nyuto", 39.8, 140.77, "r"], "akita-city": ["Akita", 39.72, 140.1, "l"], "oga-peninsula": ["Oga", 39.89, 139.85, "l"], "hachinohe": ["Hachinohe", 40.51, 141.49, "r"], "goshogawara-stove-train": ["Goshogawara", 40.81, 140.44, "l"], "nikko": ["Nikko", 36.75, 139.60, "r"], "karuizawa": ["Karuizawa", 36.35, 138.63, "l", "r"], "gala-yuzawa": ["Gala Yuzawa", 36.93, 138.81, "r"],
    "kusatsu": ["Kusatsu", 36.62, 138.60, "r"], "nasu": ["Nasu", 37.00, 139.95, "l"], "ashikaga-sano-utsunomiya": ["Ashikaga/Sano", 36.33, 139.45, "l"],
    "mito-kairakuen": ["Mito", 36.37, 140.45, "l"], "narita-san": ["Narita", 35.78, 140.32, "l"], "boso-kamogawa": ["Boso", 35.11, 140.10, "l"],
    "kawagoe": ["Kawagoe", 35.92, 139.49, "l"], "chichibu": ["Chichibu", 35.99, 139.08, "l"], "kamakura-enoshima": ["Kamakura", 35.32, 139.55, "r"],
    "yokohama": ["Yokohama", 35.45, 139.64, "l"], "hakone": ["Hakone", 35.23, 139.02, "r"], "atami-izu": ["Atami", 35.10, 139.07, "r"], "kawaguchiko": ["Kawaguchiko", 35.50, 138.77, "r"],
    "izu-shuzenji-ito": ["Ito", 34.97, 139.10, "r"], "takao-okutama": ["Takao", 35.63, 139.24, "l"], "kinugawa-ikaho": ["Kinugawa", 36.83, 139.72, "r"], "minakami-tanigawa": ["Minakami", 36.78, 138.96, "l"],
    "odawara-yugawara": ["Odawara", 35.26, 139.15, "l"],
    "nagano-zenkoji-obuse": ["Nagano", 36.65, 138.19, "r"], "matsumoto-castle": ["Matsumoto", 36.24, 137.97, "r"], "niigata-city": ["Niigata", 37.92, 139.04, "l"],
    "sendai-matsushima": ["Sendai", 38.26, 140.88, "r"], "yamagata-yamadera-ginzan": ["Yamagata", 38.25, 140.34, "l"], "zao-juhyo": ["Zao", 38.16, 140.45, "r"],
    "aizu-wakamatsu-ouchijuku": ["Aizu", 37.49, 139.93, "l"], "morioka-hiraizumi": ["Morioka", 39.70, 141.14, "l"], "kakunodate-tazawako": ["Kakunodate", 39.60, 140.56, "l"],
    "aomori-city": ["Aomori", 40.82, 140.74, "r"], "hakkoda-juhyo": ["Hakkoda", 40.66, 140.88, "r"], "hirosaki": ["Hirosaki", 40.60, 140.46, "l"] };
  Object.entries(HUBDATA.tokyo ? HUBDATA.tokyo.pos : {}).forEach(([id, c]) => { if (!CITYPOS[id]) { const L = HUBDATA.tokyo.lab[id] || [id, "r", 0]; CITYPOS[id] = [L[0], c[0], c[1], L[1]]; } });
  const inKanto = c => c[2] >= 138.4 && c[2] <= 140.6 && c[1] >= 34.95 && c[1] <= 37.1;
  const planCat = p => { if (p._cat) return p._cat; const cs = (p.days || []).map(d => d.mod).filter(id => id && MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure").map(id => MOD[id].kind === "city" || cmin(MOD[id]) <= 45 ? "city" : catOf(MOD[id]));
    return p._cat = !cs.length || cs.every(c => c === "city") ? "h:city" : cs.includes("far") ? "h:far" : "h:near"; };
  const CATS = HB.id !== "tokyo" ? [["h:city", "เที่ยวในเมือง · ย่านใกล้ " + HB.short, "ไม่เกิน ~45 นาทีต่อเที่ยว · ส่วนใหญ่ใช้ IC card ไม่ต้องซื้อ Pass"], ["h:near", "รอบๆ เมือง · One Day Trip ไปกลับได้", "ไปกลับวันเดียว ไม่เกิน ~100 นาทีต่อเที่ยว · Pass ภูมิภาคอาจคุ้ม"], ["h:far", "ไปไกล · หลายเมือง · ค้างคืนต่างเมือง", "มีวันที่ไกลกว่า ~100 นาที · มักคุ้มกับ Pass หลายวัน"]] : [["east", "JR East Pass", "5 วันติด ¥35,000 · ไปไกลหลายเมือง หิมะ ออนเซ็น"], ["wide", "Tokyo Wide Pass", "3 วันติด ¥16,000 · ไป-กลับจาก Tokyo"],
    ["city", "เที่ยวในเมือง", "ใช้ Suica · ไม่ต้องซื้อ pass"], ["hakone", "Fuji + Hakone", "วิวฟูจิ ออนเซ็น ทะเลสาบ"], ["zone", "Pass เฉพาะโซน", "Greater Tokyo · Tobu · Seibu · Hakone · Enoshima · Fuji · Subway"]];
  if (HB.id === "tokyo" && PLANS.some(p => p.mode === "season")) CATS.push(["season", "ตามฤดูกาล", "แพลนตามเดือน · ดูราคาและ Pass ในแต่ละแพลน"]);
  { const ord = ["city", "zone", "hakone", "wide", "east"]; CATS.sort((x, y) => ord.indexOf(x[0]) - ord.indexOf(y[0])); }
  S.pcat = S.pcat || "all"; S.pcity = S.pcity || null;
  const XCATS = [["x:greater-tokyo", "Greater Tokyo Pass"], ["x:tobu", "Tobu / Nikko Pass"], ["x:seibu", "Seibu"], ["x:hakone-freepass", "Hakone Freepass"], ["x:enoshima", "Enoshima–Kamakura"], ["x:fujikyu,fuji-five", "Fuji Five Lakes"], ["x:tokyo-subway", "Subway Ticket"]];
  const xpre = cat => String(cat).slice(2).split(",");
  const XP0 = JSON.parse(document.getElementById("xpass").textContent);
  const HPC = (() => { if (HB.id === "tokyo") return []; const c = {}; PLANS.forEach(p => { const xs = (p.xpass || []); if (!xs.length) c.none = (c.none || 0) + 1; xs.forEach(x => { c[x] = (c[x] || 0) + 1; }); });
    const nm = id => { const a = XP0.find(x => x.id === id), b = PASSCAT.find(x => x.id === id); return String((a && a.name) || (b && b.n) || id).replace(/\s*[(/].*$/, "").replace(/\s+\d+\/\d+.*$/, ""); };
    return [["p:none", "ไม่ใช้ Pass (ตั๋วเดี่ยว)"]].concat(Object.keys(c).filter(k => k !== "none" && c[k] >= 2).sort((a, b) => c[b] - c[a]).map(k => ["p:" + k, nm(k)])); })();
  if (String(S.pcat).startsWith("h:")) S.pcat = "all";
  if (String(S.pcat).startsWith("p:") && HB.id !== "tokyo") S.hpass = S.pcat.slice(2); else if (String(S.pcat).startsWith("p:")) S.pcat = "all";
  const hpcMatch = (p, cat) => cat === "p:none" ? !(p.xpass || []).length : (p.xpass || []).includes(cat.slice(2));
  const xcatPasses = cat => XPASS.filter(p => xpre(cat).some(x => p.id.startsWith(x)));
  const PASSLINE = { east: "JR East Pass · 5 วันติด · ¥35,000", wide: "Tokyo Wide Pass · 3 วันติด · ¥16,000", city: "Suica / Tokyo Subway Ticket · 24 ชม. ¥1,000", hakone: "Hakone Freepass 2 วัน ¥7,100 · Fuji Hakone Pass 3 วัน (เช็คราคา)" };
  const XSHORT = { "greater-tokyo-pass": "5 วันติด · ¥6,500", "tobu-nikko-pass-all-area": "All Area 4 วัน · ¥8,000", "tobu-nikko-pass-world-heritage": "World Heritage 2 วัน · ¥3,000", "seibu-kawagoe-pass": "Kawagoe 1 วัน · ¥1,000", "seibu-1day-pass": "1 วัน · ¥1,500", "seibu-chichibu-free-ticket": "Chichibu 2 วัน · ¥2,540", "hakone-freepass": "2 วัน ¥7,100 / 3 วัน ¥7,500", "enoshima-kamakura-freepass": "1 วัน · ¥1,640", "fujikyu-limited-express-free-pass": "2 วัน · ¥3,000", "fuji-five-lakes-passport": "¥3,300–4,700", "tokyo-subway-ticket": "24 ชม. ¥1,000 · 48 ชม. ¥1,500 · 72 ชม. ¥2,000" };
  const passLine = cat => { if (PASSLINE[cat]) return PASSLINE[cat]; if (String(cat).startsWith("x:")) return xcatPasses(cat).map(p => XSHORT[p.id] ? p.name.replace(/\s*\(.*$/, "").replace(/\s+24\/48\/72-hour/, "") + " · " + XSHORT[p.id] : "").filter(Boolean).slice(0, 3).join("  |  "); return ""; };
  const catCities = cat => { if (HB.id === "tokyo" && (cat === "city" || cat === "hakone" || cat === "zone" || cat === "x:tokyo-subway")) { const set = new Set(); if (cat === "city" || cat === "x:tokyo-subway") { Object.keys(MOD).forEach(id => { const m = MOD[id], mn = m && m.fromUeno && m.fromUeno.minutes; if (m && m.kind !== "arrival" && m.kind !== "departure" && mn && mn <= 50) set.add(id); }); } else { const xs = cat === "hakone" ? ["x:hakone-freepass", "x:fujikyu,fuji-five"] : XCATS.map(q => q[0]); xs.forEach(k => xcatPasses(k).forEach(q => (q.cover || []).forEach(id => set.add(id)))); } return set; } if (HB.id === "tokyo" && (cat === "wide" || cat === "east")) { const f = cat === "wide" ? "tokyoWide" : "jrEast", set = new Set(); Object.keys(MOD).forEach(id => { const m = MOD[id]; if (m && m.passes && m.passes[f] === true && m.kind !== "arrival" && m.kind !== "departure") set.add(id); }); return set; } if (String(cat).startsWith("p:")) { const set = new Set(); PLANS.filter(p => hpcMatch(p, cat)).forEach(p => p.days.forEach(d => d.mod && set.add(d.mod))); return set; } if (cat === "zone") { const set = new Set(); PLANS.filter(p => p.mode === "zone").forEach(p => p.days.forEach(d => d.mod && set.add(d.mod))); return set; } if (String(cat).startsWith("x:")) { const set = new Set(); xcatPasses(cat).forEach(p => (p.cover || []).forEach(id => set.add(id))); return set; } const set = new Set(); PLANS.filter(p => (cat === "all" || p.mode === cat)).forEach(p => p.days.forEach(d => d.mod && set.add(d.mod))); return set; };
  const timeClass = m => { const t = (MOD[m] && MOD[m].fromUeno && MOD[m].fromUeno.minutes) || 0; return t <= 75 ? "t1" : t <= 140 ? "t2" : "t3"; };
  const mapOf = h => { const mm = (HUBDATA._maps || {})[h] || {}; return mm[((S.hmv ? S.hmv === "wide" : innerWidth >= 720) || S.__big) && mm.wide ? "wide" : "near"] || mm.near; };
  const mapChips = h => { const mm = (HUBDATA._maps || {})[h] || {}; return mm.wide ? `<div class="step"><span class="label">มุมมองแผนที่</span><div class="chips"><button class="chip" aria-pressed="${!(S.hmv ? S.hmv === "wide" : innerWidth >= 720)}" data-act="hmv" data-v="near">ใกล้ ${esc(HUBCFG[h].short)}</button><button class="chip" aria-pressed="${(S.hmv ? S.hmv === "wide" : innerWidth >= 720)}" data-act="hmv" data-v="wide">ทั้งภูมิภาค</button></div></div>` : ""; };
  const TMODS = (() => { let c = null; return () => c || (c = Object.fromEntries(((() => { let tx = document.getElementById("modules").textContent; if (tx.length < 5) { try { tx = window.__EN ? window.__enT("modules", __xhr("data/modules.json")) : __xhr("data/modules.json"); } catch (e) { tx = "[]"; } } return JSON.parse(tx); })()).map(m => [m.id, m]))); })();
  function hubEnts(h, rawOnly) {
    if (h === "tokyo" && !S.__big) { const T = TMODS(); return Object.entries(CITYPOS).filter(([id, c]) => T[id] && inKanto(c)).map(([id, c]) => ({ id, label: c[0], lat: c[1], lon: c[2], side: c[3], dy: 0, m: T[id] })); }
    const d = HUBDATA[h], mm = Object.fromEntries(d.mods.map(m => [m.id, m]));
    if (h === "tokyo") { const T = TMODS(); Object.entries(CITYPOS).forEach(([id, c]) => { if (T[id]) mm[id] = T[id]; }); }
    const tkRaw = h === "tokyo" ? Object.entries(CITYPOS).filter(([id]) => mm[id] && !d.pos[id]).map(([id, c]) => ({ id, label: c[0], lat: c[1], lon: c[2], side: c[3], dy: 0, m: mm[id] })) : [];
    const raw = tkRaw.concat(Object.keys(d.pos).filter(id => mm[id]).map(id => { const L = (d.lab || {})[id] || [mm[id].title, "r", 0]; return { id, label: L[0], lat: d.pos[id][0], lon: d.pos[id][1], side: L[1], dy: L[2], m: mm[id] }; }));
    const CM = d.cmap || {}; if (rawOnly) return raw.map(e => Object.assign({}, e, { nat: isNatM(e.m) })); if (!Object.keys(CM).length) return raw;
    const out = [], groups = new Map(), mins = e => ((e.m.fromUeno || e.m.fromHub || {}).minutes) || 999;
    raw.forEach(e => { if (isNatM(e.m)) { out.push(Object.assign({}, e, { nat: true })); return; } const c = CM[e.id], k = c ? c[0] : "x:" + e.id; if (!groups.has(k)) groups.set(k, { k, th: c ? c[2] : e.label, es: [] }); groups.get(k).es.push(e); });
    groups.forEach(g => { const rep = g.es.slice().sort((a, b) => mins(a) - mins(b))[0], n = g.es.length; out.push({ id: rep.id, label: g.th, lat: g.es.reduce((a, e) => a + e.lat, 0) / n, lon: g.es.reduce((a, e) => a + e.lon, 0) / n, side: rep.side, dy: 0, m: rep.m, city: g.k, n }); });
    return out;
  }
  const isNatM = m => !!m && m.kind !== "city" && ((m.themes || [])[0] === "nature");
  const cityStops = ms => { const seen = new Set(), out = []; ms.forEach(m => ((m.day && m.day.stops) || []).concat(m.more || []).forEach(s => { const n = String(s.name || "").trim(), kk = placeId(n); if (!n || seen.has(kk) || /→|^(เดิน|นั่ง|ขึ้น|กลับ|ต่อ|เรือ|รถ|ไป|ถึง|เช็ค|ฝาก|ซื้อ|พัก|ทาน|กิน|แวะ)\S*\s|เดินจาก|สถานี|Station|Stn|ฝากกระเป๋า|เช็ค|แล้วไป|ตามจุด|ขากลับ|ขาไป|^(ร้านกาแฟ|มื้อ|เช่า)|ข้าวกลางวัน|Bus Terminal|ท่าเรือ\)$/i.test(n)) return; seen.add(kk); out.push({ n, star: !!s.star }); })); return out.sort((x, y) => y.star - x.star); };
  const cityPanel = id => { const m = MOD[id], d = HUBDATA[HB.id] || {}, CM = d.cmap || {}, c = CM[id]; if (!m) return ""; if (!c || isNatM(m)) return `<div class="citypanel"><div class="cards">${modCard(m, 0)}</div></div>`;
    const mods = MODS.filter(x => CM[x.id] && CM[x.id][0] === c[0] && !isNatM(x)), st = cityStops(mods);
    return `<div class="citypanel"><h3>${E(c[2])} <span class="jpn">${E(c[1])}</span></h3><p class="sub">${st.length} สถานที่เที่ยว · ${mods.length} แพ็คเที่ยว</p><ul class="plain citypl">${st.slice(0, 12).map(x => `<li data-ph="${esc(x.n)}">${x.star ? "★ " : ""}${E(x.n)}</li>`).join("")}</ul>${st.length > 12 ? `<details class="hlm"><summary>ดูสถานที่ทั้งหมดอีก ${st.length - 12} แห่ง</summary><ul class="plain citypl">${st.slice(12).map(x => `<li data-ph="${esc(x.n)}">${x.star ? "★ " : ""}${E(x.n)}</li>`).join("")}</ul></details>` : ""}<p class="sub" style="margin:10px 0 6px">แพ็คเที่ยวของเมืองนี้ (เลือกเข้าทริปได้)</p><div class="cards">${mods.map((x, q) => modCard(x, q)).join("")}</div></div>`; };
  // city-tab theme filter (the front-page pass filter no longer touches this map) also applies to the map pins and the "best of month" strip
  const libFilterOn = () => !!S.lt.length;
  const libOk = e => { if (!libFilterOn()) return true; const CM = (HUBDATA[HB.id] || {}).cmap || {}, ms = e.city ? MODS.filter(x => CM[x.id] && CM[x.id][0] === e.city) : [e.m];
    return ms.filter(Boolean).some(m => (!S.lt.length || S.lt.some(t => mThemes(m).includes(t)))); };
  // auto zoom for the vector region map: fit home + the pins that are relevant (selected pass / category), padded, never smaller than ~1.1 deg
  const autoFit = (home, pts) => { const lo = [home.lon], la = [home.lat]; pts.forEach(q => { if (q && isFinite(q.lat) && isFinite(q.lon)) { lo.push(q.lon); la.push(q.lat); } });
    let x0 = Math.min(...lo), x1 = Math.max(...lo), y0 = Math.min(...la), y1 = Math.max(...la); const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let w = Math.max((x1 - x0) * 1.22, 1.3), h = Math.max((y1 - y0) * 1.22, 1.0); return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2].map(v => +v.toFixed(3)); };
  // which window (near / wide) shows every city of a pass
  const passView = (h, pid) => { const mm = (HUBDATA._maps || {})[h] || {}, N = mm.near; if (!N || !mm.wide) return null; const cv = ((HUBDATA[h] || {}).cover || {})[pid]; if (!cv) return null;
    const ids = new Set([...(cv.full || []), ...((cv.partial || []).map(x => x.m))]); const ents = hubEnts(h, true).filter(e => ids.has(e.id) || ((e.m && e.m.passes && e.m.passes.ok) || []).includes(pid)); if (!ents.length) return null;
    return ents.every(e => e.lon >= N.lon0 && e.lon <= N.lon1 && mercY(e.lat) >= N.my0 && mercY(e.lat) <= N.my1) ? "near" : "wide"; };
  function regionMapCard(h, M, ents, act, selId, side, note) {
    const inExt = e => e.lon >= M.lon0 && e.lon <= M.lon1 && mercY(e.lat) >= M.my0 && mercY(e.lat) <= M.my1, dropped = ents.filter(e => !inExt(e));
    ents = ents.filter(inExt);
    const kmTo = (la, lo) => { const dx = (lo - HUBCFG[h].coord[1]) * 111.3 * Math.cos(la * Math.PI / 180), dy = (la - HUBCFG[h].coord[0]) * 111.3; return Math.sqrt(dx * dx + dy * dy); };
    if (!S.__spoke) ents = ents.filter(e => kmTo(e.lat, e.lon) >= 6);
    const mapPx = S.__big ? Math.max(300, Math.min(980, innerWidth - 90)) : Math.max(260, innerWidth >= 720 ? 480 : Math.min(460, innerWidth - 56)), cp = 6.2 / mapPx * 100, rp = 14 / (mapPx * M.h / M.w) * 100;
    const C = HUBCFG[h], tcls = m => { const t = (m && m.fromUeno && m.fromUeno.minutes) || 0; return t <= 75 ? "t1" : t <= 140 ? "t2" : "t3"; };
    const sp = PASSCAT.find(p => p.id === S.hpass), cv = sp && (HUBDATA[h] || {}).cover && HUBDATA[h].cover[sp.id];
    const CMh = (HUBDATA[h] || {}).cmap || {}, HM = h === HB.id ? MODS : ((HUBDATA[h] || {}).mods || []), msOf = e => (e.city ? HM.filter(x => CMh[x.id] && CMh[x.id][0] === e.city) : []).concat([e.m]);
    const lvl = e => { if (!sp) return "on"; let worth = false, full = false, part = false; msOf(e).forEach(m => { if (!m) return; if (((m.passes || {}).ok || []).includes(sp.id)) worth = true; if (cv && (cv.full || []).includes(m.id)) full = true; if (cv && (cv.partial || []).some(x => x.m === m.id)) part = true; }); return worth ? "on" : (full || part) ? "mid" : "off"; };
    if (sp) ents = ents.filter(e => lvl(e) !== "off");
    { const kf = S.kfilt, mm = /^m[gol]$/.test(kf || ""); if (kf && !mm) ents = ents.filter(e => kf === "nat" ? e.nat : mm ? e.mc === kf : (!e.nat && tcls(e.m) === kf)); }
    if (S.__big && libFilterOn()) ents = ents.map(e => libOk(e) ? e : Object.assign({}, e, { fd: true }));
    const OR = S.__org || { lat: C.coord[0], lon: C.coord[1] };
    const lines = ents.filter(e => S.__spoke ? e.spoke : (!((HUBDATA[h] || {}).cmap) || selId === e.id)).map(e => `<line x1="${kx(OR.lon, M).toFixed(2)}" y1="${ky(OR.lat, M).toFixed(2)}" x2="${kx(e.lon, M).toFixed(2)}" y2="${ky(e.lat, M).toFixed(2)}" class="${lvl(e) === "off" ? "" : "on"}"/>`).join("");
    if (S.__big) { const topN = new Set(ents.slice().sort((a, b) => cityScore(b.m) - cityScore(a.m)).slice(0, 400).map(e => e.id)); ents.forEach(e => { if (!topN.has(e.id) && selId !== e.id) e.noLabel = true; }); }
    const placed = [{ x0: kx(C.coord[1], M) + 1.5, x1: kx(C.coord[1], M) + 1.5 + (C.short.length + 6) * cp * 0.8, y: ky(C.coord[0], M) }], offOf = {};
    ents.filter(e => e.label && !e.noLabel).slice().sort((a, b) => b.lat - a.lat).forEach(e => { const w = e.label.length * cp * 0.8, x = kx(e.lon, M), y = ky(e.lat, M); const w2 = e.label.length * cp; if (e.side === "l" ? x - 1.5 - w2 < 1.5 : x + 1.5 + w2 > 98.5) e.side = e.side === "l" ? "r" : "l"; const x0 = e.side === "l" ? x - 1.5 - w : x + 1.5, x1 = x0 + w;
      for (const k of [0, 1, -1, 2, -2, 3, -3]) { const yy = y + k * rp; if (!placed.some(r => x0 < r.x1 && x1 > r.x0 && Math.abs(yy - r.y) < rp * 0.96)) { placed.push({ x0, x1, y: yy }); offOf[e.id] = k; return; } }
      offOf[e.id] = 0; e.hide = true; });
    const PASSFLAG = { jre_eastpass_new: "jrEast", jre_east_south_hokkaido: "jrEast", jre_tohoku_south_hokkaido: "jrEast", jre_tokyo_wide: "tokyoWide" };
    const inB = (la, lo) => lo >= M.lon0 && lo <= M.lon1 && mercY(la) >= M.my0 && mercY(la) <= M.my1, seen = new Set(ents.map(e => String(e.label).toLowerCase()).concat([String(C.short).toLowerCase()])), extra = [];
    { const CMn = (HUBDATA[h] || {}).cmap || {}, ks = new Set(ents.map(e => e.city).filter(Boolean)); Object.values(CMn).forEach(c => { if (c && ks.has(c[0]) && c[1]) String(c[1]).toLowerCase().split(/[\/,]/).forEach(x => seen.add(x.trim())); }); }
    const edgePin = (lat, lon) => { const hx = kx(C.coord[1], M), hy = ky(C.coord[0], M), dx = kx(lon, M) - hx, dy = ky(lat, M) - hy; let s = 1e9; if (dx > 0) s = Math.min(s, (96 - hx) / dx); else if (dx < 0) s = Math.min(s, (4 - hx) / dx); if (dy > 0) s = Math.min(s, (96 - hy) / dy); else if (dy < 0) s = Math.min(s, (4 - hy) / dy); return { px: hx + dx * s, py: hy + dy * s, ar: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "→" : "←") : (dy > 0 ? "↓" : "↑") }; };
    const addX = (label, lat, lon, side, edgeOk, ph, cid) => { const k = String(label).toLowerCase(); if (!label || seen.has(k)) return; if (!inB(lat, lon)) { if (!edgeOk) return; const E2 = edgePin(lat, lon); { const ex = extra.find(e => e.edge && Math.abs(e.px - E2.px) < 6 && Math.abs(e.py - E2.py) < 5); if (ex) { ex.n = (ex.n || 1) + 1; seen.add(k); return; } } seen.add(k); extra.push({ label: label + " " + E2.ar, name: label, lat, lon, px: E2.px, py: E2.py, side: "r", edge: true, cid, ph }); return; } if (ents.some(e => Math.abs(e.lat - lat) < 0.18 && Math.abs(e.lon - lon) < 0.18) || extra.some(e => Math.abs(e.lat - lat) < 0.12 && Math.abs(e.lon - lon) < 0.12)) return; seen.add(k); extra.push({ label, name: label, lat, lon, side: side || "r", ph }); };
    const wideView = ((S.hmv ? S.hmv === "wide" : innerWidth >= 720) || S.__big) && h !== "tokyo";
    if (!sp && wideView) {
      const covs = Object.values((HUBDATA[h] || {}).cover || {});
      Object.entries((HUBDATA[h] || {}).away || {}).forEach(([k, c]) => { if (covs.some(cv => (cv.away || []).some(a => String(a).toLowerCase().includes(k.toLowerCase())))) addX(k, c[0], c[1], "r", true); });
      if (S.__big) dropped.filter(e => e.label && !e.spoke).sort((a, b) => kmTo(a.lat, a.lon) - kmTo(b.lat, b.lon)).forEach(e => addX(String(e.label).replace(/\s*\d+\s*$/, ""), e.lat, e.lon, "r", true, "city:" + e.id, e.id));
      if (h === "sapporo") { addX("Hakodate", 41.774, 140.726, "r", true); addX("Aomori", 40.8244, 140.74, "r", true); addX("Morioka", 39.7017, 141.1363, "r", true); addX("Sendai", 38.2601, 140.8824, "r", true); addX("Tokyo", 35.6812, 139.7671, "r", true); }
      if (["sendai"].includes(h)) { const T = TMODS(); Object.entries(CITYPOS).forEach(([id, c]) => { if (T[id] && T[id].kind !== "city" && T[id].passes && T[id].passes.jrEast === true && c[0]) addX(c[0], c[1], c[2], c[3], false, "x:tokyo|" + id); }); addX("Tokyo", 35.6812, 139.7671, "r", true); }
    }
    if (sp) {
      const pf = PASSFLAG[sp.id];
      if (pf && h !== "tokyo") { const T = TMODS(); Object.entries(CITYPOS).forEach(([id, c]) => { if (T[id] && T[id].kind !== "city" && T[id].passes && T[id].passes[pf] === true && c[0]) addX(c[0], c[1], c[2], c[3], false, "x:tokyo|" + id); }); addX("Tokyo", 35.6812, 139.7671, "r", true); }
      Object.keys(HUBDATA).forEach(y => { if (y === h || y[0] === "_") return; const c2 = (HUBDATA[y].cover || {})[sp.id]; if (!c2) return; (c2.full || []).forEach(id => { const p = (HUBDATA[y].pos || {})[id], L = (HUBDATA[y].lab || {})[id]; if (p && L && L[0]) addX(L[0], p[0], p[1], L[1], false, "x:" + y + "|" + id); }); });
      const tokyoShown = pf && h !== "tokyo";
      if (cv && (HUBDATA[h] || {}).away) Object.entries(HUBDATA[h].away).forEach(([k, c]) => { if ((cv.away || []).some(a => String(a).toLowerCase().includes(k.toLowerCase())) && !(tokyoShown && /^(aomori|hirosaki|morioka|akita|niigata|nagano|nikko|fukushima|mito|utsunomiya|takasaki)$/i.test(k))) addX(k, c[0], c[1], "r", true); });
    }
    if (S.kfilt && (S.__big || !/^m[gol]$/.test(S.kfilt))) extra.length = 0;
    extra.forEach(e => { if (e.n > 1 && !e.__n) { e.label += " +" + (e.n - 1); e.__n = 1; } });
    extra.slice().sort((a, b) => b.lat - a.lat).forEach(e => { const w = e.label.length * cp * 0.8, x = e.edge ? e.px : kx(e.lon, M), y = e.edge ? e.py : ky(e.lat, M); const w2 = e.label.length * cp; if (e.side === "l" ? x - 1.5 - w2 < 1.5 : x + 1.5 + w2 > 98.5) e.side = e.side === "l" ? "r" : "l"; const x0 = e.side === "l" ? x - 1.5 - w : x + 1.5, x1 = x0 + w;
      for (const k of [0, 1, -1, 2, -2, 3, -3]) { const yy = y + k * rp; if (!placed.some(r => x0 < r.x1 && x1 > r.x0 && Math.abs(yy - r.y) < rp * 0.96)) { placed.push({ x0, x1, y: yy }); e.off = k; return; } }
      e.off = 0; e.hide = true; });
    const awayH = extra.map(e => `<button class="kd away ${(() => { const mn = (((HUBDATA[h] || {}).awayInfo || {})[e.name] || {}).from; return mn && mn.min ? (mn.min <= 75 ? "t1" : mn.min <= 140 ? "t2" : "t3") : ""; })()} ${S.paway === e.name ? "sel" : ""}" data-act="${e.cid ? "pcity" : "paway"}" data-id="${e.cid ? esc(e.cid) : esc(e.name)}" data-ph="${e.ph ? esc(e.ph) : "away:" + h + "|" + esc(e.name)}" aria-label="${esc(e.name)}" style="left:${(e.edge ? e.px : kx(e.lon, M)).toFixed(2)}%;top:${(e.edge ? e.py : ky(e.lat, M)).toFixed(2)}%"><i></i>${e.hide ? "" : `<span class="kl ${e.side}" style="margin-top:${(e.off || 0) * 13}px">${esc(e.label)}</span>`}</button>`).join("");
    const dots = ents.filter(e => e.label).map(e => `<button class="kd ${tcls(e.m)} ${e.mc === "ml" ? "mdim" : ""} ${e.nat ? "nat" : ""} ${e.dim ? "off" : ""} ${e.fd ? "fdim" : ""} ${e.spoke ? "spk" : ""} ${lvl(e) === "on" ? "" : lvl(e)} ${selId === e.id ? "sel" : ""}" style="left:${kx(e.lon, M).toFixed(2)}%;top:${ky(e.lat, M).toFixed(2)}%" data-act="${e.spoke ? "pspoke" : act}" data-id="${e.id}" data-ph="city:${esc(e.id)}" title="${esc(e.label)}" aria-label="${esc(e.m.title)}"><i></i>${e.hide || e.noLabel ? "" : `<span class="kl ${e.side}" style="margin-top:${(offOf[e.id] || 0) * 13}px">${esc(e.label)}</span>`}</button>`).join("");
    const hub = S.__spoke ? "" : `<div class="kd hub" style="left:${kx(C.coord[1], M).toFixed(2)}%;top:${ky(C.coord[0], M).toFixed(2)}%"><i></i><span class="kl r">${esc(C.short)} · ที่พัก</span></div>`;
    const enOf = e => { const c = ((HUBDATA[h] || {}).cmap || {})[e.id]; if (c && c[1]) return c[1]; const L = latinOf(e.label); if (/[A-Za-z]{3}/.test(L)) return L; const T = latinOf(e.m && e.m.title); if (/[A-Za-z]{3}/.test(T)) return T; return (e.m && e.m.region) || String(e.label || ""); };
    const latOfMy = my => Math.atan(Math.sinh(my)) * 180 / Math.PI;
    const RJ = JSON.stringify({
      pts: ents.filter(e => e.label || e.city).map(e => ({ id: e.id, a: e.spoke ? "pspoke" : act, lat: +e.lat.toFixed(5), lon: +e.lon.toFixed(5), c: e.nat ? "nat" : tcls(e.m), en: enOf(e), s: selId === e.id ? 1 : 0, o: e.fd ? 0.25 : e.mc === "ml" ? 0.55 : lvl(e) === "on" ? 1 : 0.6, r: Math.round((typeof cityScore === "function" ? cityScore(e.m) : 0) * 10) })).concat(extra.map(e => ({ id: e.cid || e.name, a: e.cid ? "pcity" : "paway", lat: +e.lat.toFixed(5), lon: +e.lon.toFixed(5), c: "away", en: latinOf(e.name), s: S.paway === e.name ? 1 : 0, o: 0.85, r: -5 }))),
      home: S.__spoke ? null : { lat: C.coord[0], lon: C.coord[1], n: C.short },
      lines: ents.filter(e => S.__spoke ? e.spoke : (!((HUBDATA[h] || {}).cmap) || selId === e.id)).map(e => [+OR.lat.toFixed(4), +OR.lon.toFixed(4), +e.lat.toFixed(4), +e.lon.toFixed(4)]),
      fit: sp && !S.__fitOff ? autoFit({ lat: C.coord[0], lon: C.coord[1] }, ents.filter(e => (e.label || e.city) && lvl(e) !== "off").concat(extra)) : [M.lon0, latOfMy(M.my0), M.lon1, latOfMy(M.my1)].map(v => +v.toFixed(3))
    });
    return `<section class="glass rv kmapcard" style="--i:1"><div class="sec-h"><h2>แผนที่เมืองที่ไปกลับจาก ${esc(C.short)}</h2><span class="aside">สีบอกเวลาเดินทาง</span></div>
      <div class="kgrid"><div><div class="rmv" data-key="${esc(h + "|" + (S.__big ? 1 : 0))}" data-j="${esc(RJ)}" style="aspect-ratio:${M.w}/${M.h}"><div class="rmc"></div><div class="rmfb"><div class="kmap kmapr ${S.__home ? "kmap-lite" : ""}" style="aspect-ratio:${M.w}/${M.h};--ar:${(M.w / M.h).toFixed(4)}"><img class="kimg" src="${M.img}" alt="" decoding="async" ${MOB() ? 'loading="lazy"' : 'fetchpriority="high"'}><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${dots}${awayH}${hub}</div></div></div>
        <p class="mp-note">${tx("แผนที่ © OpenFreeMap / OpenStreetMap · ตำแหน่งเมืองเป็นจุดกลางคร่าวๆ · เลื่อน/ซูมได้ (กด Ctrl + เลื่อนเมาส์ หรือใช้สองนิ้ว)", "Map © OpenFreeMap / OpenStreetMap · City positions are rough centre points · Pan/zoom (hold Ctrl and scroll, or use two fingers)")}${note || ""}${S.__big && extra.length ? tx(" · จุดสีเทา = เมืองที่ Pass คลุมถึงแต่ยังไม่ได้ประเมินเวลาไป-กลับจากฐานนี้", " · Grey dots = cities the Pass covers whose round-trip time from this base has not been estimated") : ""}</p></div>
      <div class="kside"><div class="klegend">${([["t1", "ไม่เกิน 75 นาที"], ["t2", "76–140 นาที"], ["t3", "เกิน 140 นาที"], ["nat", "ธรรมชาติ/ไฮไลต์"]]).map(([k, t]) => `<button class="kleg" aria-pressed="${S.kfilt === k}" data-act="kfilt" data-v="${k}"><i class="${k}"></i>${t}</button>`).join("")}${S.kfilt ? `<button class="kleg" data-act="kfilt" data-v="">✕ แสดงทั้งหมด</button>` : ""}${S.__big ? `<span class="kleg-note">จุดจาง = ไม่ค่อยเหมาะกับเดือนที่เลือก · จุดจางมาก = ไม่ตรงแนวที่ชอบ/Pass ที่เลือก</span>` : ""}</div>${side}</div></div></section>`;
  }
  function awayCard(h, lb) {
    const I = ((HUBDATA[h] || {}).awayInfo || {})[lb], MN = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
    if (!I) return `<div class="pcard awc"><h3>${esc(lb)}</h3><p class="meta">ยังไม่มีข้อมูลเมืองนี้</p></div>`;
    const f = I.from || {};
    return `<div class="pcard awc">${(I.see || []).length && phOf(I.see[0]) ? picOf({ name: I.see[0] }) : ""}<h3>${E(I.th || lb)} <small style="font-weight:400;color:var(--muted)">${esc(lb)}</small></h3><p class="aw-r">${E(I.pitch || "")}</p>
      ${(I.see || []).length ? `<p class="aw-r"><b>น่าไป</b> ${(I.see || []).map(E).join(" · ")}</p>` : ""}
      ${f.min ? `<p class="aw-r"><b>จาก ${esc(HUBCFG[h].short)}</b> ${E(f.mode || "")} ราว ${f.min} นาที${f.yen ? " · ราว ¥" + Number(f.yen).toLocaleString() : ""}${I.ck ? "" : " <small>(ประมาณ ควรเช็คก่อนไป)</small>"}</p>` : ""}
      ${(I.months || []).length ? `<p class="aw-r"><b>เดือนที่เหมาะ</b> ${(I.months || []).map(m => MN[m - 1]).join(" ")}</p>` : ""}
      ${(I.passes || []).length ? `<p class="aw-r"><b>Pass ที่ไปได้</b> ${(I.passes || []).map(E).join(" · ")}</p>` : ""}
      ${I.note ? `<p class="aw-r">${E(I.note)}</p>` : ""}
      ${(() => { const mid = "away-" + lb.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); if (h !== HB.id || !MOD[mid]) return ""; const on = S.sel.includes(mid); return `<div class="actions"><button class="btn ${on ? "" : "pri"}" data-act="sel" data-id="${esc(mid)}" aria-pressed="${on}">${on ? "✓ เลือกแล้ว (แตะเพื่อเอาออก)" : "+ เลือกเมืองนี้ทำแพลน"}</button></div>`; })()}</div>`;
  }
  function kansaiMap(compact) {
    S.__big = !!compact; S.__home = !compact && HB.id !== "tokyo";
    try {
      const lay = "city";
      let ents = hubEnts(HB.id);
      if (compact) {
        const CMm = (HUBDATA[HB.id] || {}).cmap || {};
        const bestOf = e => e.city ? Math.max(0, ...MODS.filter(x => CMm[x.id] && CMm[x.id][0] === e.city && !isNatM(x)).map(x => mscore(x, S.month))) : mscore(e.m, S.month);
        ents.forEach(e => { e.sc = bestOf(e); e.mc = e.sc >= 4 ? "mg" : e.sc >= 3 ? "mo" : "ml"; if (e.city) { const k = cityStops(MODS.filter(x => CMm[x.id] && CMm[x.id][0] === e.city && !isNatM(x))).length; e.cnt = k; e.label = e.label + " " + k; } });
      }
      if (compact) { const cs = ents.filter(e => !e.nat); if (false) { const top = new Set(cs.slice().sort((a, b) => (b.n || 1) - (a.n || 1) || cityScore(b.m) - cityScore(a.m)).slice(0, 16).map(e => e.id)); ents = ents.filter(e => e.nat || top.has(e.id) || e.id === S.pcity); } }
      let sel = S.paway ? awayCard(HB.id, S.paway) : S.pcity && MOD[S.pcity] ? cityPanel(S.pcity) : `<p class="empty">แตะจุดบนแผนที่เพื่อดูสถานที่เที่ยวของเมืองนั้น แล้วเพิ่มเข้าทริปได้เลย</p>`;
      const CMx = (HUBDATA[HB.id] || {}).cmap || {}, cc = S.pcity && CMx[S.pcity], selE = cc && !isNatM(MOD[S.pcity]) && ents.find(e => e.id === S.pcity && e.city);
      if (compact && lay === "city" && selE && !S.paway && S.pig) {
        const raw = hubEnts(HB.id, true), km = (a, b) => { const dx = (a.lon - b.lon) * 111.3 * Math.cos(a.lat * Math.PI / 180), dy = (a.lat - b.lat) * 111.3; return Math.sqrt(dx * dx + dy * dy); };
        const own = raw.filter(e => !e.nat && CMx[e.id] && CMx[e.id][0] === cc[0] && e.id !== selE.id), ownIds = new Set(own.map(e => e.id)), cityOf = e => (CMx[e.id] || [])[0];
        const seenC = new Set([cc[0]]), nb = raw.filter(e => !ownIds.has(e.id) && e.id !== selE.id && km(e, selE) <= 90).sort((x, y) => km(x, selE) - km(y, selE)).filter(e => { const k = e.nat ? "n:" + e.id : cityOf(e) || e.id; if (seenC.has(k)) return false; seenC.add(k); return true; });
        const narrow = innerWidth < 640, ps = narrow ? 6 : 8, ownS = own.slice().sort((a, b) => mscore(b.m, S.month) - mscore(a.m, S.month) || cityStops([b.m]).length - cityStops([a.m]).length), pages = Math.max(1, Math.ceil(ownS.length / ps)); S.ipage = Math.max(0, Math.min(pages - 1, S.ipage || 0));
        const inner = ownS.slice(S.ipage * ps, (S.ipage + 1) * ps), outer = nb.slice(0, narrow ? 6 : 10);
        const pm = S.pspoke && MOD[S.pspoke], selM = MOD[selE.id];
        const ang = e => Math.atan2(-(e.lat - selE.lat), (e.lon - selE.lon) * Math.cos(selE.lat * Math.PI / 180));
        const pos = new Map(), place = (arr, rx, ry, stag) => { const o = arr.slice().sort((x, y) => ang(x) - ang(y)), n = o.length, off = n ? ang(o[0]) + stag : 0; o.forEach((e, i) => { const t = off + (i / Math.max(n, 1)) * Math.PI * 2; pos.set(e.id, { x: 50 + rx * Math.cos(t), y: 50 + ry * Math.sin(t) }); }); return o; };
        const hasIn = inner.length > 0, ordIn = place(inner, 21, 22, 0), ordOut = place(outer, hasIn ? 41 : 34, hasIn ? 40 : 34, hasIn ? Math.PI / Math.max(outer.length, 1) : 0);
        const ph = m => { const c = cityPhoto(m.id); return c ? `<img src="${esc(c.p.f)}" alt="" loading="lazy" decoding="async">` : `<b>${E(String(m.title || "").slice(0, 1))}</b>`; };
        const nodeOf = (e, isIn) => { const q = pos.get(e.id), sc = String(mins(e.m)); return `<button class="ig-n ${isIn ? "in" : ""} ${e.nat ? "nat" : ""} ${S.pspoke === e.id ? "sel" : ""}" style="left:${q.x.toFixed(1)}%;top:${q.y.toFixed(1)}%;--x:${q.x.toFixed(1)}%;--y:${q.y.toFixed(1)}%" data-act="pspoke" data-id="${e.id}"><span class="ig-c">${ph(e.m)}</span><span class="ig-l"><b>${E(!isIn && !e.nat && CMx[e.id] ? CMx[e.id][2] : e.label)}</b>${isIn ? `<small>${cityStops([e.m]).length} จุด</small>` : ""}${isIn ? "" : `<small>${e.nat ? "◆ " : ""}จาก ${esc(HB.short)} ${esc(sc)}<br>ห่างเมืองนี้ ${Math.round(km(e, selE))} กม.</small>`}</span></button>`; };
        const nodes = ordIn.map(e => nodeOf(e, true)).join("") + ordOut.map(e => nodeOf(e, false)).join("");
        const ring = (rx, ry) => `<ellipse cx="50" cy="50" rx="${rx}" ry="${ry}" class="ig-ring"/>`;
        const lns = (hasIn ? ring(21, 22) + ring(41, 40) : ring(34, 34)) + ordIn.concat(ordOut).map(e => { const q = pos.get(e.id); return `<line x1="50" y1="50" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}"/>`; }).join("");
        const pg = pages > 1 ? ` <button class="pg" data-act="ipage" data-v="-1" ${S.ipage === 0 ? "disabled" : ""}>‹</button> ${S.ipage + 1}/${pages} <button class="pg" data-act="ipage" data-v="1" ${S.ipage >= pages - 1 ? "disabled" : ""}>›</button>` : "";
        const inLbl = hasIn ? `ในเมือง · ${inner.length} จาก ${ownS.length} แพ็ค · เหมาะเดือน ${esc(MTH[S.month] || "")} ก่อน${pg}` : "", outLbl = `รอบๆ · ${outer.length} จุด`;
        const rl = `<span class="ig-rl">${inLbl}</span><span class="ig-rl o">${outLbl}</span>`;
        const bgs = "";
        const info = `<section class="glass rv ig-wrap"${bgs}><div class="sec-h"><h2>${E(cc[2])} <span class="jpn">${E(cc[1])}</span></h2><button class="chip" data-act="pcity" data-id="${selE.id}">← กลับแผนที่ภูมิภาค</button></div>
          ${narrow ? `<div class="ig-rows"><div class="ig-mid2"><span class="ig-c big">${selM ? ph(selM) : ""}</span><b>${E(cc[2])}</b></div>${hasIn ? `<p class="ig-rl2">${inLbl}</p><div class="bn-row">${ordIn.map(e => nodeOf(e, true)).join("")}</div>` : ""}<p class="ig-rl2">${outLbl}</p><div class="bn-row">${ordOut.map(e => nodeOf(e, false)).join("")}</div></div>` : `<div class="ig">${rl}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lns}</svg><div class="ig-mid"><span class="ig-c big">${selM ? ph(selM) : ""}</span><b>${E(cc[2])}</b><small>${E(cc[1])}</small></div>${nodes}</div>`}
          <p class="mp-note">วงใน = สถานที่ในเมืองนี้ · วงนอก = เมืองและธรรมชาติรอบๆ (ไม่เกิน 90 กม.) · เรียงตามทิศจริงโดยประมาณ · ◆ = ธรรมชาติ/ไฮไลต์ · เวลาเดินทางนับจาก ${esc(HB.short)} (ฮับ) · กม. คือระยะตรงจากเมืองที่เลือก · แตะวงกลมเพื่อดูการ์ด</p>
          ${pm ? `<div class="cards" style="grid-template-columns:minmax(0,560px) !important">${modCard(pm, 0)}</div>` : ""}
          <details class="hlm"><summary>ทุกสถานที่และแพ็คเที่ยวของ ${E(cc[2])}</summary>${cityPanel(S.pcity)}</details></section>`;
        return info;
      }
      const chips = compact ? "" : mapChips(HB.id);
      let html = regionMapCard(HB.id, mapOf(HB.id), ents, "pcity", S.pcity, chips + sel + (compact ? "" : hubPassPanel(HB.id)), "");
      if (compact) { html = html.replace('class="kgrid"', 'class="kgrid kgrid-city"');
        const top = ents.filter(e => e.city && !(S.kfilt === "nat") && libOk(e)).sort((a, b) => b.sc - a.sc || (b.cnt || 0) - (a.cnt || 0));
        const strip = top.length ? `<section class="glass rv bestnow"><div class="sec-h"><h2>เด่นเดือน ${esc(MTH[S.month] || "")}</h2><span class="aside">แตะเมืองเพื่อดูสถานที่รอบๆ</span></div><div class="bn-row">${top.map(e => { const c = cityPhoto(e.id); return `<button class="bn" data-act="pstrip" data-id="${e.id}"><span class="ig-c">${c ? `<img src="${esc(c.p.f)}" alt="" loading="lazy" decoding="async">` : `<b>${E(String(e.label).slice(0, 1))}</b>`}</span><b>${E(e.label.replace(/ \d+$/, ""))}</b><small>${"★".repeat(Math.max(1, Math.min(5, e.sc)))} · ${e.cnt || 0} สถานที่</small></button>`; }).join("")}</div></section>` : "";
        html = strip + html; }
      return html;
    } finally { S.__big = false; S.__home = false; S.__spoke = false; S.__org = null; }
  }
  function hubPassPanel(h) {
    const hb = JPMAP.hubs.find(x => x.id === h) || {}, mods = (HUBDATA[h] || {}).mods || [], used = p => mods.some(m => (m.passes.ok || []).includes(p.id)) ? 0 : 1;
    const usedP = new Set(), pc0 = {}; PLANS.forEach(p => (p.xpass || []).forEach(x => { usedP.add(x); pc0[x] = (pc0[x] || 0) + 1; }));
    const onlyUsed = h === HB.id;
    const all = PASSCAT.filter(p => p.h.includes(h) && p.st === "active" && (!onlyUsed || usedP.has(p.id) || p.id === S.hpass)).sort((a, b) => (h !== "tokyo" ? (pc0[b.id] || 0) - (pc0[a.id] || 0) : 0) || used(a) - used(b) || (a.g === hb.zone ? 0 : 1) - (b.g === hb.zone ? 0 : 1) || (b.ck ? 1 : 0) - (a.ck ? 1 : 0));
    const jr = all.filter(p => p.g === "jr").sort((a, b) => (b.id === "jrp_national") - (a.id === "jrp_national")), loc = all.filter(p => p.g !== "jr"), N = 4;
    const sp = all.find(p => p.id === S.hpass), nm = p => p.n.replace(/\s*[(/].*$/, "").replace(/\s+(1-Day|Digital)\s*/i, " ").replace(/\s+(Sightseeing|Tourist|Tourism)/i, "").trim();
    const hidden = (jr.slice(N).length + loc.slice(N).length), more = !!S.hpmore || (sp && (jr.indexOf(sp) >= N || loc.indexOf(sp) >= N));
    const chip = p => `<button class="chip" style="font-size:12.5px;padding:6px 10px${NOPLAN.has(p.id) ? ";opacity:.6" : ""}" aria-pressed="${!!sp && sp.id === p.id}" data-act="hpass" data-v="${esc(p.id)}" title="${esc(p.n)}${NOPLAN.has(p.id) ? " · ยังจัดแผนอัตโนมัติไม่ได้" : ""}">${E(nm(p))}${NOPLAN.has(p.id) ? " ·ไม่มีแผน" : ""}</button>`;
    const row = (l, L) => L.length ? `<div class="label" style="margin:10px 0 4px;font-size:12px">${l}</div><div class="chips">${(more ? L : L.slice(0, N)).map(chip).join("")}</div>` : "";
    const head = !all.length && onlyUsed ? "" : `<div class="chips"><button class="chip" style="font-size:12.5px;padding:6px 10px" aria-pressed="${!sp && S.hpass !== "none"}" data-act="hpass" data-v="">ทั้งหมด</button>${h !== "tokyo" ? `<button class="chip" style="font-size:12.5px;padding:6px 10px" aria-pressed="${S.hpass === "none"}" data-act="hpass" data-v="none">ไม่ใช้ Pass (ตั๋วเดี่ยว)</button>` : ""}${hidden ? `<button class="chip" style="font-size:12.5px;padding:6px 10px" data-act="hpmore">${more ? "ย่อ ▴" : "อีก " + hidden + " ▾"}</button>` : ""}</div>` + row("JR / Pass ข้ามภูมิภาค", jr) + row("ในพื้นที่ / ในเมือง", loc);
    const cv = sp && HUBDATA[h] && HUBDATA[h].cover && HUBDATA[h].cover[sp.id], nmOf = id => { const m = mods.find(x => x.id === id), L = ((HUBDATA[h].lab || {})[id] || [])[0]; return L || (m ? shortT(m) : id); };
    const ln = (k, v) => v ? `<div style="margin-top:4px"><b>${k}</b> ${esc(v)}</div>` : "";
    let brief = "";
    if (sp) {
      const price = sp.p[0] ? yenF(sp.p[0][1]) + (sp.p[0][0] ? " · " + sp.p[0][0].replace(/\s*[(（].*$/, "").slice(0, 40) : "") : "";
      brief = `<div class="passline" style="margin-top:12px"><b>${E(nm(sp))}</b>${price ? " · " + E(price) : ""}</div>`;
      if (cv) {
        const real = m => m.kind !== "arrival" && m.kind !== "departure", worth = mods.filter(m => real(m) && (m.passes.ok || []).includes(sp.id)).map(m => m.id), fullO = (cv.full || []).filter(id => !worth.includes(id) && mods.some(m => m.id === id && real(m))), part = (cv.partial || []).filter(x => !worth.includes(x.m)).map(x => x.m), away = cv.away || [];
        brief += `<div style="font-size:13px;line-height:1.6;color:var(--ink-2)">${worth.length ? `<div style="margin-top:4px"><b>✓ คุ้มกับ ${worth.length} ที่:</b> ${esc(worth.slice(0, 5).map(nmOf).join(" · "))}${worth.length > 5 ? " +" + (worth.length - 5) : ""}</div>` : ""}<details style="margin-top:6px"><summary style="cursor:pointer;color:var(--muted);font-size:12.5px">ดูรายละเอียดเพิ่ม</summary>${worth.length > 5 ? ln("✓ คุ้มทั้งหมด", worth.map(nmOf).join(" · ")) : ""}${ln("◐ ใช้ได้แต่ไม่คุ้ม", fullO.map(nmOf).join(" · "))}${ln("◔ จ่ายเพิ่มบางช่วง", part.map(nmOf).join(" · "))}${ln("→ ไปไกลได้", away.slice(0, 4).join(" · ") + (away.length > 4 ? " +" + (away.length - 4) : ""))}${!worth.length && !fullO.length && !part.length ? "<div>ไม่ครอบคลุมเมืองในแผนที่นี้</div>" : ""}<div style="margin-top:4px;color:var(--muted);font-size:12px">${cv.confidence === "verified" ? "ตรวจกับหน้าทางการแล้ว" : "ยังไม่ยืนยันกับหน้าทางการ"}</div></details></div>`;
      } else brief += `<div style="font-size:13px;color:var(--muted)">${HUBDATA[h] ? "ยังไม่มีข้อมูลครอบคลุมของ Pass นี้" : "ฐานนี้ยังไม่มีรายการเมือง จึงยังไม่ไฮไลต์เมือง"}</div>`;
    }
    return `<div class="step" style="margin-top:12px">${head}${brief}<div class="actions"><button class="btn sm" data-act="hubpass" data-v="${h}">ดู Pass ของฐานนี้ทั้งหมด</button></div></div>`;
  }
  function hubPreview(h) {
    const hb = JPMAP.hubs.find(x => x.id === h) || {}, C = HUBCFG[h];
    if (!C) {
      const z = JPMAP.zones.find(x => x.id === hb.zone) || {};
      const pad = 3, x0 = Math.max(0, z.x - pad), y0 = Math.max(0, z.y - pad), w = z.w + 2 * pad, hh = z.h + 2 * pad;
      return `<section class="glass rv kmapcard" style="--i:1"><div class="sec-h"><h2>โซนเที่ยวจาก ${esc(hb.n || h)}</h2><span class="aside">กำลังจัดทำแพลน</span></div>
        <div class="kgrid"><div><svg viewBox="${x0} ${y0} ${w} ${hh}" style="width:100%;height:auto;display:block;background:var(--tile);border-radius:14px" role="img" aria-label="โซน ${esc(hb.n || h)}"><defs><clipPath id="jpcl2"><path d="${JPMAP.d}"/></clipPath></defs><path d="${JPMAP.d}" fill="var(--card)" stroke="var(--line)" stroke-width="0.4"/>
          <g clip-path="url(#jpcl2)"><rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="${z.c}" fill-opacity="0.35"/></g><circle cx="${hb.x}" cy="${hb.y}" r="${Math.max(1.2, w / 45)}" fill="var(--card)" stroke="var(--ink)" stroke-width="0.5" stroke-dasharray="1.5 1"/></svg>
          <p class="mp-note">สีคือโซน Pass โดยประมาณ ยังไม่มีรายการเมืองที่ไป-กลับจากฐานนี้</p></div>
        <div class="kside"><p class="meta">แพลนและเมืองของฐาน ${esc(hb.t || h)} กำลังจัดทำ ตอนนี้ดู Pass ที่ใช้ในโซนนี้ได้</p>${hubPassPanel(h)}</div></div></section>`;
    }
    const ents = hubEnts(h), e = ents.find(x => x.id === S.pprev), m = e && e.m;
    const side = m ? `<div class="pcard"><h3>${E(m.title)}</h3><div class="meta">${m.fromUeno && m.fromUeno.minutes ? "ราว " + m.fromUeno.minutes + " นาที จาก " + esc(C.short) : ""}${m.fare && m.fare.singleRT ? " · ตั๋วเดี่ยว ~" + yen(m.fare.singleRT) : ""}</div><p style="margin:0">${E(m.pitch || "")}</p>${m.fromUeno && m.fromUeno.route ? `<p class="meta">${E(m.fromUeno.route)}</p>` : ""}</div>` : `<p class="empty">แตะจุดบนแผนที่เพื่อดูเมืองที่ไป-กลับจาก ${esc(C.short)}</p>`;
    const act = `<div class="actions" style="margin-top:10px"><button class="btn pri" data-act="setbase" data-v="${h}">ใช้ ${esc(C.short)} เป็นฐาน</button></div>`;
    return regionMapCard(h, h === "tokyo" ? KMAPS.kanto : mapOf(h), ents, "pprev", S.pprev, (h === "tokyo" ? "" : mapChips(h)) + side + act + hubPassPanel(h), h === "tokyo" ? " · แสดงเฉพาะเมืองแถว Kanto" : "");
  }
  function hubRegion() { const h = S.hub || HB.id; return h === HB.id ? kanto() : hubPreview(h); }
  function kanto() {
    if (HB.id !== "tokyo") return kansaiMap();
    const M = KMAPS[S.pmap], wide = S.pmap === "wide";
    const on = S.pcat === "all" ? new Set(Object.keys(CITYPOS)) : catCities(S.pcat);
    const kfT = /^t[123]$/.test(S.kfilt || "") ? S.kfilt : null, ent = Object.entries(CITYPOS).filter(([id, c]) => MOD[id] && (wide || inKanto(c)) && (!kfT || timeClass(id) === kfT));
    const lines = ent.map(([id, c]) => `<line x1="${kx(UENO[1], M).toFixed(2)}" y1="${ky(UENO[0], M).toFixed(2)}" x2="${kx(c[2], M).toFixed(2)}" y2="${ky(c[1], M).toFixed(2)}" class="${on.has(id) ? "on" : ""}"/>`).join("");
    const dots = ent.map(([id, c]) => { const side = wide ? (c[4] || c[3]) : c[3], hide = wide && inKanto(c) && !(S.pcat !== "all" && on.has(id));
      return `<button class="kd ${timeClass(id)} ${on.has(id) ? "" : "off"} ${S.pcity === id ? "sel" : ""} ${hide ? "nolbl" : ""}" style="left:${kx(c[2], M).toFixed(2)}%;top:${ky(c[1], M).toFixed(2)}%" data-act="pcity" data-id="${id}" data-ph="city:${id}" aria-label="${esc(MOD[id].title)}"><i></i><span class="kl ${side}">${esc(c[0])}</span></button>`; }).join("");
    const hub = `<div class="kd hub" style="left:${kx(UENO[1], M).toFixed(2)}%;top:${ky(UENO[0], M).toFixed(2)}%"><i></i><span class="kl r">Tokyo${wide ? "" : " · ที่พัก"}</span></div>`;
    const xHas = c => { const ids = xcatPasses(c[0]).map(q => q.id); return PLANS.some(q => q.mode === "zone" && (q.xpass || []).some(x => ids.includes(x))); };
    const catChips = [["all", "ทั้งหมด"], ...CATS.filter(c => PLANS.some(q => q.mode === c[0]) || S.pcat === c[0]).map(c => [c[0], c[1]]), ...XCATS.filter(c => xHas(c) || S.pcat === c[0]), ...HPC].map(([v, l]) => `<button class="chip" aria-pressed="${S.pcat === v}" data-act="pcat" data-v="${v}" title="${esc(passLine(v))}">${esc(l)}</button>`).join("") + (S.pcat !== "all" && passLine(S.pcat) ? `<p class="passline">${E(passLine(S.pcat))}</p>` : "");
    const mapChips = Object.entries(KMAPS).map(([k, v]) => `<button class="chip" aria-pressed="${S.pmap === k}" data-act="pmap" data-v="${k}">${esc(v.label)}</button>`).join("");
    const sel = S.pcity && MOD[S.pcity] ? `<div class="citypanel"><div class="cards">${modCard(MOD[S.pcity], 0)}</div></div>` : `<p class="empty">แตะจุดบนแผนที่เพื่อดูรายละเอียดเมือง แล้วเพิ่มเข้าทริปได้เลย</p>`;
    const latOfMyK = my => Math.atan(Math.sinh(my)) * 180 / Math.PI;
    const RJk = JSON.stringify({ pts: ent.map(([id, c]) => ({ id, a: "pcity", lat: +c[1].toFixed(5), lon: +c[2].toFixed(5), c: timeClass(id), en: c[0], s: S.pcity === id ? 1 : 0, o: on.has(id) ? 1 : 0.3, r: Math.round((typeof cityScore === "function" ? cityScore(MOD[id]) : 0) * 10) })), home: { lat: UENO[0], lon: UENO[1], n: "Tokyo" }, lines: S.pcat === "all" ? [] : ent.filter(([id]) => on.has(id)).map(([id, c]) => [+UENO[0].toFixed(4), +UENO[1].toFixed(4), +c[1].toFixed(4), +c[2].toFixed(4)]), fit: S.pcat !== "all" && !S.__fitOff ? autoFit({ lat: UENO[0], lon: UENO[1] }, ent.filter(([id]) => on.has(id)).map(([id, c]) => ({ lat: c[1], lon: c[2] }))) : [M.lon0, latOfMyK(M.my0), M.lon1, latOfMyK(M.my1)].map(v => +v.toFixed(3)) });
    return `<section class="glass rv kmapcard" style="--i:1"><div class="sec-h"><h2>แผนที่เมืองที่ไปกลับจาก Tokyo</h2><span class="aside">สีบอกเวลาเดินทาง</span></div>
      <div class="kgrid"><div><div class="rmv" data-key="tokyo|k" data-j="${esc(RJk)}" style="aspect-ratio:${M.w}/${M.h}"><div class="rmc"></div><div class="rmfb"><div class="kmap ${wide ? "wide kmapr" : "kmapr"}" style="aspect-ratio:${M.w}/${M.h};--ar:${(M.w / M.h).toFixed(4)}"><img class="kimg" src="${M.img}" alt="" decoding="async" ${MOB() ? 'loading="lazy"' : 'fetchpriority="high"'}><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${dots}${hub}</div></div></div>
        <p class="mp-note">${tx("แผนที่ © OpenFreeMap / OpenStreetMap · ตำแหน่งเมืองเป็นจุดกลางคร่าวๆ · เลื่อน/ซูมได้ (กด Ctrl + เลื่อนเมาส์ หรือใช้สองนิ้ว) · Tohoku, Nagano, Niigata ดูได้ที่ ‘ทั้งภูมิภาค’", "Map © OpenFreeMap / OpenStreetMap · City positions are rough centre points · Pan/zoom (hold Ctrl and scroll, or use two fingers) · Tohoku, Nagano and Niigata are under ‘Whole region’")}</p></div>
      <div class="kside"><div class="step"><span class="label">มุมมองแผนที่</span><div class="chips">${mapChips}</div></div>
        <div class="step" style="margin-top:12px"><span class="label">ดูเมืองที่แพลนหมวดนี้ไป</span><div class="chips">${catChips}</div></div>
        <div class="klegend">${([["t1", "ไม่เกิน 75 นาที"], ["t2", "76–140 นาที"], ["t3", "เกิน 140 นาที"]]).map(([k, t]) => `<button class="kleg" aria-pressed="${kfT === k}" data-act="kfilt" data-v="${k}"><i class="${k}"></i>${t}</button>`).join("")}${kfT ? `<button class="kleg" data-act="kfilt" data-v="">✕ แสดงทั้งหมด</button>` : ""}</div>
        <div class="ksel">${sel}</div></div></div></section>`;
  }
  // ---------- pass guide (catalog researched 2026-10-29; items with a check date were verified against the official page, the rest are flagged)
  const yenF = n => typeof n === "number" ? "¥" + n.toLocaleString("en-US") : "—";
  const cutT = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const thT = t => String(t || "").replace(/Consecutive\s*/gi, "").replace(/(\d+)-day/gi, "$1 วัน").replace(/One-?\s?day/gi, "1 วัน").replace(/pre-?purchase[^,;)]*/gi, "ซื้อล่วงหน้า").replace(/purchase(d)? (at|in) [^,;)]*/gi, "ซื้อในญี่ปุ่น").replace(/from the chosen start date/gi, "").replace(/\(\s*\)/g, "").replace(/\s+/g, " ").trim();
  const pType = p => /^JR/i.test(p.op || "") || p.g === "jr" ? 0 : /subway|metro|bus|tram|streetcar|one-?day|day ?pass|transportation|toei|city|sightseeing/i.test((p.n || "") + " " + (p.op || "")) ? 1 : 2;

  // ---------- home overview map: pass zones + hubs (only Tokyo has plans yet; others show their passes)

  // keep everything the user owns (trip date, budget cap, expenses, checklist, favourites, settings); drop only the keys that point into the old base's plans/places
  const HUB_KEYS = ["planId", "day", "tday", "cday", "dpDay", "dpick", "pcity", "hsel", "hpass", "pcat", "pspoke", "paway", "hcity", "sfocus", "mode", "hub", "pghub"];
  const switchBase = (v, tab, extra, viaBack) => { if (!viaBack) { try { if (navCur) history.replaceState(Object.assign({}, navCur, { y: Math.round(window.scrollY) }), ""); history.pushState({ nt: 1, h: v, tab: tab || "pick", p: (extra || {}).planId || null, d: 0, td: 0 }, "", location.pathname); } catch (e) { } } const o = Object.assign({}, store.get("state") || {}); HUB_KEYS.forEach(k => delete o[k]); store.set("state", Object.assign(o, { base: v, tab: tab || "pick" }, extra || {})); const ov = document.createElement("div"); ov.style.cssText = "position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:rgba(10,10,14,.72);color:#fff;font:600 16px system-ui,sans-serif"; ov.textContent = "กำลังเปลี่ยนฐานเป็น " + HUBCFG[v].short + " …"; document.body.append(ov); setTimeout(() => location.reload(), 60); };
  const CITY_TH = { tokyo: "โตเกียว", osaka: "โอซาก้า", nagoya: "นาโกย่า", fukuoka: "ฟุกุโอกะ", sapporo: "ซัปโปโร", sendai: "เซนได", okinawa: "โอกินาว่า" };
  const hubBar = () => `<div class="hubbar" role="group" aria-label="${esc(tx("เลือกเมืองฐาน", "Choose your base city"))}"><p>${esc(tx("เลือกเมืองฐาน (ที่พักหลัก)", "Choose your base city"))}</p>${Object.keys(HUBCFG).map(k => `<button type="button" data-act="hub" data-v="${k}" aria-pressed="${k === HB.id}">${esc(tx(CITY_TH[k] || HUBCFG[k].short, k[0].toUpperCase() + k.slice(1)))}</button>`).join("")}</div>`;
  document.addEventListener("toggle", e => { const d = e.target; if (d && d.dataset && d.dataset.fold) { S.fo = S.fo || {}; S.fo[d.dataset.fold] = d.open; } }, true);
  function hubMapSec() {
    const sel = S.hub || "", H = JPMAP.hubs.slice().sort((a, b) => (a.id === "okinawa") - (b.id === "okinawa")), Z = JPMAP.zones, cur = H.find(h => h.id === sel), liveH = h => !!HUBCFG[h.id];
    const zc = Object.fromEntries(Z.map(z => [z.id, z.c]));
    const svg = `<svg viewBox="0 0 536 592" role="img" aria-label="แผนที่ญี่ปุ่นแสดงโซน Pass และฐานที่พัก"><defs><clipPath id="jpcl"><path d="${JPMAP.d}"/></clipPath></defs>
      <path d="${JPMAP.d}" fill="var(--card)" stroke="var(--line)" stroke-width="1"/>
      <g clip-path="url(#jpcl)">${Z.map(z => `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="${z.c}" fill-opacity="${cur && cur.zone !== z.id ? 0.12 : 0.3}"/>`).join("")}</g>
      <path d="${JPMAP.d}" fill="none" stroke="var(--line)" stroke-width="1"/>
      ${H.map(h => { const on = h.id === sel, r = h.alt ? 6 : 8.5, left = ["osaka", "nagoya", "hiroshima", "kanazawa"].includes(h.id);
        return `<g data-act="hub" data-v="${h.id}" style="cursor:pointer" role="button" tabindex="0" aria-label="${esc(h.t)}">${MOB() ? `<circle cx="${h.x}" cy="${h.y}" r="22" fill="transparent"/>` : ""}<circle cx="${h.x}" cy="${h.y}" r="${h.id === HB.id ? r + 2 : r}" fill="${h.id === HB.id ? "var(--shu, #e8590c)" : liveH(h) ? "var(--info)" : "var(--card)"}" stroke="${h.id === HB.id ? "#fff" : on ? "var(--ink)" : "#fff"}" stroke-width="${h.id === HB.id ? 3 : on ? 3 : 1.5}" ${liveH(h) ? "" : 'stroke-dasharray="3 2"'}/>
          
          <text x="${h.x + (left ? -r - 4 : r + 4)}" y="${h.y + 4}" text-anchor="${left ? "end" : "start"}" font-size="12" fill="var(--ink)">${esc(h.n)}</text></g>`; }).join("")}</svg>`;
    const zp = id => PASSCAT.filter(p => p.h.includes(id) && p.st === "active");
    const cards = H.map(h => `<button class="hubc" aria-pressed="${h.id === HB.id}" data-act="hub" data-v="${h.id}"><i class="dot" style="background:${zc[h.zone] || "#999"}"></i><span><b>${E(h.t)}</b><small>${h.id === HB.id ? "ฐานที่ใช้อยู่ (แพลนและเมืองอยู่ด้านล่าง)" : liveH(h) ? "พร้อมใช้ · แตะเพื่อเปลี่ยนฐานทันที" : "กำลังจัดทำแพลน · มี Pass " + zp(h.id).length + " รายการ"}</small></span></button>`).join("");
    return sec(`${ic("map", "sm")} เริ่มตรงนี้ · แตะเมืองบนแผนที่เพื่อเลือกฐาน`, "ฐานปัจจุบัน: " + esc(HB.name) + " · สีพื้น = โซน Pass โดยประมาณ", `<div class="hubmap"><div>${svg}</div><div><div class="hubcards">${cards}</div></div></div>
      <p class="sub" style="font-size:12px;color:var(--muted);margin:10px 0 0">วงส้ม = ฐานที่ใช้อยู่ · วงฟ้า = พร้อมใช้ แตะเพื่อเปลี่ยนฐาน · วงประ = กำลังจัดทำ · ขอบเขตสีเป็นการประมาณ ไม่ใช่ขอบเขตทางการของ Pass · ฐานที่พร้อมใช้: ${Object.values(HUBCFG).map(c => c.name).join(" · ")} · ฐานนอก Tokyo ยังไม่มีรูปถ่ายและแผนที่รายวัน</p>`, 1);
  }

  const seasonLine = () => {
    if (S.mall) return "";
    const NEG = /ไม่มี|ร่วงแล้ว|หมดแล้ว|ยังไม่บาน|ไม่ค่อย|นอกฤดู/, K = { sakura: /ซากุระ/, foliage: /ใบไม้เปลี่ยนสี|ใบไม้แดง|ใบแปะก๋วย|เมเปิล|ใบไม้ร่วง/, flower: /ดอกไม้|ดอกบ๊วย|ดอกท้อ|ฟูจิ|วิสทีเรีย|ลาเวนเดอร์|ทิวลิป|ไฮเดรนเยีย|อาจิไซ|ทานตะวัน|ไอริส|เนโมฟิลา|ดอกพลัม|ดอกพีช|บ๊วย/, snow: /หิมะ|น้ำแข็ง|สกี|juhyo/i }, found = { sakura: [], foliage: [], flower: [], snow: [] };
    MODS.forEach(m => { if (m.kind === "arrival" || m.kind === "departure") return; const e = m.months && m.months[S.month]; if (!e || (e.score || 0) < 4) return; const n = String(e.note || ""); if (NEG.test(n.split(/[;·]/)[0] || n)) return;
      Object.keys(K).forEach(k => { const okM = k === "sakura" ? SEAS_TH.sakura : k === "snow" ? SEAS_TH.snow : k === "foliage" ? ["sep", "oct", "nov", "dec"] : null; if (okM && !okM.includes(S.month)) return; if (K[k].test(n) && found[k].length < 3) { const nm = (((HUBDATA[HB.id] || {}).lab || {})[m.id] || [])[0] || shortT(m).split(/[:：(（]/)[0].trim(); if (nm && !found[k].includes(nm)) found[k].push(nm); } }); });
    const L = [["sakura", "ซากุระ"], ["foliage", "ใบไม้เปลี่ยนสี"], ["flower", "ดอกไม้"], ["snow", "หิมะ/น้ำแข็ง"]].filter(([k]) => found[k].length).map(([k, t]) => `<b>${t}</b> ${found[k].map(E).join(" · ")}`);
    const noS = SEAS_TH.sakura.includes(S.month) ? "" : " · ไม่ใช่ช่วงซากุระ (บานราว มี.ค.–พ.ค.)";
    return `<p class="sub" style="margin:8px 0 0">${L.length ? "ที่ตามฤดูกาลเดือน " + esc(MTH[S.month]) + ": " + L.join(" | ") : "เดือน " + esc(MTH[S.month]) + ": ไม่มีไฮไลต์ซากุระ/ใบไม้เปลี่ยนสี/ดอกไม้เด่นในที่เที่ยวของฐานนี้"}${noS}</p>`; };
  const NOPLAN = new Set({"osaka": ["kobe_tourism_smart_passport", "osaka_enjoy_eco_card"], "sendai": ["R2-TOH-04", "R2-TOH-03"], "nagoya": ["chugoku_hiroden_boat_tram_1day", "R2-HKD-02", "hakone-freepass", "nagoya_subway_bus_1day", "r2_keisei_skyliner_tokyo_subway_combo", "r2_tobu_furatto_ryomo_free_pass", "nohi_bus_takayama_shirakawago", "nikko-pass-all-area"], "fukuoka": ["fukuoka-tourist-city-pass", "nishitetsu-fukuoka-city-tabito-24h-pass", "kyushu_sunq_pass", "kyushu_nagasaki_bus_1day_pass"], "sapporo": ["R2-HKD-07", "R2-HKD-08", "R2-HKD-02", "R2-HKD-01"]}[HB.id] || []);
  const PFILL = {};
  const TFILL = {};
  function passFill() {
    if (HB.id === "tokyo" || !String(S.pcat).startsWith("p:") || S.pcat === "p:none") return;
    const pid = S.pcat.slice(2), L = Math.max(LEN_MIN, Math.min(LEN_MAX, S.len || 6)), mo = S.month, key = [HB.id, pid, mo, L].join("|");
    if (PFILL[key] || NOPLAN.has(pid)) return; PFILL[key] = 1;
    const ndf = p => p.nDays || (p.days || []).length, mset = p => new Set((p.days || []).map(d => d.mod).filter(m => m && MOD[m] && MOD[m].kind !== "arrival" && MOD[m].kind !== "departure"));
    const jc = (A, B) => { if (!A.size || !B.size) return 0; let i = 0; A.forEach(x => { if (B.has(x)) i++; }); return i / (A.size + B.size - i); };
    const mine = PLANS.filter(p => (p.xpass || []).includes(pid) && (p.months ? p.months.includes(mo) : true) && Math.abs(ndf(p) - L) <= 1);
    if (mine.length >= 4) return;
    const have = mine.map(mset), sets = [[], ["food"], ["culture"], ["nature"], ["onsen"], ["photo"], ["chill"], ["shop"]]; let added = 0;
    for (const th of sets) { if (mine.length + added >= 4) break;
      let r; try { r = PlanEngine.generate({ hub: HB.id, month: mo, days: L, themes: th, mustInclude: mustSees(L, mo), passStrategy: "select", passes: [pid], maxPasses: 1, pace: "normal", maxOneWayMin: 150 }, apData()); } catch (e) { continue; }
      if (!r || !r.ok || !r.passes.some(x => x.id === pid)) continue;
      const ids = new Set(r.days.map(d => d.mod).filter(m => m && MOD[m] && MOD[m].kind !== "arrival" && MOD[m].kind !== "departure"));
      if (have.some(h => jc(h, ids) >= 0.6)) continue;
      const np = apToPlan(r); np.id = [HB.id, "pf", pid, mo, L, added].join("-"); np.mode = HB.id; np.gen = true; np.auto = false; np.hub = HB.id; np.months = [mo]; np.xpass = [pid];
      PLANS.push(np); have.push(ids); added++; }
  }
  const THEME_MON = { sakura: ["mar", "apr", "may"], foliage: ["sep", "oct", "nov", "dec"], snow: ["dec", "jan", "feb", "mar"] };
  const themeOkNow = t => S.mall || !THEME_MON[t] || THEME_MON[t].includes(S.month);
  const THX = { open: false }; // multi-style picker: one button that shows the chosen styles, tap to open a tick list (build-your-own page, and the phone filter row on the plans page)
  const themeBtn = () => { const on = (S.themes || []).filter(t => TH[t]); return `<div class="msel"><span>${E(tx("แนวที่ชอบ", "Style"))}</span><button class="msel-btn" data-act="thx" aria-expanded="${THX.open}">${E(on.length ? on.map(t => TH[t]).join(" + ") : tx("ทุกแนว", "All styles"))}</button></div>`; };
  const themePanel = () => THX.open ? `<div class="thx-pan"><p class="sub" style="margin:0 0 8px">${E(tx("เลือกได้หลายแนว แสดงแพลนที่ตรงอย่างน้อยหนึ่งแนว", "Pick one or more: plans matching any of them are shown"))}</p><div class="chips"><button class="chip" aria-pressed="${!S.themes.length}" data-act="themeall">${E(tx("ทุกแนว", "All styles"))}</button>${THEMES.filter(([v]) => themeOkNow(v)).map(([v, l]) => `<button class="chip" aria-pressed="${S.themes.includes(v)}" data-act="themes" data-v="${esc(v)}">${E(l)}</button>`).join("")}</div><div class="actions" style="margin-top:8px"><button class="btn sm pri" data-act="thx">${E(tx("เสร็จ", "Done"))}</button></div></div>` : "";
  // saved plans (♥): {h: base city, id, t: title when saved} in S.fav, kept in jp:state (this device; synced when signed in). A plan of another base opens after switching base.
  const isFav = id => (S.fav || []).some(f => f && f.h === HB.id && f.id === id);
  const favStrip = () => { const F = (S.fav || []).filter(f => f && f.h && f.id && (f.h !== HB.id || PLANS.some(x => x.id === f.id))); if (!F.length) return "";
    return `<section class="glass" style="padding:12px 16px;margin:0 0 12px"><b>♥ ${E(tx("แผนที่บันทึกไว้", "Saved plans"))} (${F.length})</b><div class="chips" style="margin-top:8px">${F.map(f => { const p = f.h === HB.id ? PLANS.find(x => x.id === f.id) : null, nm = String(p ? planTitle(p) : f.t || f.id); return `<button class="chip" data-act="favgo" data-v="${esc(f.h + ":" + f.id)}">${f.h !== HB.id ? E(((HUBCFG[f.h] || {}).short || f.h) + " · ") : ""}${E(nm.length > 46 ? nm.slice(0, 45) + "…" : nm)}</button>`; }).join("")}</div></section>`; };
  function vPick() {
    PLANS.forEach((x, i) => { if (x && x.gen && x._orig) { PLANS[i] = x._orig; } }); // rank and filter on the stored plans, so the list does not reshuffle after a plan was opened (cards still show the rebuilt length via adaptFor)
    if (!S.mall && (S.themes || []).some(t => !themeOkNow(t))) { S.themes = S.themes.filter(themeOkNow); save(); }
    passFill();
    const chips = (arr, key, multi) => arr.map(([v, l]) => { const on = multi ? S[key].includes(v) : S[key] === v;
      return `<button class="chip" aria-pressed="${on}" data-act="${key}" data-v="${esc(v)}">${esc(l)}</button>`; }).join("");
    const selBox = (id, label, opts, cur) => `<label class="msel"><span>${E(label)}</span><select data-msel="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${E(l)}</option>`).join("")}</select></label>`;
    const mfilter = `<div class="mfilter">${selBox("month", tx("เดือนที่ไป", "Month"), MONTHS.map(([v, l]) => [v, l]).concat([["all", tx("ทุกเดือน", "All months")]]), S.mall ? "all" : S.month)}${themeBtn()}${selBox("len", tx("จำนวนวัน", "Days"), Array.from({ length: LEN_MAX - LEN_MIN + 1 }, (_, i) => [LEN_MIN + i, (LEN_MIN + i) + " " + tx("วัน", "days")]), S.len || 6)}${THX.open ? `<div style="grid-column:1/-1">${themePanel()}</div>` : ""}</div>`;
    const LIM = 5;
    let lenFBv; const lenFB = () => { if (lenFBv === undefined) { const L = S.len || 6; lenFBv = L > 10 && PLANS.filter(p => nd(p) && Math.abs(nd(p) - L) <= 1 && planVisible(p)).length < 4; } return lenFBv; };
    const lenOk = p => p._dup ? false : !nd(p) || (p.gen ? Math.abs(nd(p) - (S.len || 6)) <= 1 : nd(p) === (S.len || 6)) || (p.gen && (S.len || 6) > 10 && nd(p) >= 7 && nd(p) >= (S.len || 6) - 4 && lenFB());
    let gn = 0; const grp = (title, sub, list, i) => { if (!list.length) return ""; S.pexp = S.pexp || {}; S.pgo = S.pgo || {}; const gfirst = gn++ === 0; if (MOB() && !gfirst && !S.pgo[title] && !S.pexp[title]) return `<section class="pgrp rv" style="--i:${i}"><div class="listhead"><h2>${title}</h2><span>${list.length} ${tx("แพลน", list.length === 1 ? "plan" : "plans")}</span></div><div class="actions" style="margin-top:8px"><button class="btn" data-act="pgo" data-v="${esc(title)}">${tx("ดู " + list.length + " แพลน", "Show " + list.length + " plans")}</button></div></section>`; const open = !!S.pexp[title] || list.length <= LIM, shown = open ? list : list.slice(0, LIM);
      return `<section class="pgrp rv" style="--i:${i}"><div class="listhead"><h2>${title}</h2><span>${sub} · ${list.length} ${tx("แพลน", list.length === 1 ? "plan" : "plans")} · ${tx("5 อันดับแรก = น่าไปที่สุดในหมวดนี้", "Top 5 = best matches in this group")}</span></div><div class="cards">${shown.map((p, k) => card(p, score(p), k + 3, k < 5 ? k + 1 : 0)).join("")}</div>${list.length > LIM ? `<div class="actions" style="margin-top:12px"><button class="btn" data-act="pmore" data-v="${esc(title)}">${open ? "แสดงน้อยลง" : "ดูเพิ่มอีก " + (list.length - LIM) + " แพลน"}</button></div>` : ""}</section>`; };
    const planFit = p => { const ids = p.days.map(d => d.mod).filter(id => id && MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure"); const sc = ids.map(id => mscore(MOD[id], S.month)).filter(x => x > 0); return sc.length ? sc.reduce((a, x) => a + x, 0) / sc.length : (ids.length ? 3 : 0); }, planVisible = p => p.hideAI ? false : ((S.themes || []).includes("chill") && planMaxMin(p) > EASY_MIN) ? false : (p.tf && !S.themes.length) ? false : S.mall ? true : p.months ? p.months.includes(S.month) : planFit(p) >= 3;
    if (S.themes.length) { const L = Math.max(LEN_MIN, Math.min(LEN_MAX, S.len || 6)), tk = [HB.id, S.month, L, S.themes.slice().sort().join("+")].join("|");
      if (!TFILL[tk]) { TFILL[tk] = 1;
        const mine = PLANS.filter(p => planVisible(p) && lenOk(p) && score(p) > 0), WANT = 6;
        if (mine.length < WANT) {
          const ms = p => new Set((p.days || []).map(d => d.mod).filter(m => m && MOD[m] && MOD[m].kind !== "arrival" && MOD[m].kind !== "departure")), jc = (A, B) => { if (!A.size || !B.size) return 0; let i = 0; A.forEach(x => { if (B.has(x)) i++; }); return i / (A.size + B.size - i); };
          const have = mine.map(ms), tsets = [S.themes.slice()].concat(S.themes.length > 1 ? S.themes.map(t => [t]) : []); let added = 0;
          const tiers = HB.id === "tokyo" ? [60, 120, 200] : [45, 100, 150];
          for (const tier of tiers) for (const th of tsets) { if (mine.length + added >= WANT) break;
            let r; try { r = PlanEngine.generate({ hub: HB.id, month: S.month, days: L, themes: th, mustInclude: mustSees(L, S.month), passStrategy: "auto", maxPasses: L > 7 ? Math.min(3, Math.ceil(L / 5)) : 2, pace: "normal", maxOneWayMin: tier }, apData()); } catch (e) { continue; }
            if (!r || !r.ok) continue;
            const ids = ms({ days: r.days }); if (have.some(h => jc(h, ids) >= 0.6)) continue;
            const np = apToPlan(r); np.id = [HB.id, "tf", tk.replace(/[^a-z0-9]+/gi, "_"), added].join("-"); np.mode = HB.id === "tokyo" ? "city" : HB.id; np.gen = true; np.auto = false; np.hub = HB.id; np.months = [S.month]; np.themes = S.themes.slice(); np.tf = 1;
            if (HB.id === "tokyo") np.mode = (np.xpass || []).includes("jre_eastpass_new") ? "east" : (np.xpass || []).length ? "wide" : "city";
            PLANS.push(np); have.push(ids); added++; } } } }
    const modSet = p => new Set((p.days || []).map(d => d.mod).filter(m => m && !/^(arrival|departure)$|arrival$|departure$/.test(m)));
    const jac = (A, B) => { if (!A.size || !B.size) return 0; let i = 0; A.forEach(x => { if (B.has(x)) i++; }); return i / (A.size + B.size - i); };
    const diverse = arr => { if (arr.length < 3) return arr; const sets = new Map(arr.map(p => [p, modSet(p)])), out = [], rest = arr.slice();
      while (out.length < LIM && rest.length) { let k = rest.findIndex(p => out.every(o => jac(sets.get(p), sets.get(o)) < 0.5)); if (k < 0) k = 0; out.push(rest.splice(k, 1)[0]); }
      return out.concat(rest); };
    const byScore = arr => diverse(arr.filter(p => !p.car).filter(planVisible).filter(p => !S.themes.length || score(p) > 0).sort((a, b) => (S.month === "apr" ? aprS(b) - aprS(a) : 0) || score(b) - score(a) || planScoreTop(b) - planScoreTop(a)));
    const xsel = String(S.pcat).startsWith("x:"), xids = xsel ? xcatPasses(S.pcat).map(p => p.id) : [];
    const xgroup = xsel ? grp(esc((XCATS.find(c => c[0] === S.pcat) || [])[1] || "Pass"), esc(passLine(S.pcat)), byScore(PLANS.filter(p => p.mode === "zone" && (p.xpass || []).some(x => xids.includes(x)))), 2) : "";
    const hsel = String(S.pcat).startsWith("p:");
    const hubCat = HB.id !== "tokyo";
    const pcn = id => { const q = PASSCAT.find(x => x.id === id); return q ? q.n.replace(/\s*\(.*$/, "") : id; };
    const catHint = key => { const cc = {}; PLANS.filter(p => planCat(p) === key).forEach(p => (p.xpass || []).forEach(x => { cc[x] = (cc[x] || 0) + 1; }));
      const t = Object.keys(cc).sort((a, b) => cc[b] - cc[a]).slice(0, 2).map(id => { const q = PASSCAT.find(x => x.id === id), v = q && (q.p || []).map(r => r[1]).filter(x => typeof x === "number"); return q ? pcn(id) + (v && v.length ? " ¥" + Math.min(...v).toLocaleString("en-US") : "") : ""; }).filter(Boolean);
      return t.length ? tx(" · ตั๋วเหมาที่ช่วยประหยัด: ", " · Passes that save money: ") + t.join(", ") : ""; };
    let hubSecs = [];
    if (hubCat) hubSecs = [
      { k: "h:city", t: tx("เที่ยวในเมือง · ย่านใกล้ ", "In the city · near ") + HB.short, sb: tx("เดินทางสั้นๆ ไม่ต้องซื้อตั๋วพิเศษ แตะบัตร IC ก็พอ", "Short trips, no special ticket needed: just tap an IC card") },
      { k: "h:near", t: tx("ไปกลับวันเดียว · นอนที่เดิมทุกคืน", "Day trips · sleep in the same place every night"), sb: tx("ขึ้นรถไฟไปเมืองใกล้ๆ ไม่เกิน ~1.5 ชม. แล้วกลับมานอนที่เดิม", "Short trips to nearby towns (about 1.5 h at most), back to the same base each night") + catHint("h:near") },
      ...(() => { const HC = { osaka: [34.6659, 135.5013], sendai: [38.2601, 140.8824], nagoya: [35.1709, 136.8815], fukuoka: [33.5902, 130.4207], sapporo: [43.0687, 141.3508], okinawa: [26.2124, 127.6792] }[HB.id], POS = (HUBDATA[HB.id] || {}).pos || {}, TH = { N: "เหนือ", E: "ตะวันออก", S: "ใต้", W: "ตะวันตก" };
        const dirOf = id => { const q = POS[id]; if (!q || !HC) return ""; const dy = q[0] - HC[0], dx = (q[1] - HC[1]) * Math.cos(HC[0] * Math.PI / 180); return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "E" : "W") : (dy > 0 ? "N" : "S"); };
        const planDir = p => { if (p._dir !== undefined) return p._dir; const c = {}; (p.days || []).map(d => d.mod).filter(id => id && MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure" && catOf(MOD[id]) === "far").forEach(id => { const d = dirOf(id); if (d) c[d] = (c[d] || 0) + 1; }); return p._dir = Object.keys(c).sort((a, b) => c[b] - c[a])[0] || "W"; };
        const far = PLANS.filter(p => planCat(p) === "h:far"), cnt = {}; far.forEach(p => { cnt[planDir(p)] = (cnt[planDir(p)] || 0) + 1; });
        const dest = d => { const f = {}; far.filter(p => planDir(p) === d).forEach(p => new Set((p.days || []).map(x => x.mod)).forEach(id => { if (id && MOD[id] && catOf(MOD[id]) === "far" && dirOf(id) === d) f[id] = (f[id] || 0) + 1; })); return Object.keys(f).sort((a, b) => f[b] - f[a]).slice(0, 4).map(id => (((HUBDATA[HB.id].lab || {})[id] || [])[0]) || shortT(MOD[id]).split(/[:：(（]/)[0].trim()); };
        return Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).map(d => ({ k: "h:far:" + d, t: tx("ไปไกล · ทางทิศ" + TH[d] + "ของ ", "Farther · to the " + ({ N: "north", E: "east", S: "south", W: "west" })[d] + " of ") + HB.short, sb: tx("ปลายทางยอดนิยม: ", "Popular destinations: ") + dest(d).join(" · ") + catHint("h:far") })); })()
    ].map(c => ({ ...c, f: p => (c.k.startsWith("h:far:") ? planCat(p) === "h:far" && p._dir === c.k.slice(6) : planCat(p) === c.k) && (!hsel || hpcMatch(p, S.pcat)) }));
    const planKeys = p => { if (p._ck) return p._ck; if (p.cat) return p._ck = new Set(p.cat); const ids = (p.days || []).map(d => d.mod).filter(id => id && MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure"), n = Math.max(1, ids.length), K = new Set(),
        sh = (ts) => ids.filter(id => (MOD[id].themes || []).some(t => ts.includes(t))).length / n, isCity = id => MOD[id].kind === "city" || cmin(MOD[id]) <= 45, far = ids.some(id => cmin(MOD[id]) > 90 || MOD[id].overnight) || ((p.base || []).length > 1);
      if (ids.length && ids.every(isCity)) K.add("city"); else if (!far) K.add("near"); else K.add("far");
      const CUL = /วัด|ปราสาท|ศาล|เมืองเก่า|มรดกโลก|temple|shrine|castle|[寺神社城]/i, cul = ids.filter(id => (MOD[id].themes || []).includes("culture") || CUL.test((MOD[id].title || "") + (MOD[id].jp || ""))).length / n; if (cul >= 0.4) K.add("culture"); if (sh(["nature", "park"]) >= 0.6 && cul < 0.4) K.add("nature"); if (sh(["onsen"]) >= 0.25) K.add("onsen");
      return p._ck = K; };
    const topPop = (() => { try { return new Set(byScore(PLANS.filter(p => lenOk(p))).slice(0, 6).map(p => p.id)); } catch (e) { return new Set(); } })();
    const destOf = f => { const c = {}; PLANS.filter(f).forEach(p => new Set((p.days || []).map(x => x.mod)).forEach(id => { if (id && MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure" && !(MOD[id].kind === "city")) c[id] = (c[id] || 0) + 1; })); return Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 4).map(id => (((HUBDATA[HB.id] || {}).lab || {})[id] || [])[0] || shortT(MOD[id]).split(/[:：(（]/)[0].trim()).join(" · "); };
    const NC = [
      { k: "pop", t: tx("แพลนยอดนิยม · เริ่มจากตรงนี้", "Popular plans · start here"), sb: tx("เหมาะกับเดือนและจำนวนวันที่เลือก คะแนนสูงสุดของ ", "Best fit for your month and trip length, top scores for ") + HB.short, f: p => topPop.has(p.id) },
      { k: "city", t: tx("เที่ยวในเมือง · ย่านใกล้ ", "In the city · near ") + HB.short, sb: tx("ไม่ออกนอกเมือง ใช้บัตร IC ใบเดียวพอ", "Stay in town; one IC card is enough"), f: p => planKeys(p).has("city") },
      { k: "near", t: tx("ไปกลับวันเดียว · เมืองใกล้ๆ", "Day trips · nearby towns"), sb: tx("ขึ้นรถไฟไม่เกิน ~1.5 ชม. แล้วกลับมานอนที่เดิม", "Up to ~1.5 h each way, back to the same base each night"), f: p => planKeys(p).has("near") },
      { k: "culture", t: tx("วัด ปราสาท เมืองเก่า", "Temples, castles, old towns"), sb: tx("ประวัติศาสตร์และวัฒนธรรมเป็นหลัก", "Mainly history and culture"), f: p => planKeys(p).has("culture") },
      { k: "nature", t: tx("ธรรมชาติ วิว และฤดูกาล", "Nature, views and seasons"), sb: tx("ภูเขา ทะเล สวน ซากุระ ใบไม้เปลี่ยนสี หิมะ", "Mountains, sea, gardens, cherry blossoms, autumn leaves, snow"), f: p => planKeys(p).has("nature") },
      { k: "onsen", t: tx("ออนเซ็นและพักผ่อน", "Onsen and relaxing"), sb: tx("แช่น้ำแร่ เดินช้าๆ", "Hot-spring soaks, slow walks"), f: p => planKeys(p).has("onsen") },
      { k: "far", t: tx("ไปไกลและค้างคืนเมืองอื่น", "Far away and overnight elsewhere"), sb: tx("ทริปที่ย้ายที่พักหรือไปเมืองไกลกว่า 1.5 ชม.", "Trips that move base or go more than 1.5 h away"), f: p => planKeys(p).has("far") }
    ].map(c => ({ ...c, f2: p => c.f(p) && (!hsel || hpcMatch(p, S.pcat)), dst: c.k === "pop" || c.k === "city" ? "" : destOf(p => c.f(p) && lenOk(p)) }));
    const useNew = HB.id !== "tokyo" || S.pcat === "all" || String(S.pcat).startsWith("p:");
    const groups = xgroup || (useNew ? (() => { const seenP = new Set(), seenS = new Set(); return NC.map((c, i) => { let L = byScore(PLANS.filter(p => c.f2(p) && lenOk(p) && !seenP.has(p.id))).filter(p => { const sg = (p.days || []).map(d => d.mod).join(","); if (seenS.has(sg)) return false; return true; }); if (c.k === "pop") L = L.slice(0, 6); L.forEach(p => { seenP.add(p.id); seenS.add((p.days || []).map(d => d.mod).join(",")); }); return grp(esc(c.t), esc(c.sb + (c.dst ? tx(" · ปลายทางเด่น: ", " · Highlights: ") + c.dst : "")), L, i + 2) + (c.k === "near" ? "<!--CARGRP-->" : ""); }).join(""); })() : (hubCat ? hubSecs.map((c, i) => grp(esc(c.t), esc(c.sb), byScore(PLANS.filter(p => c.f(p) && lenOk(p))), i + 2)).join("") : CATS.filter(c => S.pcat === "all" || S.pcat === c[0]).map((c, i) => grp(esc(c[1]), esc(c[2]), byScore(PLANS.filter(p => p.mode === c[0] && lenOk(p))), i + 2)).join("")));
    const carAll = PLANS.filter(p => p.car), carMo = carAll.filter(p => S.mall || !p.months || p.months.includes(S.month)), carPool = carMo.length ? carMo : carAll, carL = Math.max(4, S.len || 6), carShort = (S.len || 6) < 4, carD = p => Math.abs(nd(p) - carL), carDmin = carPool.length ? Math.min(...carPool.map(carD)) : 0, carList = carPool.filter(p => carD(p) === carDmin).sort((x, y) => nd(x) - nd(y));
    const cq = S.cq || {}, cqOn = !!(cq.days || cq.style || cq.apt || cq.mix), carApts = [...new Set(carAll.map(p => p.carPlan && p.carPlan.airport).filter(Boolean))];
    const carFilt = cqOn ? carList.filter(p => (!cq.days || nd(p) === +cq.days) && (!cq.style || (p.carPlan || {}).style === cq.style) && (!cq.apt || (p.carPlan || {}).airport === cq.apt) && (!cq.mix || (cq.mix === "1") === !!(p.carPlan || {}).mix)) : carList;
    const carGroup = carList.length ? grp(tx("🚗 แผนขับรถ · รับ-คืนรถที่สนามบิน", "🚗 Self-drive plans · pick up and return at the airport"), (carShort ? tx("แผนขับรถเริ่มที่ 4 วัน ", "Self-drive plans start at 4 days. ") : "") + (carDmin ? tx("ไม่มีแผนขับรถ " + carL + " วันที่เหมาะกับเดือนนี้ (ลองกด “ทุกเดือน”) แสดงแผนที่ใกล้เคียงที่สุด (" + nd(carList[0]) + " วัน) ", "No " + carL + "-day self-drive plan fits this month (try “All months”), showing the closest (" + nd(carList[0]) + " days). ") : "") + tx("ขับต่อเนื่องหลายวัน เที่ยวนอกเมืองใหญ่ ไม่ต้องขับกลางเมือง", "Several days on the road outside the big city, no downtown driving"), carList, 1) : "";
    const legacy = PLANS.filter(p => p.legacy);
    return `<div class="hero glass rv${S.how ? " how-on" : ""}" style="--i:0"><div class="hero-in"><span class="hero-kanji" aria-hidden="true">${HB.kanji}</span>
        <span class="eyebrow">Japan trip planner</span>
        <h1><span class="jp">${HB.jp}</span>เลือกทริปญี่ปุ่นแบบที่ใช่</h1>${howBtn()}
        <p>เริ่มจากฐาน ${HB.short} เลือกเดือนที่จะไป ระบบเรียงที่เที่ยวและแพลนตามฤดู ดูเมืองบนแผนที่ หรือเลือกแพลนสำเร็จรูปตามวิธีเดินทาง ทุกแพลนปรับจำนวนวันได้ ${LEN_MIN}–${LEN_MAX} วัน (ตัดวันหรือเติมวันเสริมให้อัตโนมัติ)</p><p style="font-size:13px;opacity:.8">หรือเลือกเอง: ① แตะเมืองบนแผนที่ (เปลี่ยนฐานทันที) ② เลือกเดือนและแนวที่ชอบ ③ เลือกแพลนด้านล่าง</p></div></div>
      ${MOB() ? hubBar() + mfilter : ""}
      ${hubMapSec()}
      ${MOB() ? `<details class="fold glass mapfold" data-fold="rmap" ${(S.fo || {}).rmap ? "open" : ""}><summary><b>🗺️ ${esc(tx("แผนที่เมืองที่ไปจาก " + HB.short, "Map of places you can reach from " + HB.short))}</b></summary>${hubRegion()}</details>` : hubRegion()}
      <section class="glass rv" style="--i:2${MOB() ? ";display:none" : ""}"><div class="pick">
        <div class="step"><span class="label"><i>1</i>เดือนที่ไป</span><div class="chips">${chips(MONTHS, "month", false).replace(/aria-pressed="true"/, S.mall ? 'aria-pressed="false"' : 'aria-pressed="true"')}<button class="chip" aria-pressed="${!!S.mall}" data-act="mall">ทุกเดือน</button></div>${seasonLine()}${["jan", "feb", "mar", "apr"].includes(S.month) ? "" : `<p class="mp-note" style="margin:8px 0 0">ข้อมูลเดือน ${esc(MTH[S.month])} เป็นข้อมูลเบื้องต้นจากความรู้ทั่วไปเรื่องฤดูกาล ยังไม่ได้ตรวจกับแหล่งทางการทุกจุด วันงานและช่วงดอกไม้ใบไม้เปลี่ยนสีเป็น "ราวช่วง" ตรวจก่อนไป`}</div>
        <div class="step"><span class="label"><i>2</i>แนวที่ชอบ (เลือกได้หลายแบบ)</span><div class="chips"><button class="chip" aria-pressed="${!S.themes.length}" data-act="themeall">เลือกทั้งหมด</button>${chips(THEMES.filter(([v]) => themeOkNow(v)), "themes", true)}</div></div>
        <div class="step"><span class="label"><i>3</i>จำนวนวัน</span><div class="chips">${lenCtl()}</div></div>
      </div></section>
      ${(() => { const vis = PLANS.filter(p => planVisible(p) && lenOk(p) && (!S.themes.length || score(p) > 0) && (!String(S.pcat).startsWith("p:") || hpcMatch(p, S.pcat)) && (HB.id !== "tokyo" || (xsel ? p.mode === "zone" && (p.xpass || []).some(x => xids.includes(x)) : S.pcat === "all" || p.mode === S.pcat))).length; const pnote = String(S.pcat).startsWith("p:") && S.pcat !== "p:none" && vis === 0 ? `<p class="ap-warn" style="margin:4px 2px 10px">${NOPLAN.has(S.pcat.slice(2)) ? "Pass นี้ยังจัดแผนอัตโนมัติไม่ได้ (ไม่ครอบคลุมสถานที่ในฐานนี้หรือยังไม่มีราคาในระบบ) ดูรายละเอียด Pass ด้านล่างได้" : "ไม่มีแผนที่ใช้ Pass นี้ในเดือน/จำนวนวันที่เลือก ลองเปลี่ยนเดือนหรือจำนวนวัน"}</p>` : ""; if (MOB()) return pnote + `<p class="sub" style="margin:2px 2px 8px;font-size:13px;color:var(--ink-2)">${tx("พบ", "Found")} <b>${vis}</b> ${tx("แพลน", "plans")} · ${S.mall ? tx("ทุกเดือน", "all months") : esc(MTH[S.month])} · ${Math.max(3, (S.len || 6) - 1) + "–" + ((S.len || 6) + 1)} ${tx("วัน", "days")}${S.themes.length > 1 ? " · " + tx("ตรงอย่างน้อย 1 แนวที่เลือก", "matching any of your styles") : ""}</p>`; return pnote + `<p class="sub" style="margin:4px 2px 10px;font-size:13px;color:var(--ink-2)">แสดง <b>${vis}</b> แพลน (${S.mall ? "ทุกเดือน" : "เดือน " + esc(MTH[S.month])} · ยาว ${Math.max(3, (S.len || 6) - 1) + "–" + ((S.len || 6) + 1) + " วัน" + (lenFB() ? " + แผนที่สั้นกว่าเล็กน้อย ปรับให้พอดีเมื่อเปิดแผน" : "")}) ${S.themes.length > 1 ? "ที่ตรงอย่างน้อย 1 แนวที่เลือก " : ""}จากแผนทั้งหมด ${PLANS.length} แผน (ยาว 3–15 วัน ทุกเดือน) · เปลี่ยนจำนวนวันด้านบนเพื่อดูแผนช่วงอื่น แต่ละหมวดแสดง 5 แผนแรก กด “ดูเพิ่ม” เพื่อดูที่เหลือ</p>`; })()}
      ${(groups && groups.includes("<!--CARGRP-->") ? groups.replace("<!--CARGRP-->", carGroup) : carGroup + groups) || (String(S.pcat).startsWith("x:") ? `<p class="empty">ยังไม่มีแพลนสำเร็จรูปสำหรับ Pass นี้ — แตะเมืองบนแผนที่เพื่อเพิ่มเข้าทริป หรือดูรายละเอียดที่แท็บ "ข้อมูล"</p>` : `<p class="empty">ไม่มีแพลนที่ตรงเงื่อนไขนี้ ลองเลือกแนวอื่น หรือกดปุ่มด้านล่าง</p><div class="actions"><button class="btn" data-act="themeall">เลือกทุกแนว</button><button class="btn" data-act="mall">ดูทุกเดือน</button></div>`)}
      <div class="actions"><button class="btn" data-act="tab" data-tab="cmp">เทียบทุกแพลน</button></div>`;
  }

  // ---------- route map + walking legs (drawn from stop coordinates, no tiles)
  const pg = s => { if (typeof s !== "string") return null; const m = s.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/); if (!m) return null; const a = +m[1], b = +m[2]; return (Math.abs(a) <= 90 && Math.abs(b) <= 180) ? [a, b] : null; };
  const hav = (a, b) => { const R = 6371, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const fmtKm = k => k < 1 ? Math.round(k * 10) * 100 + " ม." : (k < 10 ? k.toFixed(1) : Math.round(k)) + " กม.";
  // straight line x1.3 for streets; a 4-year-old + stroller walks about 4 km/h
  const legOf = (a, b) => { const km = hav(a, b), road = km * 1.3, min = Math.max(1, Math.round(road / 4 * 60));
    return { km, road, min, mode: km < 0.05 ? "same" : road <= 1.2 ? "walk" : road <= 2.5 ? "either" : "transit" }; };
  const dirUrl = (o, d, mode) => "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(o) + "&destination=" + encodeURIComponent(d) + "&travelmode=" + mode;
  // ---------- live day map: MapLibre GL + OpenFreeMap vector tiles, labels forced to Latin (English) letters; the raster map stays as fallback
  const latinOf = n => { const m = String(n || "").replace(EMO, "").match(/[A-Za-z][A-Za-z0-9'’.&\-\/ ]*[A-Za-z0-9.]/g) || [], best = m.sort((a, b) => b.length - a.length)[0]; return (best ? best.trim() : String(n || "").replace(EMO, "").replace(/\s*[(（].*$/, "").trim()).slice(0, 48); };
  // map credit: collapsed by default (only the (i) button shows); tapping (i) opens it
  const mlHideAttrib = map => { const hide = () => { try { const c = map.getContainer().querySelector(".maplibregl-ctrl-attrib"); if (c && !c.dataset.userOpen) { c.classList.remove("maplibregl-compact-show"); c.removeAttribute("open"); } } catch (e) { } };
    try { const btn = () => map.getContainer().querySelector(".maplibregl-ctrl-attrib-button"); setTimeout(() => { const b = btn(); if (b) b.addEventListener("click", () => { const c = map.getContainer().querySelector(".maplibregl-ctrl-attrib"); if (c) c.dataset.userOpen = "1"; }); }, 0); } catch (e) { }
    hide(); map.on("load", hide); map.on("resize", hide); [200, 800, 2000].forEach(t => setTimeout(hide, t)); };
  let MLP = null; const MLINST = []; const mlNear = el => new Promise(res => { try { if (!el || !("IntersectionObserver" in window)) return res(); let done = false; const go = () => { if (done) return; done = true; io.disconnect(); clearInterval(iv); res(); }; const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) go(); }, { rootMargin: "300px" }); io.observe(el); const iv = setInterval(() => { if (!document.body.contains(el)) go(); }, 1000); } catch (e) { res(); } }); // a map starts (library, style, tiles) only when its box is within 300 px of the screen
  const loadML = () => MLP || (MLP = new Promise((res, rej) => { const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "/vendor/maplibre-gl-4.7.1/maplibre-gl.css"; document.head.appendChild(css); const sc = document.createElement("script"); sc.src = "/vendor/maplibre-gl-4.7.1/maplibre-gl.js"; sc.onload = () => window.maplibregl ? res(window.maplibregl) : rej(new Error("no maplibre")); sc.onerror = () => rej(new Error("load")); document.head.appendChild(sc); }));
  const MLSTYLES = {}; const loadMLStyle = (nm = "liberty") => MLSTYLES[nm] || (MLSTYLES[nm] = fetch("https://tiles.openfreemap.org/styles/" + nm.replace("-dim", "")).then(r => { if (!r.ok) throw new Error("style"); return r.json(); }).then(st => { (st.layers || []).forEach(l => { const tf = l.layout && l.layout["text-field"]; if (tf && JSON.stringify(tf).indexOf("name") >= 0) l.layout["text-field"] = ["coalesce", ["get", "name:latin"], ["get", "name_en"], ["get", "name"]]; }); return /-dim$/.test(nm) ? dimStyle(st) : st; }));
  // ---------- region map (home + places tab): one persistent MapLibre map, moved into each re-render so zoom/pan survive taps
  let RMAP = null;
  // ---------- theme: auto (follows the system) / light / dark; maps follow the same choice
  let LANG = (() => { try { return localStorage.getItem("jp:lang") === "en" ? "en" : "th"; } catch (e) { return "th"; } })();
  document.documentElement.lang = LANG;
  // AI-written plan texts (pilot): data/plan_text.json = {planId: {th: {title, tagline, who}, en: {...}}}; overrides the generated template text only, never the days
  // data/plan_fix.json (scripts/audit_gen_plans.py from the AI theme maps in docs/ai_pilot): hide = generated plans that do not fit their theme or use an event/season day outside its months; relabel = the themes the days really serve
  const [__PF, __PT] = await Promise.all([__getJ("data/plan_fix.json"), __getJ("data/plan_text_" + HB.id + ".json")]);
  try { const PF = __PF || {}, TL = { sakura: "ซากุระ", foliage: "ใบไม้เปลี่ยนสี", shop: "ช้อปปิ้ง", food: "สายกิน", nature: "ธรรมชาติ", onsen: "ออนเซ็น", snow: "หิมะ & ฤดูหนาว", photo: "ถ่ายรูป/วิวสวย", festival: "เทศกาล/อีเวนต์", culture: "ประวัติศาสตร์/วัฒนธรรม", night: "ไนต์ไลฟ์/ซาเก", anime: "อนิเมะ/ป๊อปคัลเจอร์", park: "สวนสนุก", chill: "ชิลๆ เดินน้อย" }, EL = { nature: ["Nature"], foliage: ["Autumn leaves", "Autumn foliage", "Autumn colors"], food: ["Food lovers", "Food route", "Food-focused"], shop: ["Shopping"], sakura: ["Cherry blossoms", "Sakura"], onsen: ["Onsen"], snow: ["Snow & winter", "Snow/winter"], photo: ["Photo & scenery", "Photo/scenery", "Photography/scenic views", "Photos/scenery"], festival: ["Festivals/events", "Festival/events"], culture: ["History & culture", "History/culture"], night: ["Nightlife/sake"], anime: ["Anime/pop culture"], park: ["Theme parks"], chill: ["Easy pace"] }; window.__NT_ONLY = PF.only || {}; window.__NT_THEMES = PF.themes || null; PLANS.forEach(p => { if (!p.gen) return; if (PF.hide && PF.hide[p.id]) p.hideAI = PF.hide[p.id]; const nt = PF.relabel && PF.relabel[p.id]; if (nt && nt.length) { const o = (p.themes || [])[0], t = String(p.title || ""), tl = t.toLowerCase(); const th = o && TL[o] && t.startsWith(TL[o] + " ") ? TL[o] : "", en = th ? "" : (EL[o] || []).find(x => tl.startsWith(x.toLowerCase())); if (th && TL[nt[0]]) p.title = TL[nt[0]] + t.slice(th.length); else if (en && EL[nt[0]]) p.title = EL[nt[0]][0] + t.slice(en.length); p.themes = nt.slice(); } }); } catch (e) { }
  try { const PT = __PT || {}; PLANS.forEach(p => { const o = PT[p.id]; const t = o && (o[LANG] || o.th); if (t && t.title) p._ai = t; }); } catch (e) { } // shown only while aiOk(p): same month and length as the generated plan, because the AI text names that month and those days
  const tx = (th, en) => LANG === "en" ? en : th;
  setTimeout(() => { if (LANG === "en") i18nLoad(); }, 0);
  setTimeout(() => { if (LANG !== "en") return; let tm = 0; try { new MutationObserver(() => { clearTimeout(tm); tm = setTimeout(() => { try { i18nShell(); } catch (e) { } try { i18nApply(document.body); } catch (e) { } }, 60); }).observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) { } }, 0);
  const THEME_KEY = "jp:theme";
  const themeMode = () => { try { const t = localStorage.getItem(THEME_KEY); return t === "light" || t === "dark" ? t : "auto"; } catch (e) { return "auto"; } };
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === "dark" : !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches); };
  const mlName = kind => (kind === "ig" ? "positron" : "liberty") + (isDark() ? "-dim" : "");
  // dark theme keeps the normal map look but lowers the brightness of every base-map colour (like a dimmer), instead of a separate dark palette
  const dimStyle = (st, f = 0.6) => {
    const dim = str => { let m, r, g, b, a = 1;
      if ((m = /^#([0-9a-f]{3,8})$/i.exec(str))) { let h = m[1]; if (h.length === 3 || h.length === 4) h = h.split("").map(c => c + c).join(""); if (h.length !== 6 && h.length !== 8) return str; r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16); if (h.length === 8) a = parseInt(h.slice(6, 8), 16) / 255; }
      else if ((m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(str))) { r = +m[1]; g = +m[2]; b = +m[3]; if (m[4] != null) a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4]; }
      else if ((m = /^hsla?\(\s*([\d.]+)[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(str))) { return "hsla(" + m[1] + "," + m[2] + "%," + (+m[3] * f).toFixed(1) + "%," + (m[4] == null ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4]) + ")"; }
      else if (str === "white") { r = g = b = 255; } else if (str === "black") return str; else return str;
      return "rgba(" + Math.round(r * f) + "," + Math.round(g * f) + "," + Math.round(b * f) + "," + a.toFixed(3) + ")"; };
    const walk = v => typeof v === "string" ? dim(v) : Array.isArray(v) ? (v[0] === "literal" ? v : v.map(walk)) : v && typeof v === "object" && Array.isArray(v.stops) ? Object.assign({}, v, { stops: v.stops.map(q => [q[0], walk(q[1])]) }) : v;
    (st.layers || []).forEach(l => { const pt = l.paint; if (!pt) return; Object.keys(pt).forEach(k => { if (/color$/.test(k)) pt[k] = walk(pt[k]); }); });
    return st; };
  const resetMaps = () => { try { RMAP && RMAP.map && RMAP.map.remove(); } catch (e) { } RMAP = null; MLINST.forEach(m => { try { m.remove(); } catch (e) { } }); MLINST.length = 0; document.querySelectorAll("[data-init]").forEach(e => e.removeAttribute("data-init")); };
  const applyTheme = m => { try { if (m === "auto") localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, m); } catch (e) { } const r = document.documentElement; if (m === "auto") delete r.dataset.theme; else r.dataset.theme = m; paintThemeBtn(); resetMaps(); render(); };
  const THEME_LAB = { auto: ["🌓", "ธีมตามระบบ"], light: ["☀️", "ธีมสว่าง"], dark: ["🌙", "ธีมมืด"] };
  const paintThemeBtn = () => { const b = document.getElementById("themeBtn"); if (!b) return; const m = themeMode(); b.textContent = THEME_LAB[m][0]; b.title = THEME_LAB[m][1] + " (กดเพื่อเปลี่ยน)"; b.setAttribute("aria-label", THEME_LAB[m][1]); };
  { const host = document.querySelector("header.top"); if (host && !document.getElementById("themeBtn")) { const tb = document.createElement("button"); tb.className = "pill"; tb.id = "themeBtn"; tb.type = "button"; tb.style.marginLeft = "auto"; tb.style.padding = "6px 11px"; tb.onclick = () => { const m = themeMode(); applyTheme(m === "auto" ? "light" : m === "light" ? "dark" : "auto"); }; host.appendChild(tb); paintThemeBtn(); const lb = document.createElement("button"); lb.className = "pill"; lb.id = "langBtn"; lb.type = "button"; lb.style.marginLeft = "8px"; lb.style.padding = "6px 11px"; lb.textContent = LANG === "en" ? "ไทย" : "EN"; lb.title = LANG === "en" ? "เปลี่ยนเป็นภาษาไทย" : "Switch to English"; lb.onclick = () => { LANG = LANG === "en" ? "th" : "en"; try { localStorage.setItem("jp:lang", LANG); } catch (e) { } document.documentElement.lang = LANG; location.reload(); return; lb.textContent = LANG === "en" ? "ไทย" : "EN"; lb.title = LANG === "en" ? "เปลี่ยนเป็นภาษาไทย" : "Switch to English"; resetMaps(); render(); }; host.appendChild(lb); }
    try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (themeMode() === "auto") { resetMaps(); render(); } }); } catch (e) { } }
  const RC = { t1: "#1aa37a", t2: "#7c6fe0", t3: "#e0663a", nat: "#e0a82e", away: "#8a94a6" };
  // the feature under the tap, else the closest one within 16 px (a finger is wider than a dot)
  const mlNearest = (map, ev, layers) => { const p = ev.point, ls = layers.filter(l => map.getLayer(l)); if (!ls.length) return null; const hit = map.queryRenderedFeatures(p, { layers: ls }); if (hit.length) return hit[0]; let best = null, bd = 1e9;
    map.queryRenderedFeatures([[p.x - 16, p.y - 16], [p.x + 16, p.y + 16]], { layers: ls }).forEach(f => { const q = map.project(f.geometry.coordinates), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = f; } }); return best; };
  const rmFeat = J => ({ type: "FeatureCollection", features: J.pts.map(q => ({ type: "Feature", properties: { id: q.id, a: q.a, c: q.c, en: q.en, s: q.s, o: q.o, r: q.r }, geometry: { type: "Point", coordinates: [q.lon, q.lat] } })) });
  const rmLines = J => ({ type: "FeatureCollection", features: (J.lines || []).map(l => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[l[1], l[0]], [l[3], l[2]]] } })) });
  const rmHome = J => ({ type: "FeatureCollection", features: J.home ? [{ type: "Feature", properties: { n: J.home.n }, geometry: { type: "Point", coordinates: [J.home.lon, J.home.lat] } }] : [] });
  function initRegionMaps() {
    const el = document.querySelector(".rmv[data-j]"); if (!el) return; let J; try { J = JSON.parse(el.dataset.j); } catch (e) { return; }
    const key = el.dataset.key, fitS = JSON.stringify(J.fit), FB = () => [[RMAP.J.fit[0], RMAP.J.fit[1]], [RMAP.J.fit[2], RMAP.J.fit[3]]];
    if (RMAP && RMAP.key !== key) { try { RMAP.map && RMAP.map.remove(); } catch (e) { } RMAP = null; }
    if (!RMAP) {
      const box = document.createElement("div"); box.className = "rmc"; RMAP = { key, map: null, box, ready: false, fit: fitS, J, el };
      const R = RMAP;
      mlNear(el).then(() => Promise.all([loadML(), loadMLStyle(mlName("rm"))])).then(([ml, style]) => {
        if (RMAP !== R) return;
        const map = new ml.Map({ container: box, style, bounds: FB(), fitBoundsOptions: { padding: 10 }, attributionControl: false, cooperativeGestures: true, locale: { "CooperativeGesturesHandler.WindowsHelpText": tx("กด Ctrl + เลื่อนเมาส์เพื่อซูมแผนที่", "Ctrl + scroll to zoom the map"), "CooperativeGesturesHandler.MacHelpText": tx("กด ⌘ + เลื่อนเมาส์เพื่อซูมแผนที่", "⌘ + scroll to zoom the map"), "CooperativeGesturesHandler.MobileHelpText": tx("ใช้สองนิ้วเลื่อนแผนที่", "Use two fingers to move the map") } });
        R.map = map;
        map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right"); map.addControl(new ml.AttributionControl({ compact: true }), "bottom-right"); mlHideAttrib(map);
        try { new ResizeObserver(() => { map.resize(); }).observe(box); } catch (e) { }
        map.on("error", e => { try { if (R.el) R.el.dataset.err = (R.el.dataset.err || "") + String((e && e.error && e.error.message) || e).slice(0, 100) + "|"; } catch (x) { } });
        map.on("load", () => {
          map.resize(); const D = R.J;
          map.addSource("rm-lines", { type: "geojson", data: rmLines(D) }); map.addSource("rm-pts", { type: "geojson", data: rmFeat(D) }); map.addSource("rm-home", { type: "geojson", data: rmHome(D) });
          map.addLayer({ id: "rm-lines", type: "line", source: "rm-lines", paint: { "line-color": "#f06a92", "line-width": 2, "line-dasharray": [2, 2], "line-opacity": 0.8 } });
          const colorExpr = ["match", ["get", "c"], "t1", RC.t1, "t2", RC.t2, "t3", RC.t3, "nat", RC.nat, RC.away];
          map.addLayer({ id: "rm-pts", type: "circle", source: "rm-pts", paint: { "circle-color": colorExpr, "circle-radius": ["case", ["==", ["get", "s"], 1], 10, 6.5], "circle-stroke-color": "#ffffff", "circle-stroke-width": ["case", ["==", ["get", "s"], 1], 3, 1.6], "circle-opacity": ["get", "o"], "circle-stroke-opacity": ["get", "o"] } });
          map.addLayer({ id: "rm-labels", type: "symbol", source: "rm-pts", layout: { "text-field": ["get", "en"], "text-font": ["Noto Sans Regular"], "text-size": 11.5, "text-anchor": "left", "text-offset": [0.9, 0], "text-optional": true, "symbol-sort-key": ["*", -1, ["get", "r"]] }, paint: { "text-color": "#1b2230", "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });
          map.addLayer({ id: "rm-home", type: "circle", source: "rm-home", paint: { "circle-color": "#ffffff", "circle-radius": 9, "circle-stroke-color": "#f06a4e", "circle-stroke-width": 4 } });
          map.addLayer({ id: "rm-home-l", type: "symbol", source: "rm-home", layout: { "text-field": ["concat", ["get", "n"], " (base)"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-anchor": "left", "text-offset": [1.2, 0], "text-allow-overlap": true }, paint: { "text-color": "#b3361b", "text-halo-color": "#ffffff", "text-halo-width": 1.8 } });
          map.on("click", ev => { const f = mlNearest(map, ev, ["rm-pts"]); if (!f) return; const b = document.createElement("button"); b.dataset.act = f.properties.a; b.dataset.id = f.properties.id; b.style.display = "none"; document.body.appendChild(b); b.click(); b.remove(); });
          map.on("mousemove", "rm-pts", ev => { map.getCanvas().style.cursor = "pointer"; if (!(window.matchMedia && matchMedia("(hover:hover) and (pointer:fine)").matches)) return; const f = ev.features && ev.features[0]; if (!f) return; const hb = String(R.key).split("|")[0], away = f.properties.c === "away" && f.properties.a === "paway"; const o = ev.originalEvent; try { tipShow({ dataset: { ph: away ? "away:" + hb + "|" + f.properties.id : "city:" + f.properties.id } }, o.clientX, o.clientY); } catch (e) { } });
          map.on("mouseleave", "rm-pts", () => { map.getCanvas().style.cursor = ""; try { tipEl().hidden = true; } catch (e) { } });
          map.fitBounds(FB(), { padding: 10, duration: 0 });
          R.ready = true; if (R.el) { R.el.classList.add("live"); R.el.dataset.st = "loaded"; }
        });
      }).catch(() => { });
    }
    RMAP.J = J; RMAP.el = el;
    const ph = el.querySelector(".rmc"); if (ph && ph !== RMAP.box) ph.replaceWith(RMAP.box);
    if (RMAP.ready && RMAP.map) { el.classList.add("live"); const m = RMAP.map; try { m.resize(); m.getSource("rm-pts").setData(rmFeat(J)); m.getSource("rm-lines").setData(rmLines(J)); m.getSource("rm-home").setData(rmHome(J)); if (RMAP.fit !== fitS) { RMAP.fit = fitS; m.fitBounds(FB(), { padding: 10, duration: 600 }); } } catch (e) { } }
  }
  // ---------- seasons: sakura & autumn colour (JMA phenology statistics 1991-2020 + last-10-year trend); NOT an official forecast
  let SEAS = null; fetch("data/seasons.json").then(r => r.ok ? r.json() : null).then(j => { SEAS = j; bgDraw("season", "pick"); }).catch(() => { });
  const CUM = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334], ENM = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mdDoy = md => { const t = String(md).split("-").map(Number); return CUM[t[0] - 1] + t[1]; };
  const doyLab = x => { x = Math.round(x); if (x < 1) x += 365; if (x > 365) x -= 365; let m = 11; while (CUM[m] >= x) m--; return LANG === "en" ? ENM[m] + " " + (x - CUM[m]) : (x - CUM[m]) + " " + MTHX[m]; };
  const SKINDS = { sakura: { th: "ซากุระ", en: "Cherry blossom", ic: "🌸" }, maple: { th: "ใบเมเปิลแดง", en: "Red maple", ic: "🍁" }, ginkgo: { th: "ใบแปะก๊วยเหลือง", en: "Yellow ginkgo", ic: "🍂" } };
  const seaEst = (st, key) => { const k = st && st[key]; if (!k) return null; const n = mdDoy(k.n), r = k.r10 ? mdDoy(k.r10) : n; return { e: Math.round(0.4 * n + 0.6 * r), n, sd: k.sd }; }; // blend: 40% 30-yr normal, 60% last 10 yrs (warming trend)
  const seaStatus = (st, kind, doy) => { // { c: colour, t: [th, en], p: peak flag }
    if (kind === "sakura") { const b = seaEst(st, "bloom"), f = seaEst(st, "full"); if (!b || !f) return null;
      if (doy < b.e - 10) return { c: "#8a94a6", t: ["ยังไม่ถึงเวลา", "Not yet"] }; if (doy < b.e) return { c: "#f7b6cf", t: ["ใกล้บาน", "About to bloom"] }; if (doy < f.e - 2) return { c: "#f48fb1", t: ["กำลังบาน", "Blooming"] };
      if (doy <= f.e + 5) return { c: "#e91e63", t: ["บานเต็มที่ · ช่วงดีที่สุด", "Full bloom · best time"], p: 1 }; if (doy <= f.e + 12) return { c: "#ff9800", t: ["ซากุระโปรย", "Petals falling"] }; return doy <= f.e + 45 ? { c: "#8a94a6", t: ["จบฤดูแล้ว", "Season over"] } : { c: "#8a94a6", t: ["รอฤดูหน้า", "Next season"] }; }
    const e = seaEst(st, kind === "maple" ? "maple" : "ginkgo"); if (!e) return null; const hot = kind === "maple" ? "#d84315" : "#f9a825";
    if (doy < e.e - 16) return { c: "#8a94a6", t: ["ยังไม่เปลี่ยนสี", "Not yet"] }; if (doy < e.e - 6) return { c: "#aed581", t: ["เริ่มเปลี่ยนสี", "Starting to turn"] };
    if (doy <= e.e + 7) return { c: hot, t: ["สวยที่สุด", "Peak colour"], p: 1 }; if (doy <= e.e + 15) return { c: "#8d6e63", t: ["ใบเริ่มร่วง", "Leaves falling"] }; return { c: "#8a94a6", t: ["จบฤดูแล้ว", "Season over"] }; };
  // days until the next best window opens (rolls over the new year); 0 while it is open
  const seaWait = (w, doy) => { let d = Math.round(w[0]) - doy; if (d <= 0 && doy <= w[1]) return 0; if (d < 0) d += 365; return d; };
  const todayDoy = () => { const d = new Date(); return CUM[d.getMonth()] + d.getDate(); };
  const seaDefault = kind => { const t = todayDoy(), typ = kind === "sakura" ? 90 : 325; return Math.abs(t - typ) <= 60 ? t : typ; };
  const SEA_CITIES = ["東京", "京都", "大阪", "名古屋", "福岡", "札幌", "仙台", "金沢", "長野", "広島", "奈良", "函館", "青森", "鹿児島", "松本", "高山", "彦根", "神戸", "新潟", "熊本", "長崎", "岡山", "秋田", "盛岡"];
  const HUBST = { tokyo: "東京", osaka: "大阪", nagoya: "名古屋", fukuoka: "福岡", sapporo: "札幌", sendai: "仙台", okinawa: "那覇" };
  const seaStation = jp => SEAS && SEAS.stations.find(x => x.jp === jp);
  const seaKey = kind => kind === "sakura" ? "full" : kind === "maple" ? "maple" : "ginkgo";
  const peakWin = (st, kind) => { if (!st) return null; const e = seaEst(st, seaKey(kind)); if (!e) return null; return kind === "sakura" ? [e.e - 2, e.e + 5, e.e, e.sd] : [e.e - 6, e.e + 7, e.e, e.sd]; };
  const seaMonth = doy => { doy = Math.round(doy); let m = 11; while (CUM[m] >= doy) m--; return MONTHS[m][0]; };
  const SEA_LINKS = { sakura: [["Weathernews", "https://weathernews.jp/sakura/"], ["tenki.jp", "https://tenki.jp/sakura/"], ["Japan Meteorological Corp.", "https://sakura.weathermap.jp/"]], maple: [["Weathernews", "https://weathernews.jp/koyo/"], ["tenki.jp", "https://tenki.jp/kouyou/"]], ginkgo: [["Weathernews", "https://weathernews.jp/koyo/"], ["tenki.jp", "https://tenki.jp/kouyou/"]] };
  const seaFeatures = (kind, doy) => ({ type: "FeatureCollection", features: (SEAS ? SEAS.stations : []).map(st => { const s = seaStatus(st, kind, doy), e = seaEst(st, seaKey(kind)); if (!s || !e) return null;
    return { type: "Feature", properties: { c: s.c, ic: kind + s.c, l: st.en + " " + doyLab(e.e), p: s.p ? 1 : 0 }, geometry: { type: "Point", coordinates: [st.lon, st.lat] } }; }).filter(Boolean) });
  let SMAP = null;
  // sakura spots from data/flowers.json shown on the forecast map (Top 100 = 日本さくら名所100選, grouped by region like the source list)
  const SREG = [["hokkaido", "北海道", "ฮอกไกโด", "Hokkaido"], ["tohoku", "東北地方", "โทโฮคุ", "Tohoku"], ["kanto", "関東地方", "คันโต", "Kanto"], ["chubu", "中部地方", "ชูบุ", "Chubu"], ["kinki", "近畿地方", "คินกิ", "Kinki"], ["chushikoku", "中国四国地方", "ชูโงกุ–ชิโกกุ", "Chugoku & Shikoku"], ["kyushu", "九州沖縄地方", "คิวชู–โอกินาวะ", "Kyushu & Okinawa"]];
  let SPC = null, SPFL = null;
  const seaSpots = () => { if (!FL) return []; if (SPFL === FL && SPC) return SPC; const seen = {}, out = [];
    Object.keys(FL.hubs || {}).forEach(h => ((FL.hubs[h].flowers || []).filter(f => f.id === "sakura" || f.id === "kanhizakura")).forEach(f => (f.spots || []).forEach(s => { if (!s.ll) return; const k = s.ll.join(","); if (seen[k]) return; seen[k] = 1; out.push(s); })));
    SPFL = FL; SPC = out; return out; };
  const seaSpotCounts = () => { const a = seaSpots(); return { top: a.filter(s => s.top100).length, other: a.filter(s => !s.top100).length }; };
  const seaSpotFeatures = () => ({ type: "FeatureCollection", features: seaSpots().map((s, i) => ({ type: "Feature", properties: { i, t: s.top100 ? 1 : 0, l: tx(s.th, s.en) }, geometry: { type: "Point", coordinates: [s.ll[1], s.ll[0]] } })).filter(f => S.smode === "top100" ? f.properties.t : S.smode === "other" ? !f.properties.t : true) });
  const seaSpotBloom = s => s.jma && s.jma.n ? tx(`บานเต็มที่เฉลี่ย ${doyLab(mdDoy(s.jma.n))} (JMA ${s.jma.st_en}, ห่าง ${s.jma.st_km} กม.)`, `Avg full bloom ${doyLab(mdDoy(s.jma.n))} (JMA ${s.jma.st_en}, ${s.jma.st_km} km away)`) : "";
  const seaSpotInfo = s => { const p = s.ph && s.ph.f ? s.ph : null, mp = `https://www.google.com/maps/search/?api=1&query=${s.ll[0]},${s.ll[1]}`;
    return `<b style="font-size:13.5px">${E(tx(s.th, s.en))}</b>${s.top100 ? ` <span style="background:#e91e63;color:#fff;border-radius:9px;padding:0 6px;font-size:11px">Top 100</span>` : ""}<br>${E(s.area || "")}<br>${E(seaSpotBloom(s))}${p ? `<br><span style="opacity:.7;font-size:11.5px">${p.sakura === false ? E(tx("ภาพสถานที่ (ไม่เห็นซากุระในภาพ) · ", "Place photo (no blossoms visible) · ")) : ""}${E([p.a, p.l].filter(Boolean).join(" · "))}</span>` : ""}<br><a href="${mp}" target="_blank" rel="noopener" style="display:inline-block;padding:8px 0;color:#1f5fd0">${E(tx("แผนที่ ↗", "Map ↗"))}</a>`; };
  const seaSpotPop = s => { const p = s.ph && s.ph.f ? s.ph : null;
    return `<div style="width:230px;color:#1b2230;font-size:12.5px;line-height:1.4">${p ? `<img src="${E(p.f)}" alt="${E(s.en)}" width="230" height="144" style="width:230px;height:auto;border-radius:8px;display:block;margin-bottom:6px">` : ""}${seaSpotInfo(s)}</div>`; };
  const seaApplyMode = () => { if (!SMAP || !SMAP.ready) return; const m = SMAP.map, md = S.smode || "jma", sk = S.sk === "sakura", showSt = !sk || md === "jma" || md === "all", showSp = sk && md !== "jma";
    ["st-c", "st-l"].forEach(id => { try { if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", showSt ? "visible" : "none"); } catch (e) { } });
    ["sp-c", "sp-l", "sp-k", "sp-kn"].forEach(id => { try { if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", showSp ? "visible" : "none"); } catch (e) { } }); };
  const seaBounds = () => { const h = !S.sall && seaStation(HUBST[HB.id]); if (h && HB.id === "okinawa") return [[122.2, 23.8], [129.2, 27.4]]; return h ? [[h.lon - 1.7, h.lat - 1.2], [h.lon + 1.7, h.lat + 1.2]] : [[128.5, 30.5], [146.5, 45.8]]; };
  function initSeasonMap() { const el = document.querySelector(".smv[data-init0]"); if (!el || el.dataset.init) return; el.dataset.init = "1"; if (SMAP) { try { SMAP.map.remove(); } catch (e) { } SMAP = null; }
    mlNear(el).then(() => Promise.all([loadML(), loadMLStyle(mlName("rm"))])).then(([ml, style]) => { if (!document.body.contains(el)) return; const box = el.querySelector(".smc");
      const map = new ml.Map({ container: box, style, bounds: seaBounds(), fitBoundsOptions: { padding: 8 }, attributionControl: false, cooperativeGestures: true, locale: { "CooperativeGesturesHandler.WindowsHelpText": "Ctrl + scroll to zoom", "CooperativeGesturesHandler.MacHelpText": "Cmd + scroll to zoom", "CooperativeGesturesHandler.MobileHelpText": "Use two fingers to move the map" } });
      SMAP = { map, ready: false }; MLINST.push(map); map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right"); map.addControl(new ml.AttributionControl({ compact: true }), "bottom-right"); mlHideAttrib(map);
      map.on("load", () => { map.addSource("st", { type: "geojson", data: seaFeatures(S.sk, S.sdate) });
        seaAddIcons(map).then(() => { try { map.addLayer({ id: "st-c", type: "symbol", source: "st", layout: { "icon-image": ["get", "ic"], "icon-size": ["case", ["==", ["get", "p"], 1], 1.3, 0.95], "icon-allow-overlap": true, "icon-ignore-placement": true, "symbol-sort-key": ["get", "p"] } }, "st-l"); } catch (e) { } seaApplyMode(); });
        map.addLayer({ id: "st-l", type: "symbol", source: "st", layout: { "text-field": ["get", "l"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-anchor": "left", "text-offset": [1.3, 0], "text-optional": true, "symbol-sort-key": ["-", 0, ["get", "p"]] }, paint: { "text-color": "#1b2230", "text-halo-color": "#ffffff", "text-halo-width": 1.5 } });
        if (S.sk === "sakura") { map.addSource("sp", { type: "geojson", data: seaSpotFeatures(), cluster: true, clusterRadius: 32, clusterMaxZoom: 9 });
          map.addLayer({ id: "sp-c", type: "circle", source: "sp", filter: ["!", ["has", "point_count"]], paint: { "circle-radius": ["case", ["==", ["get", "t"], 1], 7, 5.5], "circle-color": ["case", ["==", ["get", "t"], 1], "#e91e63", "#2f80ed"], "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.8 } });
          map.addLayer({ id: "sp-k", type: "circle", source: "sp", filter: ["has", "point_count"], paint: { "circle-color": "#b0215a", "circle-opacity": 0.92, "circle-radius": ["step", ["get", "point_count"], 14, 5, 17, 12, 21], "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
          map.addLayer({ id: "sp-kn", type: "symbol", source: "sp", filter: ["has", "point_count"], layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Regular"], "text-size": 13, "text-allow-overlap": true, "text-ignore-placement": true }, paint: { "text-color": "#ffffff" } });
          map.addLayer({ id: "sp-l", type: "symbol", source: "sp", filter: ["!", ["has", "point_count"]], minzoom: 6.2, layout: { "text-field": ["get", "l"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-anchor": "left", "text-offset": [0.9, 0], "text-optional": true }, paint: { "text-color": "#1b2230", "text-halo-color": "#ffffff", "text-halo-width": 1.5 } });
          const hov = () => window.matchMedia && matchMedia("(hover:hover) and (pointer:fine)").matches;
          map.on("mousemove", "sp-c", ev => { map.getCanvas().style.cursor = "pointer"; if (!hov()) return; const f = ev.features && ev.features[0]; if (!f) return; const o = ev.originalEvent; try { tipShow({ dataset: { ph: "sp:" + f.properties.i } }, o.clientX, o.clientY); } catch (e) { } });
          map.on("mouseleave", "sp-c", () => { map.getCanvas().style.cursor = ""; try { tipEl().hidden = true; } catch (e) { } });
          map.on("mousemove", "sp-k", () => { map.getCanvas().style.cursor = "pointer"; }); map.on("mouseleave", "sp-k", () => { map.getCanvas().style.cursor = ""; });
          map.on("click", ev => { if (S.sk !== "sakura" || (S.smode || "jma") === "jma") return; const f = mlNearest(map, ev, ["sp-c", "sp-k"]); if (!f) return; if (f.properties.cluster_id == null) return seaShowSpot(+f.properties.i, false);
            Promise.resolve(map.getSource("sp").getClusterExpansionZoom(f.properties.cluster_id)).then(z => map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(15, z + 0.3), duration: 500 })).catch(() => { }); }); }
        SMAP.ml = ml; SMAP.ready = true; seaApplyMode(); el.classList.add("live"); }); }).catch(() => { }); }
  const spClose = () => { const o = document.getElementById("spSheet"); if (o) o.remove(); };
  function seaShowSpot(i, fly) { const s = seaSpots()[i]; if (!s || !SMAP || !SMAP.ready) return; try { tipEl().hidden = true; } catch (e) { } const m = SMAP.map, c = [s.ll[1], s.ll[0]]; if (SMAP.pop) { try { SMAP.pop.remove(); } catch (e) { } }
    if (MOB()) { spClose(); const o = document.createElement("div"), p = s.ph && s.ph.f ? s.ph : null; o.id = "spSheet"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", tx(s.th, s.en));
      o.innerHTML = `<button type="button" class="spx" data-act="spclose" aria-label="${esc(tx("ปิด", "Close"))}">✕</button><div class="spb${p ? "" : " nop"}">${p ? `<img src="${E(p.f)}" alt="${E(s.en)}">` : ""}<div>${seaSpotInfo(s)}</div></div>`; document.body.appendChild(o);
      m.easeTo({ center: c, zoom: fly ? Math.max(m.getZoom(), 9.5) : m.getZoom(), duration: 500 }); return; }
    SMAP.pop = new SMAP.ml.Popup(fly ? { offset: 12, maxWidth: "260px", anchor: "bottom" } : { offset: 12, maxWidth: "260px" }).setLngLat(c).setHTML(seaSpotPop(s)).addTo(m); if (fly) m.flyTo({ center: c, zoom: Math.max(m.getZoom(), 8.5), duration: 700, offset: [0, Math.round(m.getContainer().clientHeight * 0.22)] }); }
  const seaTable = () => { const kind = S.sk, doy = S.sdate, key = seaKey(kind); let rows = SEA_CITIES.concat(Object.values(HUBST)).filter((v, i, a) => a.indexOf(v) === i).map(jp => seaStation(jp)); if (!S.sall && HB.id === "okinawa") { rows = ["那覇", "石垣島", "宮古島", "与那国島"].map(seaStation).filter(Boolean); } else if (!S.sall) { const h = seaStation(HUBST[HB.id]); if (h) { const dd = x => x ? Math.hypot((x.lat - h.lat), (x.lon - h.lon) * 0.82) : 99; rows.sort((a, b) => dd(a) - dd(b)); rows.length = Math.min(rows.length, 6); } }
    rows.forEach((st, i) => { if (st && kind === "sakura" ? !(st.bloom && st.full) : !(st && st[key])) rows[i] = null; }); const rowsOk = rows.filter(Boolean);
    const body = rowsOk.map(st => { const s = seaStatus(st, kind, doy), e = seaEst(st, key), w = peakWin(st, kind), r = (st[key] && st[key].rec) || {}, last = Object.keys(r).sort().slice(-3).map(y => `<small style="color:var(--muted)">${y.slice(2)}: ${E(doyLab(mdDoy(r[y])))}</small>`).join(" · "), mine = HUBST[HB.id] === st.jp;
      return `<tr style="${mine ? "background:rgba(240,106,78,.12)" : ""}"><td style="white-space:nowrap"><b>${E(st.en)}</b></td><td>${seaIcon(kind, s ? s.c : "#8a94a6", 16)}${E(s ? tx(s.t[0], s.t[1]) : "—")}</td><td class="num">${E(doyLab(e.e))} <small style="color:var(--muted)">±${Math.round(e.sd)}</small></td><td class="num" style="white-space:nowrap">${w ? E(doyLab(w[0]) + " – " + doyLab(w[1])) : ""}</td><td class="mp-note" style="white-space:nowrap">${last}</td></tr>`; }).join("");
    return `<div class="tblwrap"><table class="cmp"><thead><tr><th>${tx("เมือง", "City")}</th><th>${tx("สถานะ ณ วันที่เลือก", "Status on selected date")}</th><th class="num">${kind === "sakura" ? tx("บานเต็มที่ (คาดการณ์)", "Full bloom (estimate)") : tx("สวยที่สุด (คาดการณ์)", "Peak (estimate)")}</th><th class="num">${tx("ช่วงแนะนำ", "Best window")}</th><th>${tx("ปีที่ผ่านมา", "Recent years")}</th></tr></thead><tbody>${body}</tbody></table></div>`; };
  // flower / leaf icons for map markers and legends (SVG, coloured by status)
  const seaIconSvg = (kind, c, px) => { const st = `fill="${c}" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"`; let g;
    if (kind === "sakura") g = [0, 1, 2, 3, 4].map(i => `<path ${st} transform="rotate(${i * 72})" d="M0 0C-10-4-12-17-3.5-21L0-17L3.5-21C12-17 10-4 0 0Z"/>`).join("") + `<circle r="3" fill="#fff6a8"/>`;
    else if (kind === "maple") g = `<path ${st} d="M0-22L3.6-13L9-16L8-7L17-9L12-1L20 3L9 6L10 11L2 9L2 20L-2 20L-2 9L-10 11L-9 6L-20 3L-12-1L-17-9L-8-7L-9-16L-3.6-13Z"/>`;
    else g = `<path ${st} d="M0 21L-1.6 8C-11 7-18-1-17-11C-11-14-5-12 0-6C5-12 11-14 17-11C18-1 11 7 1.6 8Z"/><path d="M0 8L0-5" stroke="#fff" stroke-opacity=".55" stroke-width="1.2" fill="none"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -24 48 48" width="${px}" height="${px}">${g}</svg>`; };
  const seaIcon = (kind, c, px) => `<span style="display:inline-block;width:${px}px;height:${px}px;vertical-align:-${Math.round(px / 5)}px;margin-right:5px">${seaIconSvg(kind, c, px)}</span>`;
  const SEA_COLS = ["#8a94a6", "#f7b6cf", "#f48fb1", "#e91e63", "#ff9800", "#aed581", "#d84315", "#f9a825", "#8d6e63"];
  const seaAddIcons = (map) => Promise.all(Object.keys(SKINDS).flatMap(k => SEA_COLS.map(c => new Promise(res => { const img = new Image(48, 48); img.onload = () => { try { if (!map.hasImage(k + c)) map.addImage(k + c, img, { pixelRatio: 2 }); } catch (e) { } res(); }; img.onerror = () => res(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(seaIconSvg(k, c, 48)); }))));
  // ---------- flowers by month for each hub (data/flowers.json, researched per hub)
  let FL = null; fetch("data/flowers.json").then(r => r.ok ? r.json() : null).then(j => { FL = j; bgDraw("season"); }).catch(() => { });
  const flFrom = s => LANG === "en" ? s : String(s || "").replace(/\babout\b/gi, "ประมาณ").replace(/\bby (?:local )?train\b/gi, "โดยรถไฟ").replace(/\bby bus\b/gi, "โดยรถบัส").replace(/\bby (?:car|rental car)\b/gi, "โดยรถยนต์").replace(/\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\b/gi, "$1 ชม.").replace(/\b(\d+)\s*(?:min|mins|minutes?)\b/gi, "$1 นาที").replace(/\bfrom\b/gi, "จาก");
  // one place in a flower card; sakura places may carry Top 100 flag, straight-line km from the hub, nearest JMA station and coordinates (scripts/build_sakura_spots.py)
  const flSpot = (s, ML) => `<li style="margin-bottom:8px"><b>${E(tx(s.th, s.en))}</b>${s.top100 ? ` <span class="pill" style="background:#e91e63;color:#fff;font-size:10.5px;padding:1px 6px">Top 100</span>` : ""}${s.kind ? ` <span class="pill" style="background:var(--glass,rgba(127,127,127,.18));font-size:10.5px;padding:1px 6px">${E(s.kind === "popular" ? tx("คนนิยมไป", "Popular") : tx("ยังไม่ค่อยมีคนรู้จัก", "Lesser known"))}</span>` : ""}${s.ph && s.ph.f ? `<figure style="margin:6px 0 2px"><img src="${E(s.ph.f)}" alt="${E(s.en)}" loading="lazy" width="320" height="200" style="width:100%;max-width:320px;height:auto;border-radius:10px;display:block"><figcaption class="sub" style="font-size:11px;margin:2px 0 0">${s.ph.sakura === false ? E(tx("ภาพสถานที่ (ไม่เห็นซากุระในภาพ) · ", "Place photo (no blossoms visible) · ")) : ""}${E(s.ph.a)} · <a href="${E(s.ph.p)}" target="_blank" rel="noopener nofollow">${E(s.ph.l)}</a></figcaption></figure>` : ""}<div class="sub" style="margin:1px 0 0">${E(s.area || "")}${s.from ? " · " + E(flFrom(s.from)) : s.km != null ? " · " + E(tx(`ห่างจากเมืองฐานราว ${s.km} กม. (เส้นตรง)`, `about ${s.km} km from the base city (straight line)`)) : ""}${s.m ? " · " + E(ML[s.m[0] - 1] + (s.m[1] !== s.m[0] ? "–" + ML[s.m[1] - 1] : "")) : ""}</div>${s.jma && s.jma.n ? `<div class="sub" style="margin:1px 0 0">${E(tx(`บานเต็มที่เฉลี่ย ${doyLab(mdDoy(s.jma.n))}${s.jma.r10 ? ` · 10 ปีหลัง ${doyLab(mdDoy(s.jma.r10))}` : ""} (สถานี JMA ${s.jma.st_en} ห่าง ${s.jma.st_km} กม.)`, `Average full bloom ${doyLab(mdDoy(s.jma.n))}${s.jma.r10 ? ` · last 10 years ${doyLab(mdDoy(s.jma.r10))}` : ""} (JMA ${s.jma.st_en} station, ${s.jma.st_km} km away)`))}</div>` : ""}${s.note_th || s.note_en ? `<div class="sub" style="margin:1px 0 0;color:var(--ink-2)">${E(tx(s.note_th || "", s.note_en || s.note_th || ""))}</div>` : ""}${s.ll ? `<a class="sub" style="font-size:12.5px" href="https://www.google.com/maps/search/?api=1&query=${s.ll[0]},${s.ll[1]}" target="_blank" rel="noopener nofollow">${tx(s.llApprox ? "แผนที่ (ตำแหน่งระดับเมือง) ↗" : "แผนที่ ↗", s.llApprox ? "Map (town-level position) ↗" : "Map ↗")}</a>` : ""}</li>`;
  const flList = (list, ML) => { const a = list.slice(0, 5), b = list.slice(5), ul = x => `<ul style="margin:8px 0 0;padding-left:18px;font-size:13.5px">${x.map(s => flSpot(s, ML)).join("")}</ul>`;
    return ul(a) + (b.length ? `<details style="margin-top:2px"><summary class="sub" style="cursor:pointer;color:var(--accent,#f06a4e)">${tx(`ดูอีก ${b.length} แห่ง`, `Show ${b.length} more`)} ▾</summary>${ul(b)}</details>` : ""); };
  // Top 100 list grouped by region, in the order of the source list (ja.wikipedia 日本さくら名所100選)
  const flListReg = (list, ML) => SREG.map(r => { const a = list.filter(s => s.reg === r[0]); return a.length ? `<h4 style="margin:12px 0 0;font-size:13.5px">${E(tx(r[2], r[3]))} <span class="sub" style="font-weight:400">${E(r[1])} · ${a.length}</span></h4><ul style="margin:6px 0 0;padding-left:18px;font-size:13.5px">${a.map(s => flSpot(s, ML)).join("")}</ul>` : ""; }).join("") + (() => { const o = list.filter(s => !SREG.some(r => r[0] === s.reg)); return o.length ? `<ul style="margin:8px 0 0;padding-left:18px;font-size:13.5px">${o.map(s => flSpot(s, ML)).join("")}</ul>` : ""; })();
  const flowersCard = () => { const d = FL && FL.hubs && FL.hubs[HB.id]; if (!d || !d.flowers || !d.flowers.length) return ""; const cur = new Date().getMonth() + 1, ML = LANG === "en" ? ENM : MTHX; if (!S.fm) S.fm = cur; const fm = S.fm, fl = d.flowers;
    const inM = (f, m) => (f.months || []).includes(m), pk = (f, m) => (f.peak || []).includes(m);
    const chips = ML.map((n, i) => { const c = fl.filter(f => inM(f, i + 1)).length; return `<button class="chip" aria-pressed="${fm === i + 1}" data-act="fmon" data-v="${i + 1}">${E(n)}</button>`; }).join("");
    const grid = `<div class="tblwrap"><table class="cmp" style="font-size:12.5px"><thead><tr><th>${tx("ดอกไม้", "Flower")}</th>${ML.map((n, i) => `<th style="text-align:center;padding:4px 3px${i + 1 === fm ? ";background:rgba(240,106,78,.16)" : ""}">${E(n)}</th>`).join("")}</tr></thead><tbody>${fl.map(f => `<tr><td style="white-space:nowrap">${f.ic || "🌼"} ${E(tx(f.th, f.en))}</td>${ML.map((n, i) => { const on = inM(f, i + 1), p = pk(f, i + 1); return `<td style="text-align:center;padding:2px;${i + 1 === fm ? "background:rgba(240,106,78,.10);" : ""}">${on ? `<span style="display:block;height:14px;border-radius:7px;background:${p ? "#e91e63" : "#f4a9c4"}"></span>` : ""}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div><div style="display:flex;gap:14px;margin:6px 0 2px;font-size:12px;color:var(--muted)"><span><i style="display:inline-block;width:14px;height:8px;border-radius:4px;background:#e91e63;margin-right:4px"></i>${tx("ช่วงดีที่สุด", "Best months")}</span><span><i style="display:inline-block;width:14px;height:8px;border-radius:4px;background:#f4a9c4;margin-right:4px"></i>${tx("พอมีให้ชม", "Can be seen")}</span></div>`;
    const now = fl.filter(f => inM(f, fm)).sort((a, b) => (pk(b, fm) ? 1 : 0) - (pk(a, fm) ? 1 : 0));
    const cards = now.length ? `<div style="display:grid;gap:8px;margin-top:10px">` + now.map(f => { const sp = (f.spots || []).filter(s => !s.m || (s.m[0] <= s.m[1] ? fm >= s.m[0] && fm <= s.m[1] : fm >= s.m[0] || fm <= s.m[1])), list0 = sp.length ? sp : (f.spots || []), nTop = list0.filter(s => s.top100).length, list = S.ft100 && nTop ? list0.filter(s => s.top100) : list0;
      const tripLink = HB.id === "osaka" && f.id === "sakura" ? `<p style="margin:8px 0 0"><button class="btn sm pri" data-act="open" data-id="osaka-sk9-top100-namba">${tx("🌸 เปิดแผนซากุระ Top 100 ฐานนัมบะ 9 วัน (27 มี.ค.–4 เม.ย.) →", "🌸 Open the 9-day Top 100 sakura plan from Namba (27 Mar–4 Apr) →")}</button></p>` : "";
      const topBar = tripLink + (nTop ? `<div class="actions" style="margin:8px 0 0;align-items:center;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="ft100" data-v="${E(f.id)}" aria-pressed="${!!S.ft100}">${S.ft100 ? tx(`แสดงทุกจุด (${list0.length})`, `Show all places (${list0.length})`) : tx(`เฉพาะ Top 100 ซากุระญี่ปุ่น (${nTop})`, `Japan's Top 100 only (${nTop})`)}</button>${f.top100 ? `<a class="sub" href="${E(f.top100)}" target="_blank" rel="noopener nofollow">${tx("รายชื่อ 100 จุด (日本さくら名所100選) ↗", "The 100 list (日本さくら名所100選) ↗")}</a>` : ""}</div><p class="sub" style="margin:4px 0 0;font-size:12px">${tx("ระยะทางวัดเป็นเส้นตรงจากสถานีหลักของเมืองฐาน ไม่ใช่เวลาเดินทางจริง วันบานอ้างอิงสถานี JMA ที่ใกล้ที่สุด จุดบนภูเขาอาจบานช้ากว่า", "Distances are straight-line from the base city's main station, not travel time. Bloom dates are from the nearest JMA station; places in the mountains may bloom later.")}</p>` : "");
      return `<details class="glass" data-fid="${E(f.id)}" style="padding:10px 14px;border-radius:14px"><summary style="cursor:pointer;list-style:none;display:flex;align-items:center;gap:10px"><span style="font-size:24px">${f.ic || "🌼"}</span><span style="min-width:0;flex:1"><b>${E(tx(f.th, f.en))}</b>${pk(f, fm) ? ` <span class="pill" style="background:#e91e63;color:#fff;font-size:11px">${tx("ช่วงดีที่สุด", "Peak")}</span>` : ""}<small style="display:block;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${E(list.slice(0, 3).map(s => tx(s.th, s.en)).join(" · "))}</small></span><span aria-hidden="true" style="color:var(--muted)">▾</span></summary>
        ${topBar}${S.ft100 && nTop ? flListReg(list, ML) : flList(list, ML)}</details>`; }).join("") + `</div>` : `<p class="empty">${tx("เดือนนี้ไม่มีดอกไม้เด่นในรายการของฐานนี้ ลองเลือกเดือนอื่น", "No highlighted flowers this month for this base. Try another month.")}</p>`;
    return sec(`🌷 ${tx("ดอกไม้ตามเดือน", "Flowers by month")} · ${E(pxHubName(HB.id))}`, "", `<p class="sub" style="margin:6px 0 8px;font-size:13.5px;color:var(--ink-2)">${tx("เลือกเดือน แล้วแตะดอกไม้เพื่อดูสถานที่ ช่วงบานเลื่อนได้ตามอากาศแต่ละปี", "Pick a month, then tap a flower for places to see it. Bloom times shift with the weather each year.")}</p><div class="chips">${chips}</div>${cards}<h3 style="margin:14px 0 6px;font-size:1em">${tx("ตารางทั้งปี", "Full-year chart")}</h3>${grid}`, 0); };
  function vSeason() { S.sk = SKINDS[S.sk] && (HB.id !== "okinawa" || S.sk === "sakura") ? S.sk : "sakura"; if (!S.sdate || S.sdkind !== S.sk) { S.sdkind = S.sk; S.sdate = seaDefault(S.sk); }
    if (!SEAS) return sec(`🌸 ${tx("ซากุระและใบไม้เปลี่ยนสี", "Cherry blossom & autumn colour")}`, "", `<p class="empty">${tx("กำลังโหลดข้อมูล…", "Loading…")}</p>`, 0);
    const my = seaStation(HUBST[HB.id]), tdy = todayDoy(), links = k => SEA_LINKS[k].map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener nofollow">${n} ↗</a>`).join(" · ");
    const hubCards = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px;margin-top:10px">` + Object.keys(SKINDS).filter(k => !S.sfocus || k === S.sfocus).map(k => { const w = peakWin(my, k); if (!w) return ""; const s = seaStatus(my, k, tdy), r = (my[seaKey(k)] && my[seaKey(k)].rec) || {}, last = Object.keys(r).sort().slice(-3).map(y => `${y.slice(2)}: ${doyLab(mdDoy(r[y]))}`).join(" · ");
      return `<details class="glass" style="padding:12px 14px;border-radius:14px"><summary style="cursor:pointer;list-style:none;display:flex;align-items:center;gap:10px">${seaIcon(k, s ? s.c : "#8a94a6", 30)}<span style="min-width:0;flex:1"><b>${E(tx(SKINDS[k].th, SKINDS[k].en))}</b><span style="display:block;font-size:1.1em;font-weight:700">${E(doyLab(w[0]) + " – " + doyLab(w[1]))}</span><small style="color:var(--muted)">${E((() => { const d = seaWait(w, tdy), nx = d ? tx(`อีกประมาณ ${d} วัน`, `in about ${d} days`) : ""; return !s ? nx || "—" : /จบฤดู|รอฤดู|ยังไม่/.test(s.t[0]) && nx ? (s.t[0] === "จบฤดูแล้ว" ? tx("ปีนี้จบแล้ว · รอบหน้า", "Over for this year · next") + " " + nx : nx) : tx(s.t[0], s.t[1]); })())}</small></span><span aria-hidden="true" style="color:var(--muted)">▾</span></summary>
        <div class="sub" style="margin:8px 0 0">${tx(`ค่าคาดการณ์จุดสูงสุด ${doyLab(w[2])} (±${Math.round(w[3])} วัน)`, `Estimated peak ${doyLab(w[2])} (±${Math.round(w[3])} days)`)}${last ? `<br>${tx("ปีที่ผ่านมา", "Recent years")}: ${E(last)}` : ""}</div>
        <div class="actions" style="margin-top:8px"><button class="btn sm pri" data-act="seaplan" data-v="${seaMonth(w[2])}">${tx("ดูแพลนเดือนนั้น", "See plans for that month")}</button></div></details>`; }).join("") + `</div>`;
    const hubSec = sec(`🌸 ${tx("ซากุระ & ใบไม้เปลี่ยนสี", "Cherry blossom & autumn colour")} · ${E(pxHubName(HB.id))}`, `JMA ${SEAS.lastYear}`, `<p class="sub" style="margin:6px 0 0;font-size:13.5px;color:var(--ink-2)">${tx("ค่าคาดการณ์จากสถิติ 30 ปีของ JMA ถ่วงกับ 10 ปีล่าสุด ไม่ใช่พยากรณ์ทางการ แตะการ์ดเพื่อดูรายละเอียด", "Estimates from 30 years of JMA records weighted to the last 10 years. Not an official forecast. Tap a card for details.")}</p>${S.sfocus && SKINDS[S.sfocus] ? `<div class="actions" style="margin:8px 0 0;align-items:center"><span class="sub">${E(tx("แสดงเฉพาะ", "Showing only"))}: <b>${E(tx(SKINDS[S.sfocus].th, SKINDS[S.sfocus].en))}</b> · ${E(tx("ดอกไม้ตามเดือนนี้อยู่ด้านล่าง", "this month's flowers are below"))}</span><button class="btn sm" data-act="sfocus">${E(tx("ดูทุกชนิด", "Show all"))}</button></div>` : ""}${hubCards}<details style="margin-top:10px"><summary class="mp-note" style="cursor:pointer">${tx("ที่มาและพยากรณ์จริง", "Source & live forecasts")}</summary><p class="mp-note" style="margin:6px 0 0">${tx("ที่มา: ข้อมูลสังเกตการณ์ชีวภาพตามฤดูกาล สำนักอุตุนิยมวิทยาญี่ปุ่น (気象庁) ประมวลผลโดย Nihontabi ใกล้ฤดูให้ดูพยากรณ์จริงที่", "Source: JMA seasonal phenological observations (気象庁), processed by Nihontabi. Close to the season check live forecasts at")}: ${links("sakura")} · ${links("maple")}</p></details>`, 0);
    // map: always shown, zoomed to the selected hub; button switches to the whole of Japan
    const legend = S.sk === "sakura" ? [["#8a94a6", "ยังไม่ถึงเวลา", "Not yet"], ["#f7b6cf", "ใกล้บาน", "About to bloom"], ["#f48fb1", "กำลังบาน", "Blooming"], ["#e91e63", "บานเต็มที่", "Full bloom"], ["#ff9800", "ซากุระโปรย", "Falling"]] : [["#8a94a6", "ยังไม่เปลี่ยนสี", "Not yet"], ["#aed581", "เริ่มเปลี่ยนสี", "Turning"], [S.sk === "maple" ? "#d84315" : "#f9a825", "สวยที่สุด", "Peak"], ["#8d6e63", "ใบเริ่มร่วง", "Falling"]];
    const kinds = Object.keys(SKINDS).filter(k => HB.id !== "okinawa" || k === "sakura").map(k => `<button class="chip" aria-pressed="${S.sk === k}" data-act="skind" data-v="${k}">${SKINDS[k].ic} ${tx(SKINDS[k].th, SKINDS[k].en)}</button>`).join("");
    const SC = seaSpotCounts(), smd = S.smode || "jma", hasSp = S.sk === "sakura" && SC.top + SC.other > 0, dot = c => `<span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:${c};border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.25);vertical-align:-1px;margin-right:5px"></span>`;
    const modeBar = hasSp ? `<div class="chips" style="margin-top:8px">${[["jma", tx("สถานีพยากรณ์ JMA", "JMA forecast stations")], ["top100", `Japan Top 100 (${SC.top})`], ["other", tx(`จุดอื่นๆ (${SC.other})`, `Other places (${SC.other})`)], ["all", tx("ดูรวมทั้งหมด", "Show everything")]].map(([k, n]) => `<button class="chip" aria-pressed="${smd === k}" data-act="smode" data-v="${k}">${E(n)}</button>`).join("")}</div>${smd !== "jma" ? `<p class="sub" style="margin:6px 0 0;font-size:12.5px">${E((window.matchMedia && matchMedia("(hover:hover) and (pointer:fine)").matches) ? tx("คลิกจุดบนแผนที่เพื่อดูรูปและรายละเอียด (ชี้เมาส์ค้างเพื่อดูรูปขยาย) วงที่มีตัวเลขคือหลายจุดใกล้กัน คลิกเพื่อซูมเข้า", "Click a dot for its photo and details (hover to enlarge). A circle with a number groups nearby places: click to zoom in.") : tx("แตะจุดเพื่อดูรูปและรายละเอียด วงที่มีตัวเลขคือหลายจุดใกล้กัน แตะเพื่อซูมเข้า", "Tap a dot for its photo and details. A circle with a number groups nearby places: tap to zoom in."))}</p>` : ""}` : "";
    const spLegend = hasSp && smd !== "jma" ? (smd !== "other" ? `<span>${dot("#e91e63")}Top 100</span>` : "") + (smd !== "top100" ? `<span>${dot("#2f80ed")}${E(tx("จุดอื่นๆ", "Other places"))}</span>` : "") : "";
    const spAll = seaSpots(), regList = hasSp && (smd === "top100" || smd === "all") ? `<div style="margin-top:6px"><h3 style="margin:8px 0 4px;font-size:1em">${E(tx("Japan Top 100 แยกตามภูมิภาค (ตามรายการต้นฉบับ)", "Japan Top 100 by region (as in the source list)"))}</h3>` + SREG.map(r => { const ix = spAll.map((s, i) => s.top100 && s.reg === r[0] ? i : -1).filter(i => i >= 0); return ix.length ? `<details class="glass" style="padding:8px 12px;border-radius:12px;margin-top:6px"><summary style="cursor:pointer"><b>${E(tx(r[2], r[3]))}</b> <span class="sub">${E(r[1])} · ${ix.length}</span></summary><ul style="margin:6px 0 0;padding-left:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:4px 10px;font-size:13px">${ix.map(i => `<li><button class="btn sm" style="width:100%;text-align:left;white-space:normal" data-act="spfly" data-v="${i}" data-ph="sp:${i}">${spAll[i].ph && spAll[i].ph.f ? "📷 " : ""}${E(tx(spAll[i].th, spAll[i].en))}<small style="display:block;opacity:.65">${E(spAll[i].area || "")}</small></button></li>`).join("")}</ul></details>` : ""; }).join("") + `</div>` : "";
    const nat = `<section class="glass rv" style="--i:2;padding:12px 16px"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap"><h2 style="margin:0;font-size:1.05em">🗾 ${tx("แผนที่", "Map")} · ${S.sall ? tx("ทั้งญี่ปุ่น", "Whole Japan") : E(pxHubName(HB.id))}</h2><button class="btn sm" data-act="sall">${S.sall ? tx("📍 กลับไปที่ฐานของฉัน", "📍 Back to my base") : tx("🗾 ดูทั้งญี่ปุ่น", "🗾 Show whole Japan")}</button></div>
      <div class="chips" style="margin-top:10px">${kinds}</div>
      <div class="step" style="margin-top:10px${hasSp && (smd === "top100" || smd === "other") ? ";display:none" : ""}"><span class="label">${tx("ดูสถานการณ์ ณ วันที่", "Show status on")}: <b id="seaDateL">${E(doyLab(S.sdate))}</b></span><input type="range" min="1" max="365" value="${S.sdate}" data-sslider style="width:100%"></div>
      ${modeBar}
      <div class="smv" data-init0="1"><div class="smc"></div></div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin:8px 0;font-size:12.5px">${spLegend}${hasSp && (smd === "top100" || smd === "other") ? "" : legend.map(([c, a, b]) => `<span>${seaIcon(S.sk, c, 16)}${tx(a, b)}</span>`).join("")}</div>${regList}
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:14px"><h3 style="margin:0;font-size:1em">${S.sall ? tx("ตารางเมืองทั้งญี่ปุ่น", "Whole-Japan city table") : tx("ตารางเมืองใกล้ฐานของฉัน", "Cities near my base")}</h3><button class="btn sm" data-act="sall">${S.sall ? tx("📍 กลับไปที่ฐานของฉัน", "📍 Back to my base") : tx("🗾 ดูทั้งญี่ปุ่น", "🗾 Show whole Japan")}</button></div><div id="seaTbl" style="margin-top:8px">${seaTable()}</div><p class="mp-note">${tx("ตำแหน่งเมืองเป็นจุดกลางคร่าวๆ", "City positions are approximate.")}</p></section>`;
    return hubSec + nat + `<div id="flwrap">${flowersCard()}</div>`; }
  // short promo for the plans tab: what is in season / coming up for the current hub
  const seasonPromo = () => { if (!SEAS) return ""; const st = seaStation(HUBST[HB.id]); if (!st) return ""; const t = todayDoy(); let best = null;
    for (const k of ["sakura", "maple", "ginkgo"]) { const w = peakWin(st, k); if (!w) continue; let d = w[0] - t; if (d < -(w[1] - w[0])) d += 365; if (!best || d < best.d) best = { k, w, d }; }
    if (!best) return ""; const msg = best.d <= 0 ? tx("กำลังอยู่ในช่วงสวยที่สุด", "Peak time is right now") : tx(`อีกประมาณ ${best.d} วัน`, `in about ${best.d} days`);
    return `<section class="glass rv" style="--i:0;padding:14px 16px;cursor:pointer" data-act="seapromo" data-k="${best.k}" data-t="${best.d <= 0 ? t : best.w[0]}"><div style="display:flex;align-items:center;gap:12px"><div style="font-size:30px">${SKINDS[best.k].ic}</div><div style="min-width:0"><b>${tx(SKINDS[best.k].th, SKINDS[best.k].en)} · ${E(pxHubName(HB.id))}: ${E(doyLab(best.w[0]) + " – " + doyLab(best.w[1]))}</b><div class="sub" style="margin:2px 0 0">${msg} · ${tx("ดูพยากรณ์ทั้งญี่ปุ่น →", "See the whole of Japan →")}</div></div></div></section>`; };
  // ---------- overview infographic map: live vector map underneath; the numbered HTML pins are re-projected onto it
  function initIgMaps() {
    document.querySelectorAll(".igmap[data-j]:not([data-init])").forEach(el => {
      el.setAttribute("data-init", "1"); let J; try { J = JSON.parse(el.dataset.j); } catch (e) { return; }
      mlNear(el).then(() => Promise.all([loadML(), loadMLStyle(mlName("ig"))])).then(([ml, style]) => {
        if (!document.body.contains(el)) return;
        const box = el.querySelector(".igv"), b = new ml.LngLatBounds(); b.extend([J.home[1], J.home[0]]); J.seq.forEach(q => b.extend([q[1], q[0]]));
        const map = new ml.Map({ container: box, style, bounds: b, fitBoundsOptions: { padding: { top: 70, bottom: 50, left: 60, right: 60 }, maxZoom: 12 }, attributionControl: false, cooperativeGestures: true, locale: { "CooperativeGesturesHandler.WindowsHelpText": tx("กด Ctrl + เลื่อนเมาส์เพื่อซูมแผนที่", "Ctrl + scroll to zoom the map"), "CooperativeGesturesHandler.MacHelpText": tx("กด ⌘ + เลื่อนเมาส์เพื่อซูมแผนที่", "⌘ + scroll to zoom the map"), "CooperativeGesturesHandler.MobileHelpText": tx("ใช้สองนิ้วเลื่อนแผนที่", "Use two fingers to move the map") } });
        MLINST.push(map);
        map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right"); map.addControl(new ml.AttributionControl({ compact: true }), "bottom-right"); mlHideAttrib(map);
        const rt = el.querySelector(".igrt2"), KEY = (la, lo) => (+la).toFixed(5) + "," + (+lo).toFixed(5), hk = KEY(J.home[0], J.home[1]), sk = J.seq.map(q => KEY(q[0], q[1]));
        const place = () => { const W = el.clientWidth, H = el.clientHeight, pins = [...el.querySelectorAll(".igpin[data-ll]")], MIN = W < 420 ? 26 : 34;
          const P = pins.map(p => { const [la, lo] = p.dataset.ll.split(",").map(Number), q = map.project([lo, la]); return [q.x, q.y]; }), O = P.map(q => q.slice());
          for (let it = 0; it < 60; it++) { let mv = false; for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) { const dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1], d = Math.hypot(dx, dy) || 0.01; if (d < MIN) { const k = (MIN - d) / 2, ux = d > 0.02 ? dx / d : (b % 2 ? 1 : -1), uy = d > 0.02 ? dy / d : 0.4; P[a][0] -= ux * k; P[a][1] -= uy * k; P[b][0] += ux * k; P[b][1] += uy * k; mv = true; } } if (!mv) break; }
          const at = {}; pins.forEach((p, i) => { const x = P[i][0], y = P[i][1]; at[p.dataset.ll] = [x, y]; p.style.left = x.toFixed(1) + "px"; p.style.top = y.toFixed(1) + "px"; p.style.visibility = x < -10 || y < -10 || x > W + 10 || y > H + 10 ? "hidden" : "";
            const c = p.querySelector(".igpc"); if (c) { c.classList.toggle("pl", x < W / 2); c.classList.toggle("pr", x >= W / 2); c.classList.toggle("pb", y < H * 0.55); c.classList.toggle("pa", y >= H * 0.55); } });
          if (rt) { const seqK = [hk].concat(sk).concat([hk]).filter(k => at[k]); rt.setAttribute("viewBox", "0 0 " + W + " " + H); rt.innerHTML = '<polyline class="igroute" fill="none" points="' + seqK.map(k => at[k][0].toFixed(1) + "," + at[k][1].toFixed(1)).join(" ") + '"/>'; } };
        map.on("load", () => { el.classList.add("live"); place(); });
        map.on("move", place); map.on("resize", place);
        try { new ResizeObserver(() => { map.resize(); place(); }).observe(el); } catch (e) { }
      }).catch(() => { });
    });
  }
  function initDayMaps() {
    for (let i = MLINST.length - 1; i >= 0; i--) { const m = MLINST[i]; if (!document.body.contains(m.getContainer())) { try { m.remove(); } catch (e) { } MLINST.splice(i, 1); } }
    document.querySelectorAll(".dmv[data-j]:not([data-init])").forEach(el => {
      el.setAttribute("data-init", "1"); let J; try { J = JSON.parse(el.dataset.j); } catch (e) { return; } if (!J || J.length < 2) return;
      mlNear(el).then(() => Promise.all([loadML(), loadMLStyle(mlName("dm"))])).then(([ml, style]) => {
        if (!document.body.contains(el)) return;
        const box = el.querySelector(".dmc"), b = new ml.LngLatBounds(); J.forEach(q => b.extend([q.lon, q.lat]));
        const map = new ml.Map({ container: box, style, bounds: b, fitBoundsOptions: { padding: 48, maxZoom: 15 }, attributionControl: false, cooperativeGestures: true, locale: { "CooperativeGesturesHandler.WindowsHelpText": tx("กด Ctrl + เลื่อนเมาส์เพื่อซูมแผนที่", "Ctrl + scroll to zoom the map"), "CooperativeGesturesHandler.MacHelpText": tx("กด ⌘ + เลื่อนเมาส์เพื่อซูมแผนที่", "⌘ + scroll to zoom the map"), "CooperativeGesturesHandler.MobileHelpText": tx("ใช้สองนิ้วเลื่อนแผนที่", "Use two fingers to move the map") } });
        map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right"); map.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-left");
        map.addControl(new ml.AttributionControl({ compact: true }), "bottom-right"); mlHideAttrib(map);
        MLINST.push(map); window.__dmMaps = MLINST;
        try { new ResizeObserver(() => { map.resize(); }).observe(box); } catch (e) { }
        map.on("load", () => {
          map.resize(); map.fitBounds(b, { padding: 48, maxZoom: 15, duration: 0 });
          const feats = []; for (let k = 0; k < J.length - 1; k++) feats.push({ type: "Feature", properties: { m: J[k].m === "transit" ? "t" : "w" }, geometry: { type: "LineString", coordinates: [[J[k].lon, J[k].lat], [J[k + 1].lon, J[k + 1].lat]] } });
          map.addSource("dmroute", { type: "geojson", data: { type: "FeatureCollection", features: feats } });
          map.addLayer({ id: "dm-w", type: "line", source: "dmroute", filter: ["==", ["get", "m"], "w"], paint: { "line-color": "#4f6df0", "line-width": 4, "line-opacity": .9 }, layout: { "line-cap": "round" } });
          map.addLayer({ id: "dm-t", type: "line", source: "dmroute", filter: ["==", ["get", "m"], "t"], paint: { "line-color": "#f06a4e", "line-width": 3.5, "line-dasharray": [2, 1.6] }, layout: { "line-cap": "round" } });
          J.forEach(q => { const e = document.createElement("div"); e.className = "dmpin" + (q.star ? " star" : ""); e.textContent = q.n; const pop = new ml.Popup({ offset: 16, closeButton: false }).setText(q.n + ". " + q.name); new ml.Marker({ element: e }).setLngLat([q.lon, q.lat]).setPopup(pop).addTo(map); });
          el.classList.add("live"); el.dataset.st = "loaded";
        });
        map.on("idle", () => { el.dataset.idle = "1"; });
        map.on("error", e => { try { const msg = String((e && e.error && e.error.message) || e); (window.__dmErr = window.__dmErr || []).push(msg); el.dataset.err = (el.dataset.err || "") + msg.slice(0, 80) + "|"; } catch (x) { } });
      }).catch(() => { el.classList.remove("live"); });
    });
  }
  const nameQ = s => String(s.name || "").replace(EMO, "").trim() + " Japan";
  function legRow(s1, s2) {
    const a = pg(s1.gps), b = pg(s2.gps);
    if (!a || !b) return `<li class="st leg"><div class="st-time"></div><div class="st-rail"></div><div class="st-body"><div class="leg-txt"><span>${ic("train","sm")}ไม่มีพิกัดคำนวณระยะ</span><a class="btn sm" href="${esc(dirUrl(nameQ(s1), nameQ(s2), "transit"))}" target="_blank" rel="noopener">ดูเส้นทางจริง</a></div></div></li>`;
    const L = legOf(a, b); if (L.mode === "same") return "";
    const o = a.join(","), d = b.join(",");
    const txt = L.mode === "walk" ? `${ic("walk","sm")}<b>เดิน ~${L.min} นาที</b><span>${fmtKm(L.road)}</span>`
      : L.mode === "either" ? `${ic("walk","sm")}<b>เดิน ~${L.min} นาที</b><span>${fmtKm(L.road)} · ค่อนข้างไกล ขึ้นรถ/รถไฟสั้นๆ ก็ได้</span>`
      : `${ic("train","sm")}<b>ต้องนั่งรถไฟ/รถ</b><span>ห่างเส้นตรง ${fmtKm(L.km)}</span>`;
    return `<li class="st leg"><div class="st-time"></div><div class="st-rail"></div><div class="st-body"><div class="leg-txt ${L.mode}">${txt}<a class="btn sm" href="${esc(dirUrl(o, d, L.mode === "transit" ? "transit" : "walking"))}" target="_blank" rel="noopener">ดูเส้นทางจริง</a></div></div></li>`;
  }
  // ---------- user edits on a ready-made plan day: remove stops, add stops from other cities, swap the whole day
  function userEditDay(op) {
    const p = cur(); if (!p) return; const d = applyPassOpt(p, planDays(p))[S.day]; if (!d || d.extra) return;
    const base = rawDays(p).find(x => x.n === d.n); if (!base) return; const E0 = EDITS[p.id] = EDITS[p.id] || {}; let e = E0[d.n];
    if (e && e.stops && op.t !== "swap") { e = copyOf(e); editOp(e, op); } // an older full copy: keep changing the copy
    else { const L = e && !e.stops && e.b === dayKey(base) && op.t !== "swap" ? e.ops.slice() : [], z = L[L.length - 1]; if (op.t === "shift" && z && z.t === "shift") { L.pop(); if (z.v + op.v) L.push({ t: "shift", v: z.v + op.v }); } else L.push(op); e = { b: dayKey(base), ops: L }; }
    if (e.ops && !e.ops.length) delete E0[d.n]; else E0[d.n] = e; saveEdits(); applyEdits(); render();
  }
  function dayEditPanel(p, d) {
    if (d.extra) return `<p class="sub" style="margin:8px 0 0">วันเสริมแก้ไขไม่ได้ — ลดจำนวนวันด้วยปุ่ม − แทน</p>`;
    const m = S.dpick && MOD[S.dpick];
    const head = `<div class="actions" style="margin-top:10px"><button class="btn" data-act="dpgo" data-v="add">+ เพิ่มสถานที่จากเมืองอื่น</button><button class="btn" data-act="dpgo" data-v="swap">เปลี่ยนเมืองของวันนี้</button></div><p class="sub" style="margin:6px 0 0">ไม่อยากไปจุดไหน กด “× เอาออก” ที่จุดนั้น · กดปุ่มด้านบนเพื่อไปเลือกจากหน้าเมือง · การแก้ไขเก็บในเบราว์เซอร์ของคุณเท่านั้น และกด “คืนค่าเดิม” ได้</p>`;
    if (S.dpMode === "add" && m) return head + `<div class="glass" style="margin-top:10px"><p style="margin:0"><b>เลือกสถานที่จาก ${E(shortT(m))}</b> <span class="sub">แตะเพื่อเพิ่มต่อท้ายวันนี้</span></p><div class="chips" style="margin-top:10px">${(() => { const an = (d.stops || []).filter(x => pg(x.gps)).slice(-1).map(x => pg(x.gps))[0] || UENO; return ((m.day && m.day.stops) || []).concat(m.more || []).map((st, k) => ({ st, k, km: pg(st.gps) ? hav(an, pg(st.gps)) : 999 })).sort((a, b) => a.km - b.km).map(({ st, k, km }) => `<button class="chip" data-act="dpadd" data-v="${k}">+ ${E(st.name)}${km < 999 ? " · ~" + estTravelMin(km) + " นาที" : ""}</button>`).join(""); })()}</div><div class="actions"><button class="btn" data-act="dpgo" data-v="add">เลือกเมืองอื่น</button><button class="btn pri" data-act="dpdone">เสร็จแล้ว</button></div></div>`;
    return head;
  }
  // ---------- reachable suggestions when changing a day / adding a stop
  const estTravelMin = k => Math.round(k <= 12 ? k * 3.5 + 8 : k <= 60 ? k * 1.5 + 15 : k * 0.55 + 40);
  const modCenter = m => { if (m._ctr !== undefined) return m._ctr; const pts = ((m.day && m.day.stops) || []).map(x => pg(x.gps)).filter(Boolean); if (!pts.length) return m._ctr = null;
    const mla = pts.map(x => x[0]).sort((a, b) => a - b)[pts.length >> 1], mlo = pts.map(x => x[1]).sort((a, b) => a - b)[pts.length >> 1], near = pts.filter(x => hav(x, [mla, mlo]) < 40);
    return m._ctr = [near.reduce((a, x) => a + x[0], 0) / near.length, near.reduce((a, x) => a + x[1], 0) / near.length]; };
  function dpAnchor() {
    const p = PLANS.find(x => x.id === S.planId); if (!p) return { pt: UENO, label: HB.short };
    const days = applyPassOpt(p, planDays(p)), di = S.dpDay || 0, d = S.dpMode === "add" ? days[di] : days[di - 1];
    const st = d ? (d.stops || []).filter(x => pg(x.gps)) : [];
    return st.length ? { pt: pg(st[st.length - 1].gps), label: st[st.length - 1].name } : { pt: UENO, label: HB.short };
  }
  function dpRank() {
    const an = dpAnchor(), cur = (() => { const p = PLANS.find(x => x.id === S.planId); const d = p && applyPassOpt(p, planDays(p))[S.dpDay || 0]; return d && d.mod; })();
    const list = MODS.filter(m => (m.kind === "daytrip" || m.kind === "city") && modCenter(m)).map(m => { const k = hav(an.pt, modCenter(m)); return { m, k, min: estTravelMin(k) }; }).filter(x => x.m.id !== cur).sort((a, b) => a.k - b.k);
    return { an, list };
  }
  // ---------- "most worth visiting": rating-based when real ratings exist, else a simple fit score
  const HOTELS = JSON.parse(document.getElementById("hotels").textContent);
  const hotelCity = id => HOTELS.cities.find(c => c.mods.includes(id));
  const hotelBook = (c, h) => "https://www.booking.com/searchresults.html?ss=" + encodeURIComponent(h.n.replace(/\(.*?\)/g, "").trim() + " " + c.th);
  const hotelLine = mid => { const c = mid && hotelCity(mid); if (!c) return ""; S.hsel = S.hsel || {}; const sel = S.hsel[c.id], h = sel && c.items.find(x => x.n === sel);
    if (h) return `<div class="wide"><dt>ที่พักที่เลือก</dt><dd>${E(h.n)}${typeof h.s === "number" ? " · " + h.s + "/10" : ""}${h.p ? " · ~" + thb(h.p) + "/ห้อง/คืน" : ""}</dd></div>`;
    return MOD[mid] && MOD[mid].overnight ? `<div class="wide"><dt>ที่พัก</dt><dd class="sub">ยังไม่เลือก — เลือกจาก 5 อันดับที่แท็บราคา (${E(c.th)})</dd></div>` : ""; };
  const CRATE = JSON.parse(document.getElementById("crate").textContent), CR = CRATE.items || {};
  const hasRatings = Object.values(CR).some(x => typeof x.rating === "number");
  const cityScore = m => { const r = CR[m.id], fit = mscore(m, S.month) * 4;
    if (r && typeof r.rating === "number") return r.rating * 10 + Math.log10(Math.max(10, r.reviews || 100)) * 5 + fit;
    const st = ((m.day && m.day.stops) || []).filter(x => x.star).length, ph = ((m.day && m.day.stops) || []).filter(x => phOf(x.name)).length, ev = typeof EVENTS !== "undefined" ? EVENTS.filter(e => e.city === m.id).length : 0;
    return 40 + fit + Math.min(st, 5) * 1.5 + Math.min(ph, 6) + Math.min(ev, 3) * 1.5; };
  const planScoreTop = p => { const ids = p.days.map(d => modOfDay(d)).filter(id => id && MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure"); if (!ids.length) return 0;
    return ids.reduce((a, id) => a + cityScore(MOD[id]), 0) / ids.length + (S.themes.length ? score(p) * 3 : 0); };
  // ---------- day timing check: start / finish / back at Ueno, with suggestions
  const tmStr = m => String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(Math.round(m % 60)).padStart(2, "0");
  const tmNum = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "").trim()); return m ? +m[1] * 60 + +m[2] : null; };
  // English mode translates the data before the page reads it. thOf gives back the Thai source of a text that is also read as data (length of stay, "next day", pass of the day);
  // a text the page has replaced since then is returned as it is.
  const parseDur = t => { t = String(t || ""); let mins = 0, got = false; const h = /(\d+(?:\.\d+)?)(?:\s*[–-]\s*(\d+(?:\.\d+)?))?\s*ชม/.exec(t); if (h) { mins += (h[2] ? (+h[1] + +h[2]) / 2 : +h[1]) * 60; got = true; }
    const n = /(\d+)(?:\s*[–-]\s*(\d+))?\s*นาที/.exec(t); if (n) { mins += n[2] ? (+n[1] + +n[2]) / 2 : +n[1]; got = true; } return got ? mins : 60; };
  const NIGHT_RE = /(?:^|[^ถ])ไฟ|night|evening|illumination|light-?up|ยามค่ำ|กลางคืน|night|izakaya|อิซากายะ|ซาเก|บาร์|ไนต์|yokocho|golden gai|sky|ชมวิวตอนเย็น/i;
  function dayTiming(d) {
    const cut = (d.stops || []).findIndex(x => /^วันถัดไป/.test(String(thOf(x, "time") || "")));
    const st = (d.stops || []).slice(0, cut >= 0 ? cut : undefined).filter(x => tmNum(x.time) != null && !/ทางเลือก/.test(thOf(x, "name") || ""));
    if (st.length < 2 || d.mod === "arrival" || d.mod === "departure" || /^\s*(ถึงโตเกียว|วันกลับ|วันแรก \(ถึง)|ช้อปของฝากสุดท้าย|เช็คเอาท์|check-?out/i.test(thOf(d, "title") || "")) return null;
    const first = Math.min(...st.map(x => tmNum(x.time))), end = Math.max(...st.map(x => tmNum(x.time) + parseDur(thOf(x, "dur")))), lastStart = Math.max(...st.map(x => tmNum(x.time)));
    const mid = d.mod && MOD[d.mod]; let far = mid ? ((mid.fromUeno && mid.fromUeno.minutes) || 0) : 0; if (!far) { const g = pg((st.find(x => pg(x.gps)) || {}).gps); far = g ? estTravelMin(hav(UENO, g)) : 0; } const back = end + (far > 60 ? far : 25);
    const night = st.some(x => tmNum(x.time) >= 17 * 60 + 30) || st.some(x => NIGHT_RE.test((thOf(x, "name") || "") + " " + (thOf(x, "hi") || "")));
    const overnight = (d.stops || []).some(x => /^วันถัดไป/.test(String(thOf(x, "time") || "")));
    const tips = [], act = [];
    if (first < 8 * 60) tips.push(far >= 150 ? "ออกเช้ามากเพราะเมืองไกล — ปกติสำหรับวันนี้" : "เริ่มเช้าเกินไป แนะนำเริ่มราว 09:00"), far < 150 && act.push(["+60", "เลื่อนเริ่มช้าลง 1 ชม."]);
    if (first > 11 * 60 && !night && far < 120) tips.push("เริ่มสายไปหน่อย เวลาเที่ยวจะน้อย แนะนำเริ่ม 09:00–10:00"), act.push(["-60", "เลื่อนเริ่มเร็วขึ้น 1 ชม."]);
    if (!night && end < 16 * 60 + 30 && (back < 18 * 60 + 30 || overnight)) tips.push(`จบกิจกรรมเร็ว (~${tmStr(end)}) ช่วงเย็นว่าง${lastStart <= 15 * 60 + 30 ? " — จุดสุดท้ายเริ่มแค่ " + tmStr(lastStart) : ""} แนะนำเพิ่มสถานที่ใกล้เคียงช่วงเย็น หรือเลื่อนเริ่มสายขึ้น`), act.push(["+60", "เลื่อนเริ่มช้าลง 1 ชม."]);
    if (!night && !overnight && back > 21 * 60 + 30) tips.push(`กลับถึง ${HB.short} ดึก (~${tmStr(back)}) แนะนำเริ่มเร็วขึ้นหรือตัดจุดท้าย`), act.push(["-60", "เลื่อนเริ่มเร็วขึ้น 1 ชม."]);
    if (night && !overnight && back > 21 * 60 + 30) tips.push(`กลับถึง ${HB.short} ราว ${tmStr(back)} — ดึกได้เพราะมีกิจกรรมช่วงเย็น/กลางคืน ตรวจรถไฟขบวนสุดท้าย`);
    const okTxt = !tips.length ? "เวลากำลังดี" : "";
    const lastTrain = !overnight && far >= 75 && !tips.some(x => /ขบวนสุดท้าย/.test(x)) ? far : 0; // far day trip: remind to look up the last train/bus back (no timetable data here)
    const sight = st.reduce((a, x) => a + parseDur(thOf(x, "dur")), 0);
    return { first, end, back, sight, overnight, tips, act: act.filter((x, i, a) => a.findIndex(y => y[0] === x[0]) === i), okTxt, lastTrain };
  }
  function timingNote(d, edit) {
    const t = dayTiming(d); if (!t) return "";
    return `<div class="note"><span>เวลา</span><p>เริ่ม ${tmStr(t.first)} · จบกิจกรรม ~${tmStr(t.end)} · ${t.overnight ? "ค้างคืนที่เมืองนี้ (ช่วงวันแรก)" : "ถึง " + HB.short + " ~" + tmStr(t.back)}${t.okTxt ? " ✓ " + t.okTxt : ""}<br><span class="sub">รวมเวลาที่แต่ละจุดควรใช้ ~${(t.sight / 60).toFixed(1).replace(/\.0$/, "")} ชม. · ที่เหลือเป็นเดินทาง/พักกิน/เว้นว่าง ~${(Math.max(0, t.end - t.first - t.sight) / 60).toFixed(1).replace(/\.0$/, "")} ชม.</span>${t.tips.length ? "<br>" + t.tips.map(E).join("<br>") : ""}${t.lastTrain ? "<br>🚃 " + E(tx(`วันนี้ไปไกลจาก ${HB.short}: ดูเวลารถไฟ/รถบัสเที่ยวกลับรอบสุดท้ายก่อนออกเดินทาง (เช่น ใน Google Maps) แล้วเผื่อเวลาไว้`, `Long day trip from ${HB.short}: look up the last train/bus back before you set out (e.g. in Google Maps) and leave a margin`)) : ""}${edit && t.act.length ? `<br>${t.act.map(([v, l]) => `<button class="btn sm" data-act="shifttime" data-v="${v}">${l}</button>`).join(" ")}` : ""}</p></div>`;
  }
  function importPlan(id) {
    const p = PLANS.find(x => x.id === id); if (!p) return;
    // a day built on a city module keeps that module (so swap/add still work); any other day is copied as it is in the plan
    const ids = p.days.map(d => d.mod && hasMod(d.mod) ? d.mod : ensurePlanDay("pd~" + p.id + "~" + d.n) ? "pd~" + p.id + "~" + d.n : null), skipped = ids.filter(x => !x).length, list = ids.filter(Boolean);
    const d0 = p.days[0] || {}, dz = p.days[p.days.length - 1] || {};
    const arrLike = /arriv|ถึง|สนามบิน|Airport|KIX|NRT|HND|ITM|FUK|CTS|OKA|NGO|SDJ|วันแรก/i.test((thOf(d0, "title") || "") + " " + (thOf(d0, "area") || "")), depLike = /departure|วันกลับ|สนามบิน|Airport|เช็คเอาท์|ของฝากสุดท้าย|เที่ยวบินกลับ/i.test((thOf(dz, "title") || "") + " " + (thOf(dz, "area") || ""));
    if (list[0] !== "arrival" && !arrLike && hasMod("arrival")) list.unshift("arrival"); if (list[list.length - 1] !== "departure" && !depLike && hasMod("departure")) list.push("departure");
    const prev = TRIP; TRIP = { days: list.map(x => ({ opts: [x], pick: 0 })) }; S.tday = 0; S.tripUndo = TRIPMINE && prev && prev.days && prev.days.length ? 1 : 0; if (S.tripUndo) store.set("tripPrev", prev);
    S.importNote = tx(`คัดลอกจาก “${p.title}” แล้ว${skipped ? " (ข้าม " + skipped + " วันที่อ่านไม่ได้)" : ""} ปรับต่อได้เลย`, `Copied from “${pen(p, "title")}”${skipped ? " (" + skipped + " unreadable days skipped)" : ""}. You can edit from here`); saveTrip(); render();
  }
  const dpBanner = () => !S.dpMode ? "" : `<section class="glass selbar rv" style="--i:0"><div class="sec-h"><h2>${S.dpMode === "swap" ? "เลือกเมืองที่จะใช้แทนวันที่ " : "เลือกเมืองที่จะเพิ่มสถานที่ให้วันที่ "}${(S.dpDay || 0) + 1}</h2><span class="aside">${E((PLANS.find(p => p.id === S.planId) || {}).title || "")}</span></div><p class="sub" style="margin:6px 0 0">แตะปุ่ม “${S.dpMode === "swap" ? "ใช้เมืองนี้" : "เลือกสถานที่จากเมืองนี้"}” ที่การ์ดเมืองด้านล่าง (ใช้ตัวกรองแนว/Pass/เดือนได้เหมือนเดิม)</p>${(() => { const r = dpRank(), near = r.list.filter(x => x.min <= 90).slice(0, 8); return `<p style="margin:10px 0 4px"><b>ไปต่อได้จริงจาก ${E(r.an.label)}</b> <span class="sub">(ประมาณเวลาเดินทาง ไม่ใช่ตารางจริง)</span></p><div class="chips">${near.length ? near.map(x => `<button class="chip" data-act="dppick" data-id="${esc(x.m.id)}">${E(shortT(x.m))} · ~${x.min} นาที</button>`).join("") : '<span class="sub">ไม่มีเมืองในระยะ ~90 นาที — ดูรายการด้านล่าง</span>'}</div><div class="chips" style="margin-top:8px"><button class="chip" aria-pressed="${S.dpNear !== false}" data-act="dpnear">แสดงเฉพาะที่ไปต่อได้ (≤ 90 นาที)</button></div>`; })()}<div class="actions"><button class="btn" data-act="dpcancel">ยกเลิก กลับไปแพลน</button></div></section>`;
  const dpBtn = m => !S.dpMode ? "" : `<div class="actions" style="margin-top:8px"><button class="btn pri" data-act="dppick" data-id="${esc(m.id)}">${S.dpMode === "swap" ? "ใช้เมืองนี้แทนวันที่ " + ((S.dpDay || 0) + 1) : "เลือกสถานที่จากเมืองนี้"}</button><span class="sub" style="align-self:center">${(() => { const c = modCenter(m), an = dpAnchor(); return c ? "~" + estTravelMin(hav(an.pt, c)) + " นาทีจาก " + E(an.label) : ""; })()}</span></div>`;
  // a place already visited on an earlier day of the same trip (same spot within 80 m): said on the stop, so nobody goes twice by accident
  const seenOn = (s, days, di) => { const g = pg(s.gps); if (!g || !days || !di || /station|สถานี|airport|สนามบิน|hotel|โรงแรม|ที่พัก|บัสเทอร์มินัล|bus terminal/i.test(String(thOf(s, "name") || ""))) return 0; for (let k = 0; k < di; k++) if ((days[k].stops || []).some(x => { const q = pg(x.gps); return q && hav(g, q) < 0.08 && !/station|สถานี|airport|สนามบิน|hotel|โรงแรม|ที่พัก/i.test(String(thOf(x, "name") || "")); })) return k + 1; return 0; };
  const stopsHtml = (d, ed, days, di) => { const st = d.stops || [], out = [];
    st.forEach((s, i) => { out.push(stopItem(s, i + 3, i + 1, ed, seenOn(s, days, di))); if (i < st.length - 1) out.push(legRow(s, st[i + 1])); }); return out.join(""); };
  function dayMap(d) {
    const ids = String(d.mid || "").split("+");
    if (ids.length === 2 && MOD[ids[0]] && MOD[ids[1]] && (d.stops || []).some(x => x.c !== undefined)) {
      const parts = []; let off = 0;
      ids.forEach((id, k) => { const st = d.stops.filter(x => x.c === k); if (!st.length) return;
        parts.push(dayMap1({ mid: id, stops: st, _off: off, _label: "แผนที่ช่วงที่ " + (k + 1) + ": " + shortT(MOD[id]) })); off += st.length; });
      const pm = pairMin(ids[0], ids[1]);
      return parts.join(`<p class="combo-link">${ic("train", "sm")} ${E(shortT(MOD[ids[0]]))} → ${E(shortT(MOD[ids[1]]))}${pm ? " · นั่งรถไฟ ~" + pm + " นาที" : ""}</p>`);
    }
    return dayMap1(d);
  }
  // ---------- trip overview: numbered map of the cities visited + one-line-per-day table (built from each day's own data)
  function daysInfo(days) {
    const isEndMod = id => id && MOD[id] && (MOD[id].kind === "arrival" || MOD[id].kind === "departure");
    const SKIPN = /สถานี|มื้อ|รถ|ฝากกระเป๋า|เช็ค|สนามบิน|กลับ|ซื้อของฝาก|โรงแรม|ที่พัก|station|airport|lunch|dinner|check|terminal|bus |luggage|leave bags|\bhotels?\b|\breturn|souvenir shopping|\btrain\b/i;
    const clean = n => String(n || "").replace(EMO, "").replace(/\s*[(（].*$/, "").replace(/^[\s·\-–:]+/, "").trim();
    return days.map((d, i) => {
      let id = null; try { id = modOfDay(d); } catch (e) { }
      const end = isEndMod(id) || (d.mod && /arrival$|departure$/.test(String(d.mod)));
      const st = (d.stops && d.stops.length ? d.stops : (id && MOD[id] ? ((modDay(MOD[id]) || {}).stops || []) : [])).filter(x => x && x.name);
      const real = st.filter(x => !SKIPN.test(thOf(x, "name"))), pickS = real.filter(x => x.star).concat(real.filter(x => !x.star)).slice(0, 3);
      const city = id && !end && MOD[id] ? shortT(MOD[id]).split(/[:：(（]/)[0].trim() : (d.area ? String(d.area).replace(/\s*[(（].*$/, "").trim() : String(d.title || "").split(/[:：→]/)[0].trim());
      const pts = st.map(x => pg(x.gps)).filter(Boolean); let ll = null;
      if (pts.length) { const la = pts.map(q => q[0]).sort((a, b) => a - b), lo = pts.map(q => q[1]).sort((a, b) => a - b), m = [la[la.length >> 1], lo[lo.length >> 1]], near = pts.filter(q => hav(q, m) < 40); ll = [near.reduce((a, q) => a + q[0], 0) / near.length, near.reduce((a, q) => a + q[1], 0) / near.length]; }
      else if (id && !end && MOD[id]) { try { ll = modCenter(MOD[id]); } catch (e) { } }
      return { n: i + 1, id, end: end && !pickS.length, city: city.slice(0, 40), hl: pickS.map(x => clean(x.name).slice(0, 26)).filter(Boolean).join(" · "), hlList: pickS.map(x => ({ name: clean(x.name).slice(0, 30), raw: x.name })), stops: real, desc: (id && MOD[id] && MOD[id].pitch ? String(MOD[id].pitch).split(/[.。]\s|\n/)[0] : String(d.title || "")).slice(0, 130), ll };
    });
  }
  // ---------- infographic overview (journey path, not a real map): one node per day, hover/tap = photo collage + short description
  const IG_ICONS = [[/ปราสาท|castle|城/i, "🏯"], [/ศาล|shrine|temple|วัด|神社|寺|jinja|-ji\b/i, "⛩️"], [/ซากุระ|sakura|cherry|花見/i, "🌸"], [/ใบไม้|momiji|autumn|foliage|紅葉/i, "🍁"], [/ออนเซ็น|onsen|温泉|bath/i, "♨️"], [/ตลาด|market|ราเมง|ramen|sushi|กิน|food|izakaya|ซูชิ/i, "🍜"], [/ช้อป|shop|ห้าง|depachika|mall|outlet|don quijote/i, "🛍️"], [/พิพิธภัณฑ์|museum|ghibli|aquarium|zoo/i, "🏛️"], [/หอ|tower|skytree/i, "🗼"], [/ภูเขา|mount|fuji|ฟูจิ|山|alp|ropeway|กระเช้า/i, "🗻"], [/ทะเล|beach|bay|coast|island|เกาะ|ท่าเรือ|port|ทะเลสาบ|lake|หาด/i, "🌊"], [/สวน|park|garden|庭園|園|forest|valley|ป่า/i, "🌳"], [/ไนต์|night|bar|ยามค่ำ|illumination|ไฟ/i, "🌙"], [/สนามบิน|airport|terminal|ถึง/i, "✈️"]];
  const igIcon = t => { const x = IG_ICONS.find(([re]) => re.test(String(t))); return x ? x[1] : "📍"; };
  // reference cities drawn faintly on the infographic map so people can tell where things are
  const IG_REF = [["Sapporo", 43.06, 141.35, 1], ["Hakodate", 41.77, 140.73], ["Aomori", 40.82, 140.74], ["Akita", 39.72, 140.10], ["Morioka", 39.70, 141.15], ["Sendai", 38.26, 140.88, 1], ["Yamagata", 38.24, 140.36], ["Fukushima", 37.76, 140.47], ["Niigata", 37.92, 139.04, 1], ["Nikko", 36.75, 139.60], ["Tokyo", 35.68, 139.76, 1], ["Yokohama", 35.44, 139.64, 1], ["Hakone", 35.23, 139.10], ["Fuji", 35.36, 138.73], ["Nagano", 36.65, 138.18], ["Matsumoto", 36.24, 137.97], ["Kanazawa", 36.56, 136.66, 1], ["Takayama", 36.14, 137.25], ["Nagoya", 35.18, 136.91, 1], ["Kyoto", 35.01, 135.77, 1], ["Osaka", 34.69, 135.50, 1], ["Nara", 34.69, 135.80], ["Kobe", 34.69, 135.20, 1], ["Himeji", 34.82, 134.69], ["Okayama", 34.66, 133.92], ["Hiroshima", 34.39, 132.46, 1], ["Fukuoka", 33.59, 130.40, 1], ["Nagasaki", 32.75, 129.88, 1], ["Kumamoto", 32.80, 130.71], ["Kagoshima", 31.60, 130.56], ["Beppu", 33.28, 131.49], ["Matsuyama", 33.84, 132.77], ["Takamatsu", 34.34, 134.04], ["Wakayama", 34.23, 135.17], ["Shizuoka", 34.98, 138.38], ["Mito", 36.37, 140.45], ["Kamakura", 35.32, 139.55], ["Asahikawa", 43.77, 142.36], ["Otaru", 43.19, 141.00], ["Kushiro", 42.98, 144.38]];
  const igXY = (lat, lon) => [31.5478 * lon - 4069.97, -39.9442 * lat + 1829.815];
  function infoTrip(daysIn) {
    const days = (daysIn || []).filter(Boolean); if (days.length < 2) return "";
    const info = daysInfo(days); if (!info.some(x => !x.end)) return "";
    const photosOf = x => (x.stops || []).map(st => { const ph = phOf(st.name); return ph && ph.f ? { f: ph.f, n: String(st.name).replace(EMO, "").replace(/\s*[(（].*$/, "").trim().slice(0, 24) } : null; }).filter(Boolean).slice(0, 3);
    const cards = info.map(x => { const ph = x.end ? [] : photosOf(x), label = x.end ? "วันเดินทาง" : x.city;
      const collage = ph.length ? `<div class="igcol n${ph.length}">${ph.map(q => `<figure><img loading="lazy" decoding="async" src="${esc(q.f)}" alt="${E(q.n)}"><figcaption>${E(q.n)}</figcaption></figure>`).join("")}</div>` : `<div class="igcol n0"><span>${x.end ? "✈️" : igIcon(x.city + " " + x.hl)}</span></div>`;
      return { ph, label, html: `<div class="igc" role="tooltip">${collage}<b>วัน ${x.n} · ${E(label)}</b><p>${E(x.end ? "วันมาถึงหรือวันกลับ เผื่อเวลาเดินทางและเช็กอิน" : (x.desc || x.hl))}</p>${x.end ? "" : `<ul>${(x.hlList || []).slice(0, 4).map(h => `<li>${igIcon(h.raw)} ${E(h.name)}</li>`).join("")}</ul>`}</div>` }; });
    const nodes = info.map((x, i) => {
      const c = cards[i], first = c.ph[0], chips = x.end ? "" : (x.hlList || []).slice(0, 3).map(h => `<span class="igchip">${igIcon(h.raw)} ${E(h.name)}</span>`).join("");
      return `<div class="ign ${i % 2 ? "r" : "l"}${x.end ? " end" : ""}" tabindex="0" data-act="igtoggle" data-ig="${i}"><span class="igdot"><b>${x.n}</b></span><div class="igbub">${first && !x.end ? `<img class="igth" loading="lazy" decoding="async" src="${esc(first.f)}" alt="">` : `<span class="igth ig-emo">${x.end ? "✈️" : igIcon(x.city + " " + x.hl)}</span>`}<div class="igtx"><b>${E(c.label)}</b>${chips ? `<div class="igchips">${chips}</div>` : ""}</div></div>${c.html}</div>`;
    }).join("");
    // ----- stylised location map (Japan outline, zoomed to the places in this trip), pins spread apart, whole-Japan locator inset
    let map = "";
    try {
      const base = HB.coord, pts = info.filter(x => x.ll && !x.end);
      if (pts.length && base && JPMAP && JPMAP.d) {
        const P = ll => igXY(ll[0], ll[1]), all = [base].concat(pts.map(q => q.ll)).map(P), xs = all.map(q => q[0]), ys = all.map(q => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        let vw = Math.max(x1 - x0, 60) * 1.7, vh = Math.max(y1 - y0, 60) * 1.7;
        if (vw / vh > 1.25) vh = vw / 1.25; else if (vh / vw > 1.4) vw = vh / 1.4;
        vw = Math.max(vw, 110); vh = Math.max(vh, 110);
        const vx = cx - vw / 2, vy = cy - vh / 2, asp = vw / vh, pc = ll => { const q = P(ll); return [((q[0] - vx) / vw * 100), ((q[1] - vy) / vh * 100)]; };
        const groups = {}; pts.forEach(q => { const k = q.ll.map(v => v.toFixed(2)).join(","); (groups[k] = groups[k] || { ll: q.ll, idx: [], ns: [], city: q.city }).idx.push(q.n - 1); groups[k].ns.push(q.n); });
        const G = Object.values(groups), homeP = pc(base);
        // spread overlapping pins apart (work in a space where x is scaled by the aspect ratio so distances are isotropic)
        const T = G.map(g => { const q = pc(g.ll); return [q[0] * asp, q[1]]; }), O = T.map(q => q.slice()), H = [homeP[0] * asp, homeP[1]], MIN = 8.5;
        for (let it = 0; it < 80; it++) { let moved = false;
          for (let a = 0; a < T.length; a++) {
            for (let b = a + 1; b < T.length; b++) { const dx = T[b][0] - T[a][0], dy = T[b][1] - T[a][1], d = Math.hypot(dx, dy) || 0.01; if (d < MIN) { const push = (MIN - d) / 2, ux = dx / d || (Math.random() - .5), uy = dy / d || (Math.random() - .5); T[a][0] -= ux * push; T[a][1] -= uy * push; T[b][0] += ux * push; T[b][1] += uy * push; moved = true; } }
            const hx = T[a][0] - H[0], hy = T[a][1] - H[1], hd = Math.hypot(hx, hy) || 0.01; if (hd < MIN * 1.25) { const push = MIN * 1.25 - hd; T[a][0] += hx / hd * push; T[a][1] += hy / hd * push; moved = true; }
            T[a][0] = Math.max(3 * asp, Math.min(97 * asp, T[a][0])); T[a][1] = Math.max(4, Math.min(96, T[a][1]));
          }
          if (!moved) break; }
        const pos = T.map(q => [q[0] / asp, q[1]]);
        const order = []; G.forEach((g, gi) => { g.idx.forEach(k => { order[k] = gi; }); });
        const seq = []; order.forEach(gi => { if (gi != null && seq[seq.length - 1] !== gi) seq.push(gi); });
        const routePts = [homeP].concat(seq.map(gi => pos[gi])).concat([homeP]).map(q => q[0].toFixed(2) + "," + q[1].toFixed(2)).join(" ");
        const near = (a, b) => Math.hypot((a[0] - b[0]) * asp, a[1] - b[1]) < 9;
        const taken = pos.concat([homeP]);
        const ref = IG_REF.map(r => ({ n: r[0], big: !!r[3], pc: pc([r[1], r[2]]) })).filter(r => r.pc[0] > 2 && r.pc[0] < 98 && r.pc[1] > 3 && r.pc[1] < 97 && !taken.some(pp => near(pp, r.pc))).sort((a, b) => (b.big ? 1 : 0) - (a.big ? 1 : 0)).filter((r, i, a) => a.findIndex(o => near(o.pc, r.pc) && o !== r) === -1 || a.findIndex(o => near(o.pc, r.pc)) === i).slice(0, 12);
        const refH = ref.map(r => `<span class="igref${r.big ? " big" : ""}" style="left:${r.pc[0].toFixed(1)}%;top:${r.pc[1].toFixed(1)}%"><i></i>${E(r.n)}</span>`).join("");
        const pinH = G.map((g, gi) => { const q = pos[gi], c = cards[g.idx[0]], left = q[0] < 50, below = q[1] < 55; return `<span class="igpin" tabindex="0" data-ig="${g.idx.join(",")}" data-act="igpin" data-ll="${g.ll[0].toFixed(5)},${g.ll[1].toFixed(5)}" style="left:${q[0].toFixed(1)}%;top:${q[1].toFixed(1)}%">${g.ns[0]}${g.ns.length > 1 ? "<i>+" + (g.ns.length - 1) + "</i>" : ""}<em>${E(g.city)}</em><span class="igpc ${left ? "pl" : "pr"} ${below ? "pb" : "pa"}">${c.html}</span></span>`; }).join("");
        const homeH = `<span class="igpin home" data-ll="${base[0].toFixed(5)},${base[1].toFixed(5)}" style="left:${homeP[0].toFixed(1)}%;top:${homeP[1].toFixed(1)}%">🏠<em>ฐาน ${E(HB.short)}</em></span>`;
        // which regions of Japan this trip covers (readable caption instead of tiny labels) + a plain silhouette locator
        const REG = [["ฮอกไกโด", 43.3, 142.8], ["โทโฮคุ", 39.2, 140.6], ["คันโต", 36.0, 139.8], ["ชูบุ", 36.2, 137.5], ["คันไซ", 34.8, 135.5], ["ชูโงกุ", 34.8, 132.7], ["ชิโกกุ", 33.7, 133.5], ["คิวชู", 32.9, 130.8]];
        const regOf = ll => REG.map(r => ({ n: r[0], d: Math.hypot(ll[0] - r[1], (ll[1] - r[2]) * 0.82) })).sort((a, b) => a.d - b.d)[0].n;
        const regCount = {}; pts.forEach(q => { const r = regOf(q.ll); regCount[r] = (regCount[r] || 0) + 1; });
        const regs = Object.keys(regCount).sort((a, b) => regCount[b] - regCount[a]).slice(0, 3);
        const capH = `<div class="igcap">📍 ภาค${regs.map(E).join(" · ")}</div>`;
        const IW = 536, IH = 592, jr = [vx, vy, vw, vh];
        const inset = `<svg class="iginset" viewBox="0 0 ${IW} ${IH}" aria-label="ตำแหน่งในญี่ปุ่น"><path d="${JPMAP.d}" class="igland"/><rect x="${Math.max(0, jr[0]).toFixed(0)}" y="${Math.max(0, jr[1]).toFixed(0)}" width="${Math.min(IW, jr[2]).toFixed(0)}" height="${Math.min(IH, jr[3]).toFixed(0)}" fill="rgba(240,106,146,.35)" stroke="#f06a92" stroke-width="9"/></svg>`;
        const igJ = JSON.stringify({ home: base, seq: seq.map(gi => G[gi].ll) });
        map = `<div class="igmapw"><div class="igmap" data-j="${esc(igJ)}" style="aspect-ratio:${vw.toFixed(1)}/${vh.toFixed(1)}"><div class="igv"></div><svg class="igrt2" preserveAspectRatio="none" aria-hidden="true"></svg><svg class="igmain" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" preserveAspectRatio="none" aria-hidden="true"><path class="igland" d="${JPMAP.d}"/></svg><svg class="igrt" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline class="igroute" fill="none" vector-effect="non-scaling-stroke" points="${routePts}"/></svg>${refH}${pinH}${homeH}${capH}<div class="igloc">${inset}</div></div><p class="mp-note" style="margin:6px 4px 0">ชี้หรือแตะหมุดเพื่อดูรูปและรายละเอียด · เลื่อน/ซูมแผนที่ได้ · © OpenFreeMap / OpenStreetMap</p></div>`;
      }
    } catch (e) { map = ""; }
    const waves = '<svg class="igwave" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20 Q 25 5 50 20 T 100 20 T 150 20 T 200 20 T 250 20 T 300 20 T 350 20 T 400 20" fill="none" stroke="currentColor" stroke-width="2" opacity=".35"/></svg>';
    return sec(`${ic("map", "sm")} ภาพรวมทริป · ไปที่ไหนบ้าง`, "ชี้ที่วันหรือหมุดเพื่อดูรูปและรายละเอียด", `<div class="igwrap${map ? " hasmap" : ""}"><div class="igpop" hidden></div>${map}<div class="igcolp"><div class="igbase"><span>🏠</span> ฐานที่พัก ${E(HB.short)}</div>${waves}<div class="igpath">${nodes}</div>${waves}<div class="igbase end"><span>🏠</span> กลับฐาน ${E(HB.short)}</div></div></div><p class="mp-note">เส้นทางตามลำดับวัน ตำแหน่งเป็นจุดกลางคร่าวๆ ของแต่ละวัน</p>`, 1);
  }
  function overviewCard(daysIn) {
    const days = (daysIn || []).filter(Boolean); if (!days.length) return "";
    const info = daysInfo(days);
    const rows = info.map(x => `<tr><td class="num"><b>${x.n}</b></td><td>${x.end ? `<span class="sub">วันเดินทาง (มาถึง/กลับ)</span>` : `<b>${E(x.city)}</b>${x.hl ? `<div class="sub" style="margin:2px 0 0">${E(x.hl)}</div>` : ""}`}</td></tr>`).join("");
    let map = "";
    try {
      const base = HB.coord, pts = info.filter(x => x.ll && !x.end);
      const mm = (HUBDATA._maps || {})[HB.id] || {}, fit = M => M && pts.every(q => q.ll[1] >= M.lon0 && q.ll[1] <= M.lon1 && mercY(q.ll[0]) >= M.my0 && mercY(q.ll[0]) <= M.my1) && base && base[1] >= M.lon0 && base[1] <= M.lon1;
      const BG = fit(mm.near) ? mm.near : fit(mm.wide) ? mm.wide : null;
      if (pts.length && BG) {
        const W = 640, H = Math.round(W * BG.h / BG.w), X = ll => (ll[1] - BG.lon0) / (BG.lon1 - BG.lon0) * W, Y = ll => (BG.my1 - mercY(ll[0])) / (BG.my1 - BG.my0) * H;
        const allp = [base].concat(pts.map(q => q.ll)), xs = allp.map(X), ys = allp.map(Y);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        let vw = Math.max(x1 - x0, 90) * 1.35, vh = Math.max(y1 - y0, 90) * 1.35; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        if (vw / vh > 1.5) vh = vw / 1.5; else if (vh / vw > 1.3) vw = vh / 1.3;
        vw = Math.min(vw, W); vh = Math.min(vh, H);
        const vx = Math.max(0, Math.min(W - vw, cx - vw / 2)), vy = Math.max(0, Math.min(H - vh, cy - vh / 2));
        const px = ll => ((X(ll) - vx) / vw * 100).toFixed(2), py = ll => ((Y(ll) - vy) / vh * 100).toFixed(2);
        const path = `<polyline fill="none" class="ov-l" vector-effect="non-scaling-stroke" points="${[base].concat(pts.map(q => q.ll)).concat([base]).map(ll => X(ll).toFixed(1) + "," + Y(ll).toFixed(1)).join(" ")}"/>`;
        const byKey = {}; pts.forEach(q => { const k = q.ll.map(v => v.toFixed(2)).join(","); (byKey[k] = byKey[k] || { ll: q.ll, ns: [], city: q.city }).ns.push(q.n); });
        const marks = Object.values(byKey).map(o => `<span class="ovm" style="left:${px(o.ll)}%;top:${py(o.ll)}%" title="${esc(o.city)} · วัน ${o.ns.join(", ")}">${o.ns[0]}${o.ns.length > 1 ? "<i>+" + (o.ns.length - 1) + "</i>" : ""}</span>`).join("");
        const home = `<span class="ovm home" style="left:${px(base)}%;top:${py(base)}%" title="ฐานที่พัก">ฐาน</span>`;
        map = `<div class="ovmap" style="aspect-ratio:${vw.toFixed(1)}/${vh.toFixed(1)}"><svg viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" preserveAspectRatio="none" role="img" aria-label="แผนที่เมืองที่ไปในทริป"><image href="${BG.img}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>${path}</svg>${marks}${home}</div>`;
      }
    } catch (e) { map = ""; }
    return sec(`${ic("map", "sm")} ภาพรวมทริป · ไปที่ไหนบ้าง`, `${info.filter(x => !x.end).length} วันเที่ยว`, `${map}<div class="tblwrap" style="margin-top:12px"><table class="cmp"><thead><tr><th>วัน</th><th>เมือง · จุดเด่น</th></tr></thead><tbody>${rows}</tbody></table></div><p class="mp-note">เลขในวงกลมคือวันที่ไปจุดนั้น (+N = มีหลายวันที่เดียวกัน) เส้นประเรียงตามลำดับวัน ตำแหน่งเป็นจุดกลางคร่าวๆ ของแต่ละวัน</p>`, 1);
  }
  function dayMap1(d, forceRegion) {
    let BG = DMAPS[d.mid || d.mod || d.bgk], regionBG = false;
    const inBG = p => BG && p.ll[1] >= BG.lon0 && p.ll[1] <= BG.lon1 && mercY(p.ll[0]) >= BG.my0 && mercY(p.ll[0]) <= BG.my1;
    let pts = (d.stops || []).map((s, i) => ({ n: i + 1 + (d._off || 0), s, ll: pg(s.gps) })).filter(p => p.ll);
    const allPts = pts.slice();
    { let ext = 0; for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) ext = Math.max(ext, hav(pts[a].ll, pts[b].ll));
      if (pts.length >= 2 && (!BG || forceRegion || ext > 7 || !pts.every(inBG) || (BG.lon1 - BG.lon0) > 1.2)) { const fitM = M => M && M.img && pts.every(p => p.ll[1] >= M.lon0 && p.ll[1] <= M.lon1 && mercY(p.ll[0]) >= M.my0 && mercY(p.ll[0]) <= M.my1), cands = []; Object.values(HUBDATA._maps || {}).forEach(m => { if (m && m.near) cands.push(m.near); if (m && m.wide) cands.push(m.wide); }); const R = cands.filter(fitM).sort((x, y) => (x.lon1 - x.lon0) - (y.lon1 - y.lon0))[0] || null; if (R && (!BG || R !== BG)) { BG = R; regionBG = true; } } }
    const bgPts = BG ? pts.filter(inBG) : []; let bgOK = bgPts.length >= 2;
    if (bgOK) pts = bgPts;
    if (pts.length < 2) { const sts = (d.stops || []).filter(x => x && x.name && !/สนามบิน|สถานี|มื้อ|ที่พัก|เช็ค/i.test(thOf(x, "name"))).slice(0, 9); if (sts.length < 2) return "";
      return sec(`${ic("map","sm")} ${d._label || "เส้นทางวันนี้"}`, "ยังไม่มีตำแหน่งบนแผนที่", `<p class="sub" style="margin:8px 0 10px">จุดแวะของวันนี้ยังไม่มีพิกัดสำหรับวาดแผนที่ ดูเส้นทางจริงใน Google Maps ได้เลย</p><div class="actions"><a class="btn pri" href="${esc("https://www.google.com/maps/dir/" + sts.map(x => encodeURIComponent(nameQ(x))).join("/"))}" target="_blank" rel="noopener">${ic("map","sm")}เปิดเส้นทางทั้งวันใน Google Maps</a></div>`, 3); }
    const W = 640, H = bgOK ? Math.round(640 * BG.h / BG.w) : 340, P = 44, midLat = pts.reduce((m, p) => m + p.ll[0], 0) / pts.length, kx = Math.cos(midLat * Math.PI / 180);
    const X = p => p.ll[1] * kx, Y = p => -p.ll[0];
    const xs = pts.map(X), ys = pts.map(Y), minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const spX = Math.max(maxX - minX, .004), spY = Math.max(maxY - minY, .004), sc = Math.min((W - 2 * P) / spX, (H - 2 * P - 14) / spY);
    const ox = (W - spX * sc) / 2 - minX * sc, oy = (H - 14 - spY * sc) / 2 - minY * sc;
    const pos = pts.map((p, i) => { let x = bgOK ? (p.ll[1] - BG.lon0) / (BG.lon1 - BG.lon0) * W : X(p) * sc + ox, y = bgOK ? (BG.my1 - mercY(p.ll[0])) / (BG.my1 - BG.my0) * H : Y(p) * sc + oy, k = 0;
      for (let j = 0; j < i; j++) { const q = pts[j]._xy; if (Math.hypot(q[0] - x, q[1] - y) < 13) k++; }
      x += k * 9; y -= k * 9; p._xy = [x, y]; return p._xy; });
    let vx = 0, vy = 0, vw = W, vh = H, kk = 1;
    if (bgOK && pos.length) { const px = pos.map(q => q[0]), py = pos.map(q => q[1]); const x0 = Math.min(...px), x1 = Math.max(...px), y0 = Math.min(...py), y1 = Math.max(...py);
      const pk0 = W / ((BG.lon1 - BG.lon0) * 111.32 * Math.cos(midLat * Math.PI / 180)), mn0 = regionBG ? Math.max(12, (32 * pk0 - 50) / 1.5) : 60; let bw0 = Math.max(x1 - x0, mn0) * 1.5 + 50, bh0 = Math.max(y1 - y0, mn0) * 1.5 + 50; const ratio = bw0 / bh0; if (ratio > 1.8) bh0 = bw0 / 1.8; else if (ratio < 0.9) bw0 = bh0 * 0.9;
      bw0 = Math.min(bw0, W); bh0 = Math.min(bh0, H); const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; vx = Math.max(0, Math.min(W - bw0, cx - bw0 / 2)); vy = Math.max(0, Math.min(H - bh0, cy - bh0 / 2)); vw = bw0; vh = bh0; kk = vw / W; if (!regionBG && !forceRegion && (vw / vh < 0.75 || vw / vh > 2.4)) { const alt = dayMap1(d, true); if (alt) return alt; } }
    let lines = "", totalKm = 0, walkMin = 0;
    for (let i = 0; i < pts.length - 1; i++) { const L = legOf(pts[i].ll, pts[i + 1].ll); totalKm += L.km; if (L.mode === "walk" || L.mode === "either") walkMin += L.min;
      lines += `<line class="mp-l ${L.mode === "transit" ? "tr" : "wk"}" style="stroke-width:${((L.mode === "transit" ? 3 : 3.5) * kk).toFixed(2)}px;${L.mode === "transit" ? "stroke-dasharray:" + (8 * kk).toFixed(1) + " " + (7 * kk).toFixed(1) : ""}" x1="${pos[i][0].toFixed(1)}" y1="${pos[i][1].toFixed(1)}" x2="${pos[i + 1][0].toFixed(1)}" y2="${pos[i + 1][1].toFixed(1)}"/>`; }
    const marks = pts.map((p, i) => `<g><circle class="mp-m ${p.s.star ? "star" : ""}" cx="${pos[i][0].toFixed(1)}" cy="${pos[i][1].toFixed(1)}" r="${(11 * kk).toFixed(1)}" style="stroke-width:${(2 * kk).toFixed(2)}px"/><text class="mp-n" x="${pos[i][0].toFixed(1)}" y="${(pos[i][1] + 4 * kk).toFixed(1)}" text-anchor="middle" style="font-size:${(12 * kk).toFixed(1)}px">${p.n}</text><title>${esc(String(p.s.name).replace(EMO, ""))}</title></g>`).join("");
    const pxKm = bgOK ? W / ((BG.lon1 - BG.lon0) * 111.32 * Math.cos(midLat * Math.PI / 180)) : sc / 111.32, nice = [.1, .2, .5, 1, 2, 5, 10, 20, 50, 100, 200].filter(k => k * pxKm <= 130).pop() || .1, bw = nice * pxKm;
    const HK = vh / kk, WK = vw / kk, bwk = bw / kk, scale = `<g class="mp-s" transform="translate(${vx.toFixed(1)} ${vy.toFixed(1)}) scale(${kk.toFixed(4)})"><line x1="${P - 24}" x2="${(P - 24 + bwk).toFixed(1)}" y1="${HK - 16}" y2="${HK - 16}"/><line x1="${P - 24}" x2="${P - 24}" y1="${HK - 20}" y2="${HK - 12}"/><line x1="${(P - 24 + bwk).toFixed(1)}" x2="${(P - 24 + bwk).toFixed(1)}" y1="${HK - 20}" y2="${HK - 12}"/><text x="${(P - 24 + bwk + 8).toFixed(1)}" y="${HK - 12}">${nice < 1 ? nice * 1000 + " ม." : nice + " กม."}</text></g>`;
    const north = `<g class="mp-s" transform="translate(${vx.toFixed(1)} ${vy.toFixed(1)}) scale(${kk.toFixed(4)})"><line x1="${WK - 28}" x2="${WK - 28}" y1="40" y2="16"/><path d="M${WK - 28} 12l-5 10h10z" class="mp-f"/><text x="${WK - 28}" y="56" text-anchor="middle">N</text></g>`;
    const grid = bgOK ? "" : [1, 2, 3].map(i => `<line class="mp-g" x1="${W / 4 * i}" x2="${W / 4 * i}" y1="0" y2="${H}"/><line class="mp-g" y1="${(H - 14) / 4 * i}" y2="${(H - 14) / 4 * i}" x1="0" x2="${W}"/>`).join("");
    const wp = pts.slice(0, 10).map(p => p.ll.join(",")).join("/");
    const miss = (d.stops || []).length - pts.length;
    const legend = pts.map(p => `<span class="lg" title="${esc(String(p.s.name).replace(EMO, "").trim())}"><i class="${p.s.star ? "star" : ""}">${p.n}</i>${E(latinOf(p.s.name))}</span>`).join("");
    const dmJson = JSON.stringify(allPts.map((q, k) => ({ n: q.n, lat: +q.ll[0].toFixed(6), lon: +q.ll[1].toFixed(6), star: !!q.s.star, name: latinOf(q.s.name), m: k < allPts.length - 1 ? legOf(q.ll, allPts[k + 1].ll).mode : "" })));
    return sec(`${ic("map","sm")} ${d._label || "แผนที่เส้นทางวันนี้"}`, `ระหว่างจุดรวม ~${fmtKm(totalKm)} (เส้นตรง)`,
      `<div class="dmv" data-j="${esc(dmJson)}"><div class="dmc"></div><div class="dmfb"><svg class="mp ${bgOK ? "bg" : ""}" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" role="img" aria-label="แผนที่แสดงลำดับจุดแวะของวันนี้">${bgOK ? `${BG.ay != null ? `<svg x="0" y="0" width="${W}" height="${H}" viewBox="0 ${BG.ay} ${BG.w} ${BG.h}" preserveAspectRatio="none"><image class="dmimg" href="${esc(BG.img)}" x="0" y="0" width="${BG.aw}" height="${BG.ah}"/></svg>` : `<image class="dmimg" href="${esc(BG.img)}" x="0" y="0" width="${W}" height="${H}"/>`}` : ""}${grid}${lines}${marks}${scale}${north}</svg></div></div>
      <div class="mp-key"><span><i class="k wk"></i>Walk (~${walkMin} min total)</span><span><i class="k tr"></i>Train / bus</span></div>
      <div class="legend">${legend}</div>
      <p class="mp-note">${bgOK ? (regionBG ? "แผนที่ภูมิภาคย่อส่วน ตำแหน่งจุดเป็นค่าประมาณ © ผู้ร่วมจัดทำ OpenStreetMap" : "แผนที่ © ผู้ร่วมจัดทำ OpenStreetMap") + " เส้นคือเส้นตรงระหว่างจุด ไม่ใช่เส้นทางถนนจริง" : "แผนที่ลายเส้นจากพิกัดของแต่ละจุด ไม่มีภาพถนน"} ระยะเดินคำนวณจากเส้นตรง ×1.3 ที่ความเร็ว 4 กม./ชม. เป็นค่าประมาณ${miss ? ` · ${miss} จุดไม่มีพิกัดหรืออยู่นอกกรอบแผนที่จึงไม่แสดง` : ""} กดปุ่ม "ดูเส้นทางจริง" ระหว่างจุดเพื่อดูเวลาจริงใน Google Maps</p>
      <div class="actions"><a class="btn pri" href="https://www.google.com/maps/dir/${wp}" target="_blank" rel="noopener">${ic("map","sm")}เปิดเส้นทางทั้งวันใน Google Maps</a></div>`, 3);
  }

  const dishFb = s => { if (/airport|สนามบิน|空港|\bhotels?\b|โรงแรม|ホテル/i.test(s.name) && !/buffet|บุฟเฟ|breakfast|lunch|dinner|มื้อ/i.test(s.name)) return ""; const dp = dishOf({ name: s.name, what: s.hi || "" }); if (!dp) return "";
    return `<figure class="pic"><span class="ph-at" role="img" aria-label="${E(LANG === "en" ? (dp.en || dp.th || "") : (dp.th || dp.en || ""))}" style="${esc(atStyle(dp.at, 300, 187))}"></span><figcaption>${tx("รูปตัวอย่างเมนู: ", "Sample dish photo: ")}${E(LANG === "en" ? (dp.en || dp.th || "") : (dp.th || dp.en || ""))}${tx(" (ไม่ใช่ร้านจริง)", " (not the actual restaurant)")} · ${tx("ภาพ ", "Photo ")}${E(dp.author || "")} ${E(dp.license || "")}</figcaption></figure>`; };
  let _SM = null; const NOLOGI = /สถานี|Station|ฝากกระเป๋า|เช็ค|รถ|บัส|เดินทาง|ขึ้น|กลับ|ล็อกเกอร์|ตั๋ว|เรือ|พัก|ซื้อ|ถึง|JR |Bus| → /;
  const areaFb = name => { if (NOLOGI.test(name)) return null; if (!_SM) { _SM = {}; (HB.id === "tokyo" ? MODS_RAW.concat(TX.mods) : HUBDATA[HB.id].mods).forEach(m => ((m.day && m.day.stops) || []).forEach(x => { if (!(x.name in _SM)) _SM[x.name] = m.id; })); } const mid = _SM[name]; if (!mid) return null; const c = cityPhoto(mid); return c && c.name !== name ? c : null; };
  const picOf = s => { let p = phOf(s.name), area = null; if (!p) { const d = dishFb(s); if (d) return d; area = areaFb(s.name); if (!area) return ""; p = area.p; }
    const pg = safeUrl(p.p);
    return `<figure class="pic"><img src="${esc(p.f)}" alt="${E(s.name)}" loading="lazy" decoding="async"><figcaption>${area ? "ภาพประกอบบริเวณใกล้เคียง (" + E(String(area.name).split(/[:：(（]/)[0].trim().slice(0, 30)) + ") · " : ""}${p.t ? `ถ่ายเมื่อ ${E(p.t)} · ` : ""}ภาพ: ${E(p.a || "Wikimedia Commons")}${p.l ? " · " + E(p.l) : ""}${pg ? ` · <a href="${esc(pg)}" target="_blank" rel="noopener">ต้นทาง</a>` : ""}</figcaption></figure>`; };
  document.addEventListener("error", e => { const im0 = e.target; if (im0 && im0.tagName === "IMG" && im0.classList.contains("kimg") && !im0.dataset.retry) { im0.dataset.retry = "1"; const u0 = im0.getAttribute("src"); setTimeout(() => { im0.src = u0 + (u0.includes("?") ? "&" : "?") + "r=1"; }, 700); return; } if (e.target && e.target.tagName === "IMG" && e.target.closest && e.target.closest(".pcol")) { e.target.remove(); return; } if (e.target && e.target.tagName === "IMG") { const f = e.target.closest("figure.pic"); if (f) f.remove(); } }, true);
  // ---------- module library + trip builder (Ueno base, Jan–Mar)
  const MODS = HB.id === "tokyo" ? MODS_RAW.concat(TX.mods) : HUBDATA[HB.id].mods;
  window.__ntNoPhoto = () => MODS.filter(m => m.kind !== "arrival" && m.kind !== "departure" && !cityPhoto(m.id)).map(m => ({ id: m.id, jp: m.jp || "", region: m.region || "", title: String(m.title || "").split(":")[0], lab: (((HUBDATA[HB.id] || {}).lab || {})[m.id] || [])[0] || "" }));
  window.__ntData = () => { const items = [], seen = new Set(); PLANS.slice(0, 3000).forEach(p => { const l = String(p.title || ""); if (seen.has(l)) return; seen.add(l); items.push({ id: "p:" + p.id, k: "plan", l, s: String(p.tagline || "") }); }); MODS.forEach(m => { if (m.kind !== "arrival" && m.kind !== "departure") items.push({ id: "m:" + m.id, k: "place", l: String(m.title || "").split(":")[0], s: "" }); }); return { hub: HB.id, hubName: HB.short, month: S.month, items }; };
  if (HB.id === "tokyo") MODS.forEach(m => { const ex = TX.monthsExtra[m.id]; if (ex) m.months = Object.assign({}, m.months, ex); });
  const MOD = Object.fromEntries(MODS.map(m => [m.id, m]));
  const MONTHS = [["jan", "ม.ค."], ["feb", "ก.พ."], ["mar", "มี.ค."], ["apr", "เม.ย."], ["may", "พ.ค."], ["jun", "มิ.ย."], ["jul", "ก.ค."], ["aug", "ส.ค."], ["sep", "ก.ย."], ["oct", "ต.ค."], ["nov", "พ.ย."], ["dec", "ธ.ค."]];
  const starStr = n => "★".repeat(n) + "☆".repeat(Math.max(0, 3 - n));
  const aprS = p => (p.april && p.april.stars) || 0;
  const MTH = Object.fromEntries(MONTHS);
  const MTHEMES = THEMES.map(([v, l]) => [v, v === "nature" ? "ธรรมชาติ" : l]);
  const MT_RULES = PlanEngine.MT_RULES;
  const MT_CACHE = {};
  function mThemes(m) {
    if (MT_CACHE[m.id]) return MT_CACHE[m.id];
    const main = [m.title, m.pitch].join(" "), st = (m.day && m.day.stops) || [], rest = [m.day && m.day.must].concat(st.map(x => x.name + " " + (x.hi || ""))).concat((m.closures || [])).join(" ");
    const out = (m.themes || []).slice(), add = [];
    Object.entries(MT_RULES).forEach(([k, [rx, need]]) => {
      const g = x => (String(x).match(new RegExp(rx.source, "gi")) || []).length;
      let n = 3 * g(main) + g(rest);
      if (k === "festival" && typeof EVENTS !== "undefined" && EVENTS.some(e => e.city === m.id && /festival|matsuri|เทศกาล|lantern|illumination|setsubun|ไฟ/i.test((e.name || "") + (e.th || "")))) n += 8;
      if (k === "chill" && cmin(m) * 2 > 240) n = 0;
      if (k === "snow" && (m.months || {}).jan && m.months.jan.score >= 4 && /หิมะ|snow/i.test(JSON.stringify(m.months))) n += 3;
      if (n >= need && !out.includes(k)) add.push([n, k]);
    });
    add.sort((a, b) => b[0] - a[0]);
    return MT_CACHE[m.id] = out.concat(add.slice(0, 4).map(x => x[1]));
  }
  const MTH_NAME = Object.fromEntries(MTHEMES);
  const STARTERS = HB.id !== "tokyo" ? HUBDATA[HB.id].starters : [
    { t: "Tokyo Wide 3 วันติด", d: "Nikko → Karuizawa → Gala Yuzawa ใช้ pass คุ้มสุด", days: [["arrival"], ["ueno-asakusa"], ["nikko"], ["karuizawa"], ["gala-yuzawa"], ["departure"]] },
    { t: "แยกกลุ่มได้ทุกวัน", d: "แต่ละวันมี 2–3 ตัวเลือก ให้แต่ละคนเลือกเอง", days: [["arrival"], ["nikko", "karuizawa"], ["kawaguchiko", "kamakura-enoshima"], ["mito-kairakuen", "chichibu", "atami-izu"], ["shinjuku-night", "akihabara-nihonbashi", "shopping-ikebukuro-kichijoji"], ["departure"]] },
    { t: "บ๊วยบาน + ทะเล", d: "ก.พ.–มี.ค. Mito, Atami, Kamakura", days: [["arrival"], ["mito-kairakuen"], ["atami-izu"], ["kamakura-enoshima"], ["ginza-tsukiji-toyosu"], ["departure"]] },
    { t: "กิน + ช้อป", d: "ตลาด เอาท์เล็ต เกี๊ยวซ่า", days: [["arrival"], ["ueno-asakusa"], ["ginza-tsukiji-toyosu"], ["ashikaga-sano-utsunomiya"], ["akihabara-nihonbashi"], ["departure"]] },
    { t: "ฟูจิ + ออนเซ็น", d: "Kawaguchiko, Hakone, Kusatsu", days: [["arrival"], ["kawaguchiko"], ["hakone"], ["kusatsu"], ["shopping-ikebukuro-kichijoji"], ["departure"]] }
  ];
  // ---------- one-day combos of two nearby cities + auto planner
  const PAIRS = PlanEngine.TABLES.PAIRS;
  const pairMin = (a, b) => (PAIRS[a + "|" + b] != null ? PAIRS[a + "|" + b] : PAIRS[b + "|" + a] != null ? PAIRS[b + "|" + a] : null);
  const NORTH_ORDER = PlanEngine.TABLES.NORTH_ORDER;
  const cmin = m => (m && m.fromUeno && m.fromUeno.minutes) || 0;
  const cfare = m => (m && m.fare && m.fare.singleRT) || 0;
  const shortT = m => String(m.title || m.id).split(/[:：–—(（]/)[0].trim();
  const durMin = s => { const x = String(s || "").match(/(\d+(?:\.\d+)?)\s*(ชม|นาที)/); if (!x) return 60; return x[2] === "ชม" ? Math.round(+x[1] * 60) : Math.round(+x[1]); };
  const hhmm = t => String(Math.floor(t / 60) % 24).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
  // ids come from storage and share links: only own keys count ("toString", "__proto__" must not pass)
  const hasMod = id => typeof id === "string" && Object.prototype.hasOwnProperty.call(MOD, id);
  // a ready-made plan day that has no city module of its own (hand-written plans such as the sakura trips):
  // the trip keeps a copy of that day under the id "pd~<planId>~<dayN>", rebuilt from PLANS on every load
  function ensurePlanDay(id) {
    if (hasMod(id)) return MOD[id];
    if (typeof id !== "string" || id.indexOf("pd~") !== 0) return null;
    const i = id.lastIndexOf("~"), pid = id.slice(3, i), n = +id.slice(i + 1), p = PLANS.find(x => x.id === pid), d = p && (p.days || []).find(x => x.n === n);
    if (!d) return null;
    const day = JSON.parse(JSON.stringify(d)); delete day.mod; delete day.n; delete day.optional;
    const title = String(d.title || "").replace(/^[^·]{0,24}\d{1,2}\/\d{1,2}\s*·\s*/, "").trim() || ("วันที่ " + n);
    const months = {}; MONTHS.forEach(([mo]) => { months[mo] = { score: (p.months || []).includes(mo) ? 4 : 0, note: "" }; });
    MOD[id] = { id, kind: "daytrip", fromPlan: pid, title, jp: "", region: d.area || "", themes: p.themes || [], pitch: "วันจากแพลน “" + (p.title || "") + "”",
      fromUeno: { minutes: 0, route: "" }, fare: { singleRT: 0, note: "ดูค่าเดินทางในแพลน" }, passes: {}, months, closures: [], group: "", day, sources: p.sources || [] };
    return MOD[id];
  }
  function ensureCombo(id) {
    if (hasMod(id)) return MOD[id];
    if (typeof id !== "string" || id.indexOf("+") < 0) return null;
    const [a, b] = id.split("+"), A = hasMod(a) ? MOD[a] : null, B = hasMod(b) ? MOD[b] : null; if (!A || !B) return null;
    const pm = pairMin(a, b) || 60, want = (S.want || {});
    const take = (m, n) => { const st = (m.day && m.day.stops) || [], w = want[m.id] || [];
      const pri = st.filter(s => w.includes(s.name) || s.star), rest = st.filter(s => !(w.includes(s.name) || s.star));
      return [...pri, ...rest].slice(0, n).sort((x, y) => st.indexOf(x) - st.indexOf(y)); };
    let t = 8 * 60 + 30 + cmin(A); const stops = [];
    [A, B].forEach((m, k) => { if (k === 1) t += pm; take(m, 3).forEach(s => { const c = JSON.parse(JSON.stringify(s)); c.time = hhmm(t); c.c = k; t += durMin(thOf(s, "dur")) + 20; stops.push(c); }); });
    const cov = key => { const x = (A.passes || {})[key], y = (B.passes || {})[key]; return (x === true && y === true) ? true : (x === false || y === false) ? false : "verify"; };
    const months = {}; MONTHS.map(x => x[0]).forEach(mo => { const x = (A.months || {})[mo] || {}, y = (B.months || {})[mo] || {}; months[mo] = { score: Math.min(x.score || 0, y.score || 0), note: [x.note, y.note].filter(Boolean).join(" · ") }; });
    const d1 = A.day || {}, d2 = B.day || {};
    const day = { title: shortT(A) + " + " + shortT(B) + " ในวันเดียว", area: [d1.area, d2.area].filter(Boolean).join(" + "),
      transit: HB.short + " → " + shortT(A) + " (" + cmin(A) + " นาที) → " + shortT(B) + " (~" + pm + " นาที) → " + HB.short + " (" + cmin(B) + " นาที) รวมนั่งรถไฟราว " + Math.round((cmin(A) + pm + cmin(B)) / 6) / 10 + " ชม. (ค่าประมาณ ตรวจตารางจริง) ตัดจุดแวะเหลือจุดเด่นเมืองละ 3 จุดให้พอในวันเดียว",
      passUsed: d1.passUsed || "", must: [d1.must, d2.must].filter(Boolean).join(" · "), planB: d1.planB || d2.planB || "", season: [d1.season, d2.season].filter(Boolean).join(" · "),
      stops, eats: [...(d1.eats || []).slice(0, 2), ...(d2.eats || []).slice(0, 2)] };
    const themes = [...new Set([...(A.themes || []), ...(B.themes || [])])];
    MOD[id] = { id, kind: "daytrip", combo: [a, b], title: shortT(A) + " + " + shortT(B), jp: (A.jp || "") + "＋" + (B.jp || ""), region: [A.region, B.region].filter(Boolean).join(" + "), themes,
      pitch: "รวม 2 เมืองที่อยู่ใกล้กันไว้ในวันเดียว ตัดจุดแวะเหลือจุดเด่น", fromUeno: { minutes: cmin(A) + pm + cmin(B), route: HB.short + " → " + shortT(A) + " → " + shortT(B) + " → " + HB.short },
      fare: { singleRT: Math.round(Math.max(cfare(A), cfare(B)) + 0.5 * Math.min(cfare(A), cfare(B))), note: "ค่าประมาณจากตั๋วของ 2 เมือง" },
      passes: { tokyoWide: cov("tokyoWide"), jrEast: cov("jrEast"), extraCost: ((A.passes || {}).extraCost || 0) + ((B.passes || {}).extraCost || 0), note: "ดูเงื่อนไขของแต่ละเมือง" },
      months, closures: [...(A.closures || []), ...(B.closures || [])], group: A.group || B.group || "", day, sources: [...(A.sources || []), ...(B.sources || [])] };
    return MOD[id];
  }
  function autoPlan(sel, o) {
    const ids = [...new Set(sel)].filter(id => MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure");
    const notes = [], slots = Math.max(1, (o.days || 6) - (o.arrival ? 1 : 0) - (o.departure ? 1 : 0));
    const city = ids.filter(id => MOD[id].kind === "city");
    const over = ids.filter(id => MOD[id].overnight).sort((a, b) => (NORTH_ORDER.indexOf(a) + 99) % 99 - (NORTH_ORDER.indexOf(b) + 99) % 99);
    let trips = ids.filter(id => MOD[id].kind === "daytrip" && !MOD[id].overnight);
    const units = trips.map(id => [id]);
    let count = () => units.length + city.length + over.length;
    if (o.pair && count() > slots) {
      const cand = [];
      for (let i = 0; i < trips.length; i++) for (let j = i + 1; j < trips.length; j++) { const pm = pairMin(trips[i], trips[j]); if (pm == null) continue;
        const tot = cmin(MOD[trips[i]]) + pm + cmin(MOD[trips[j]]); if (tot <= 300) cand.push([trips[i], trips[j], tot]); }
      cand.sort((x, y) => x[2] - y[2]);
      for (const [a, b, tot] of cand) { if (count() <= slots) break;
        const ia = units.findIndex(u => u.length === 1 && u[0] === a), ib = units.findIndex(u => u.length === 1 && u[0] === b); if (ia < 0 || ib < 0) continue;
        const first = cmin(MOD[a]) >= cmin(MOD[b]) ? a : b, second = first === a ? b : a, cid = first + "+" + second;
        ensureCombo(cid); units.splice(Math.max(ia, ib), 1); units.splice(Math.min(ia, ib), 1, [cid]);
        notes.push("รวม " + shortT(MOD[a]) + " + " + shortT(MOD[b]) + " เป็นวันเดียว (รถไฟรวมราว " + (Math.round(tot / 6) / 10) + " ชม.)"); }
    }
    const tw = units.filter(u => MOD[u[0]].passes && MOD[u[0]].passes.tokyoWide === true), other = units.filter(u => !tw.includes(u));
    const order = [...tw, ...other].map(u => u[0]);
    const days = [...order, ...city, ...over].map(id => ({ opts: [id], pick: 0 }));
    if (days.length > slots) notes.push("เลือกไว้เกินวัน: ต้องใช้ " + days.length + " วัน แต่ตั้งไว้ " + (o.days || 6) + " วัน (รวมวันมาถึง/กลับ) ลองเพิ่มจำนวนวัน ตัดบางเมือง หรือเปิดให้รวมเมืองใกล้กัน");
    if (over.length) notes.push("มี " + over.length + " เมืองที่ต้องค้างคืนนอก " + HB.short + " (" + over.map(id => shortT(MOD[id])).join(", ") + ") ฝากกระเป๋าใหญ่ไว้ที่โรงแรม " + HB.short + " แล้วพกกระเป๋าใบเล็กไปค้าง");
    if (HB.id === "tokyo" && tw.length >= 3) notes.push("เรียงเมืองที่ใช้ Tokyo Wide Pass ได้ให้ติดกัน เพื่อให้ pass 3 วันติดคุ้มที่สุด");
    const out = [];
    if (o.arrival && MOD.arrival) out.push({ opts: ["arrival"], pick: 0 });
    out.push(...days);
    if (o.departure && MOD.departure) out.push({ opts: ["departure"], pick: 0 });
    return { days: out, notes };
  }
  let MEDITS = store.get("medits") || {};
  const saveMEdits = () => store.set("medits", MEDITS);
  const defaultTrip = () => STARTERS[1].days.map(o => o.filter(id => MOD[id])).filter(o => o.length).map(o => ({ opts: o, pick: 0 }));
  let TRIP = store.get("trip") || (store.get("state") || {}).trip || null;
  const validTrip = t => t && Array.isArray(t.days) && t.days.length && t.days.every(d => Array.isArray(d.opts) && d.opts.length && d.opts.every(hasMod));
  const ensureMod = id => ensurePlanDay(id) || ensureCombo(id);
  if (TRIP && Array.isArray(TRIP.days)) TRIP.days.forEach(d => (d.opts || []).forEach(ensureMod));
  // TRIPMINE: the visitor made or opened a trip. Until then the sample trip only fills the calculations and the trip tab shows an empty state
  let TRIPMINE = validTrip(TRIP) && (!!store.get("trip") || !!S.tripAt || JSON.stringify(TRIP.days.map(d => d.opts)) !== JSON.stringify(defaultTrip().map(d => d.opts)));
  if (!validTrip(TRIP)) TRIP = { days: defaultTrip() };
  TRIP.days.forEach(d => { if (!(d.pick >= 0 && d.pick < d.opts.length)) d.pick = 0; });
  S.month = MONTHS.some(x => x[0] === S.month) ? S.month : "feb";
  S.people = Math.min(60, Math.max(1, Math.round(Number(S.people)) || 1)); S.tday = Math.min(S.tday || 0, TRIP.days.length - 1); S.lt = S.lt || []; S.lq = S.lq || "";
  const saveTrip = () => { TRIPMINE = true; S.tripAt = Date.now(); store.set("trip", TRIP); save(); };
  // the sync script (module below) calls this after merging another device's changes into this tab
  window.__ntApply = st => { try { if (!st || typeof st !== "object") return; ["fav", "chk", "spend", "tstart", "spcap", "tripAt"].forEach(k => { if (k in st) S[k] = st[k]; });
    if (st.trip && Array.isArray(st.trip.days)) { st.trip.days.forEach(d => (d.opts || []).forEach(ensureMod)); if (validTrip(st.trip)) { st.trip.days.forEach(d => { if (!(d.pick >= 0 && d.pick < d.opts.length)) d.pick = 0; }); TRIP = st.trip; TRIPMINE = true; S.tday = Math.min(S.tday || 0, TRIP.days.length - 1); store.set("trip", TRIP); } }
    save(); render(); } catch (e) { } };
  // another tab of this site saved: this tab's copy is stale, so reload it when the visitor comes back to it (its next save would overwrite the newer data)
  { let other = false; addEventListener("storage", e => { if (e.key && /^jp:(state|trip|edits|medits)$/.test(e.key)) other = true; });
    const back = () => { if (other && document.visibilityState === "visible") { other = false; location.reload(); } }; addEventListener("focus", back); document.addEventListener("visibilitychange", back); }
  const modDay = m => { if (MEDITS[m.id]) return JSON.parse(JSON.stringify(MEDITS[m.id])); const d = JSON.parse(JSON.stringify(m.day)); return withMore(m, d); };
  // fill a city day with nearby places taken from the ready-made plans: close to the day's route, within a ~9 h sightseeing budget, max 3
  function withMore(m, d) {
    if (!(m.more || []).length || m.overnight || m.kind === "arrival" || m.kind === "departure") return d;
    const stops = d.stops || [], keyOf = n => String(n).toLowerCase().replace(/\(.*?\)|[^a-z0-9ก-๙]/g, " ").trim().split(/\s+/).slice(0, 2).join(" ");
    const have = stops.map(x => keyOf(x.name)), pts = stops.map(x => pg(x.gps)).filter(Boolean); if (!pts.length) return d;
    const c = (m.more || []).map(x => ({ x, g: pg(x.gps) })).filter(o => o.g && !have.includes(keyOf(o.x.name)) && keyOf(o.x.name).length > 2)
      .map(o => ({ ...o, k: Math.min(...pts.map(p => hav(p, o.g))) })).filter(o => o.k <= 5).sort((a, b) => a.k - b.k);
    let n = 0;
    for (const o of c) { if (n >= 4) break; const dm = parseDur(thOf(o.x, "dur")) + 20;   // +20 min walking/transfer
      // find a real gap between timed stops (or the end of the day, before 18:30) big enough, closest to this place
      let best = null;
      for (let i = 0; i <= stops.length; i++) {
        const prev = stops[i - 1], next = stops[i];
        const ps = prev ? tmNum(prev.time) : null, ns = next ? tmNum(next.time) : null;
        let start, room;
        if (prev && ps != null) start = ps + parseDur(thOf(prev, "dur")); else if (!prev) start = 9 * 60 + 30; else continue;
        if (next) { if (ns == null) continue; room = ns - start; } else room = 18 * 60 + 30 - start;
        if (room < dm) continue;
        const ref = pg((prev || next || {}).gps), dist = ref ? hav(ref, o.g) : 9;
        if (!best || dist < best.dist) best = { i, start, dist };
      }
      if (!best) continue;
      const e = JSON.parse(JSON.stringify(o.x)); e.time = tmStr(best.start); e.star = false; e.added = "+ เพิ่มจากแพลนสำเร็จรูป";
      stops.splice(best.i, 0, e); have.push(keyOf(e.name)); pts.push(o.g); n++; }
    return d;
  }
  const pickOf = (d, i) => MOD[d.opts[d.pick]];
  const tripPlan = () => ({ id: "mytrip", title: "ทริปของฉัน", days: TRIP.days.map((d, i) => { const m = pickOf(d); const day = modDay(m);
    return Object.assign(day, { n: i + 1, mid: m.id, optional: false, aiEdited: !!MEDITS[m.id] }, tripDayPass(i) || {}); }) });
  const mscore = (m, mo) => (m.months && m.months[mo] && m.months[mo].score) || 0;
  const pips = n => `<span class="pips" aria-label="เหมาะ ${n} จาก 5">${[1, 2, 3, 4, 5].map(k => `<i class="${k <= n ? "on" : ""}"></i>`).join("")}</span>`;
  const passBadge = (v, name) => v === true ? `<span class="tag ok">${name} ✓</span>` : v === "verify" ? `<span class="tag warn">${name} ?</span>` : `<span class="tag">${name} ✗</span>`;
  const mins = m => { const x = m.fromUeno && m.fromUeno.minutes; return x ? (x >= 60 ? Math.floor(x / 60) + " ชม." + (x % 60 ? " " + (x % 60) + " นาที" : "") : x + " นาที") : "—"; };

  const cityPhoto = id => { const m = MOD[String(id).split("+")[0]]; if (!m || !m.day) return null;
    const st = m.day.stops || [], pick = st.filter(x => x.star && phOf(x.name)).concat(st.filter(x => !x.star && phOf(x.name)))[0];
    return pick ? { name: pick.name, p: phOf(pick.name) } : null; };
  const cityPic = id => { const c = cityPhoto(id); return c ? `<img class="mc-img" loading="lazy" decoding="async" src="${esc(c.p.f)}" alt="${E(c.name)}">` : ""; };
  const CATLIB = HB.id !== "tokyo" ? [["city", "เมืองฐาน · ในเมือง", "เที่ยวในตัวเมือง"], ["near", "ไป-กลับสบาย", "ไม่เกิน ~90 นาทีต่อเที่ยว"], ["far", "ไกลขึ้น", "เกิน 90 นาที หรือค้างคืน"]] : [["near", "ใกล้ Tokyo ไป-กลับสบาย", "ไม่เกิน ~90 นาทีต่อเที่ยว"], ["north", "Kanto เหนือ · หิมะ ออนเซ็น", "Nikko, Nasu, Kusatsu, Gala Yuzawa ฯลฯ"],
    ["fuji", "ฟูจิ · Hakone · Izu", "วิวฟูจิ ออนเซ็น ชายทะเล"], ["east", "ชายฝั่ง · เมืองเก่า · ภูเขาใกล้ Tokyo", "Ibaraki, Chiba, Saitama"], ["alps", "Nagano · Niigata", "Karuizawa, Zenkoji, Matsumoto, Niigata"],
    ["tohoku", "Tohoku · ค้างคืน", "JR East Pass 5 วันติด Sendai ถึง Aomori"], ["tokyo", "Tokyo ในเมือง", "ใช้ Suica / Subway Ticket"], ["park", "สวนสนุก · ธีมปาร์ค", "Disney, Fuji-Q, Sanrio Puroland, Yomiuriland, Ghibli Park"]];
  { const ord = HB.id !== "tokyo" ? ["city", "near", "far"] : ["tokyo", "park", "near", "east", "fuji", "north", "alps", "tohoku"]; CATLIB.sort((x, y) => ord.indexOf(x[0]) - ord.indexOf(y[0])); }
  const CAT_OF = { "fuji-q-highland": "park", "ghibli-park-nagoya": "park", "sanrio-puroland": "park", "tokyo-city-rides": "park", "tokyo-disneyland": "park", "tokyo-disneysea": "park", "yomiuriland": "park", "mitaka-ghibli-inokashira": "near", "tachikawa-showa-kinen": "near", "fussa-ome-sake": "near", "nakano-ogikubo": "near", "yanaka-nezu": "near", "kiyosumi-monzen-nakacho": "near", "bunkyo-suidobashi": "near", "marunouchi-yurakucho": "near", "oku-nikko-yumoto": "near", "nagatoro-hodosan": "near", "hachimantai-appi": "tohoku", "fukushima-iizaka": "tohoku", "shiroishi-zao-fox": "tohoku", "kitakata": "tohoku", "yonezawa": "tohoku", "tsuruoka-haguro": "tohoku", "naruko-onsen": "tohoku", "ichinoseki-geibikei": "tohoku", "tono": "tohoku", "nyuto-onsen": "tohoku", "akita-city": "tohoku", "oga-peninsula": "tohoku", "hachinohe": "tohoku", "goshogawara-stove-train": "tohoku", "yokohama": "near", "kamakura-enoshima": "near", "kawagoe": "near", "narita-san": "near", "takao-okutama": "near", "odawara-yugawara": "near",
    "nikko": "north", "nasu": "north", "ashikaga-sano-utsunomiya": "north", "kusatsu": "north", "gala-yuzawa": "north", "minakami-tanigawa": "north", "kinugawa-ikaho": "north",
    "kawaguchiko": "fuji", "hakone": "fuji", "atami-izu": "fuji", "izu-shuzenji-ito": "fuji", "mito-kairakuen": "east", "boso-kamogawa": "east", "chichibu": "east",
    "karuizawa": "alps", "nagano-zenkoji-obuse": "alps", "matsumoto-castle": "alps", "niigata-city": "alps",
    "sendai-matsushima": "tohoku", "morioka-hiraizumi": "tohoku", "yamagata-yamadera-ginzan": "tohoku", "zao-juhyo": "tohoku", "aizu-wakamatsu-ouchijuku": "tohoku", "kakunodate-tazawako": "tohoku",
    "aomori-city": "tohoku", "hakkoda-juhyo": "tohoku", "hirosaki": "tohoku" };
  const catOf = m => HB.id !== "tokyo" ? (m.kind === "city" ? "city" : cmin(m) <= 90 && !m.overnight ? "near" : "far") : (CAT_OF[m.id] || (m.kind === "city" ? "tokyo" : m.overnight ? "tohoku" : "east"));
  S.sel = Array.isArray(S.sel) ? S.sel.filter(hasMod) : []; S.want = S.want && typeof S.want === "object" ? S.want : {};
  S.planDays = S.planDays || 6; S.lpass = S.lpass || "";
  // self-drive info (m.car from scripts/merge_car_data.py: OSRM estimate + researched parking/road facts)
  const carRow = m => { const c = m && m.car; if (!c || !c.ok) return "";
    if (c.rate === "city") return `<div class="mc-row"><span class="tag">${tx("🚗 ในเมือง: ไม่แนะนำขับ ใช้รถไฟ/เดิน", "🚗 City: not worth driving, use trains/walking")}</span></div>`;
    const toll = c.tollEst > 0 ? " · " + tx("ทางด่วน ~", "toll ~") + yen(c.tollEst) + " " + tx("(ถ้าใช้)", "(if used)") : "";
    const lab = c.rate === "far" ? tx("ไกลมาก ควรพิจารณารถไฟ/เครื่องบิน", "very far, consider train/flight") : c.rate === "long" ? tx("ขับนาน", "long drive") : "";
    return `<div class="mc-row"><span class="tag ${c.rate === "good" ? "shu" : "warn"}">🚗 ${tx("ขับเอง ~", "Drive ~")}${c.min} ${tx("นาที", "min")} / ${Math.round(c.km)} ${tx("กม.", "km")}${toll}${lab ? " · " + lab : ""}</span>${c.carRestriction ? `<span class="tag warn">⚠ ${tx("รถส่วนตัวมีข้อจำกัด", "private cars restricted")}</span>` : ""}</div>`; };
  const carNotes = m => { const c = m && m.car; if (!c || !c.ok || c.rate === "city") return []; return [c.carRestriction && "⚠ " + c.carRestriction, c.parking && tx("จอดรถ: ", "Parking: ") + c.parking, c.roadNotes && tx("ถนน: ", "Road: ") + c.roadNotes, c.bestStart && tx("ออกเดินทาง: ", "Start: ") + c.bestStart, tx("เวลาและค่าทางด่วนเป็นค่าประมาณจากแผนที่ ไม่รวมรถติด/หิมะ", "Times and tolls are map-based estimates, without traffic or snow")].filter(Boolean); };
  function modCard(m, i, rank) {
    const sc = mscore(m, S.month), mo = m.months && m.months[S.month], w = S.want[m.id] || [];
    const stops = ((m.day && m.day.stops) || []).map(s => `<li data-ph="${esc(s.name)}">${w.includes(s.name) ? "★ " : ""}${E(s.name)}</li>`).join("") + ((m.more || []).length ? `</ul><p><b>สถานที่เพิ่มเติมแถวนี้ (${m.more.length})</b></p><ul class="plain">${m.more.map(s => `<li data-ph="${esc(s.name)}">${E(s.name)}</li>`).join("")}` : "");
    const eats = ((m.day && m.day.eats) || []).map(s => `<li>${E(s.name)}</li>`).join("");
    const inTrip = TRIPMINE && TRIP.days.some(d => d.opts.some(o => o === m.id || String(o).split("+").includes(m.id)));
    const on = S.sel.includes(m.id);
    return `<article class="mc glass rv ${on ? "picked" : ""}" style="--i:${i}">
      <div class="mc-top"><span class="modetag">${E(m.region || m.kind)}</span><span class="mono mc-min">${ic("train", "sm")} ${esc(mins(m))} จาก ${HB.short}</span></div>
      ${cityPic(m.id)}<h3>${E(shortT(m))} <span class="jpn">${esc(m.jp || "")}</span></h3>
      <p class="mc-pitch" data-act="expand" role="button" tabindex="0" title="แตะเพื่ออ่านเต็ม">${E(m.pitch)}</p>
      <div class="mc-row">${m.overnight ? `<span class="tag warn">ต้องค้างคืน</span>` : ""}${mThemes(m).slice(0, 3).map(t => `<span class="tag ${S.lt.includes(t) ? "shu" : ""}">${esc(MTH_NAME[t] || t)}</span>`).join("")}</div>
      <div class="mc-row"><span class="mc-m">${esc(MTH[S.month])} ${pips(sc)}</span>${m.fare && m.fare.singleRT ? `<span class="price">ตั๋วไป-กลับ ~${yen(m.fare.singleRT)}</span>` : ""}</div>
      ${carRow(m)}
      <div class="mc-row">${HB.id === "tokyo" ? [[m.passes && m.passes.tokyoWide, "Tokyo Wide"], [m.passes && m.passes.jrEast, "JR East"]].filter(x => x[0] === true || x[0] === "verify").map(x => passBadge(x[0], x[1])).join("") : ((m.passes && m.passes.ok) || []).slice(0, 2).map(id => { const p = PASSCAT.find(x => x.id === id); return p ? `<span class="tag ok">${E(p.n.replace(/\s*[(/].*$/, ""))} ✓</span>` : ""; }).join("")}</div>
      ${dpBtn(m)}
      <details class="more"><summary>${ic("chev", "sm")}ไฮไลต์ · เดือนนี้ · ควรรู้</summary><div class="more-body">
      ${(() => { const cut = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; }, nm = t => cut(String(t || "").replace(/\s*[（(].*?[）)]/g, ""), 34);
        const list = (title, arr, vis) => { arr = arr.filter(Boolean); if (!arr.length) return ""; return `<div><b>${title}</b><ul class="plain hl">${arr.slice(0, vis).map(x => `<li>${E(x)}</li>`).join("")}</ul>${arr.length > vis ? `<details class="hlm"><summary>ดูต่ออีก ${arr.length - vis}</summary><ul class="plain hl">${arr.slice(vis).map(x => `<li>${E(x)}</li>`).join("")}</ul></details>` : ""}</div>`; };
        const st = ((m.day && m.day.stops) || []).filter(x => !/สถานี|Station|ฝากกระเป๋า|เช็ค/i.test(thOf(x, "name"))), star = st.filter(x => x.star), hl = (star.length >= 2 ? star.concat(st.filter(x => !x.star)) : st).slice(0, 8).map(x => nm(x.name));
        const ev = evFor(m.id, S.month).slice(0, 4).map(e => cut(e.name, 44) + " (" + (!evOk(e) ? "รอประกาศ" : e.confirmed2027 ? "ยืนยันปี 2027" : tx("กำหนดเดิมทุกปี", "same rule every year")) + ")");
        const noteTxt = mo && mo.note ? mo.note : (!mo ? "ยังไม่มีข้อมูลเดือน " + MTH[S.month] + " สำหรับเมืองนี้ — เช็คฤดูกาลและวันปิดก่อนไป" : "");
        const note = noteTxt.split(/\s*;\s*/).map(x => cut(x, 120)).filter(Boolean);
        const clo = (m.closures || []).map(x => cut(x, 110));
        return list("ไฮไลต์", hl, 4) + list("เดือนนี้", note, 2) + list("ควรรู้", clo, 1) + list(tx("ขับรถ", "Driving"), carNotes(m).map(x => cut(x, 150)), 2); })()}
      </div></details>
      <div class="actions"><button class="btn ${on ? "" : "pri"}" data-act="sel" data-id="${esc(m.id)}" aria-pressed="${on}">${on ? "✓ เลือกแล้ว (แตะเพื่อเอาออก)" : "+ เลือกเมืองนี้"}</button><button class="btn sm" data-act="addday" data-id="${esc(m.id)}">เป็นวันใหม่ทันที</button>${inTrip ? `<span class="tag ok">อยู่ในทริปแล้ว</span>` : ""}</div>
    </article>`;
  }
  function vLib() {
    S.lt = (S.themes || []).slice(); // the map fades and the place tags highlight by the one style setting (shared with the ready-made plans); the old separate style chips are gone
    let list = MODS.filter(m => m.kind === "daytrip" || m.kind === "city");
    if (AP.strat === "select" && AP.passes.length) list = list.filter(m => m.kind === "city" || AP.passes.some(pid => passCovers(pid, m.id)));
    if (AP.strat === "none") list = list.filter(m => m.kind === "city" || (m.kind !== "arrival" && m.kind !== "departure" && !apAnyPass(m.id)));
    const q = S.lq.trim().toLowerCase();
    let places = [];
    if (q) { const hit = m => (m.title + " " + (m.jp || "") + " " + (m.pitch || "") + " " + (m.region || "")).toLowerCase().includes(q);
      MODS.forEach(m => (m.day && m.day.stops || []).concat(m.more || []).forEach(s => { if (String(s.name).toLowerCase().includes(q)) places.push({ m, s }); }));
      places = places.slice(0, 14); list = list.filter(m => hit(m) || places.some(p => p.m.id === m.id)); }
    if (S.dpMode && S.dpNear !== false) { const ok = new Set(dpRank().list.filter(x => x.min <= 90).map(x => x.m.id)); list = list.filter(m => ok.has(m.id)); }
    const sorter = (a, b) => cityScore(b) - cityScore(a) || cmin(a) - cmin(b);
    let k = 0;
    S.cexp = S.cexp || {};
    const groupsOld = CATLIB.map(([key, title, sub]) => { const items = list.filter(m => catOf(m) === key).sort(sorter); if (!items.length) return "";
      const open = !!S.cexp[key] || items.length <= 12, shown = open ? items : items.slice(0, 10);
      return `<section class="pgrp rv" style="--i:${k + 3}"><div class="listhead"><h2>${esc(title)}</h2><span>${items.length} เมือง · ${esc(sub)} · 5 อันดับแรก = น่าไปที่สุดในหมวดนี้</span></div><div class="cards">${shown.map((m, q) => modCard(m, k++ + 4, q < 5 ? q + 1 : 0)).join("")}</div>${items.length > 12 ? `<div class="actions" style="margin-top:12px"><button class="btn" data-act="cmore" data-v="${esc(key)}">${open ? "แสดงน้อยลง" : "ดูเพิ่มอีก " + (items.length - 10) + " เมือง"}</button></div>` : ""}</section>`; }).join("");
    const CM = (HUBDATA[HB.id] || {}).cmap || {}, HASCM = Object.keys(CM).length > 0;
    const isNat = m => m.kind !== "city" && mThemes(m)[0] === "nature";
    const stopsOf = ms => { const seen = new Set(), out = []; ms.forEach(m => ((m.day && m.day.stops) || []).concat(m.more || []).forEach(s => { const n = String(s.name || "").trim(), kk = placeId(n); if (!n || seen.has(kk) || /→|^(เดิน|นั่ง|ขึ้น|กลับ|ต่อ|เรือ|รถ|ไป|ถึง|เช็ค|ฝาก|ซื้อ|พัก|ทาน|กิน|แวะ)\S*\s|เดินจาก|สถานี|Station|\bStn\b|ฝากกระเป๋า|เช็ค|แล้วไป|ตามจุด|ขากลับ|ขาไป|^(ร้านกาแฟ|มื้อ|เช่า)|ข้าวกลางวัน|Bus Terminal|ท่าเรือ\)$/i.test(n)) return; seen.add(kk); out.push({ n, star: !!s.star }); })); return out.sort((x, y) => y.star - x.star); };
    const cityGroups = () => { const g = new Map(); list.filter(m => !isNat(m)).forEach(m => { const c = CM[m.id] || ["x:" + m.id, "", shortT(m)]; if (!g.has(c[0])) g.set(c[0], { k: c[0], en: c[1], th: c[2], mods: [] }); g.get(c[0]).mods.push(m); });
      return [...g.values()].map(c => ({ ...c, base: c.mods.some(m => m.kind === "city") ? 1 : 0, best: Math.max(...c.mods.map(m => cityScore(m))), min: Math.min(...c.mods.map(m => cmin(m) || 999)) })).sort((x, y) => (y.base - x.base) || (y.best - x.best) || (x.min - y.min)); };
    S.copen = S.copen || {};
    const cityCard = (c, i) => { const open = !!S.copen[c.k], st = stopsOf(c.mods), pm = c.mods.slice().sort((x, y) => (cmin(x) || 999) - (cmin(y) || 999))[0], pic = c.mods.map(m => cityPic(m.id)).find(Boolean) || "", sc = Math.max(...c.mods.map(m => mscore(m, S.month)));
      return `<section class="citybox glass rv ${open ? "open" : ""}" style="--i:${i}">${pic}<button class="citytog" data-act="citytog" data-v="${esc(c.k)}" aria-expanded="${open}"><h3>${E(c.th)}${c.en ? ` <span class="jpn">${E(c.en)}</span>` : ""}</h3><span class="sub">${st.length} สถานที่เที่ยว · ${c.mods.length} แพ็คเที่ยว · ${esc(mins(pm))} จาก ${HB.short} · ${esc(MTH[S.month])} ${pips(sc)}</span><span class="citychev">${open ? "ซ่อน ▲" : "ดูสถานที่เที่ยว ▼"}</span></button>
        ${open ? `<div class="citybody"><b>สถานที่เที่ยวใน${E(c.th)} (${st.length})</b><ul class="plain citypl">${st.slice(0, 12).map(x => `<li data-ph="${esc(x.n)}">${x.star ? "★ " : ""}${E(x.n)}</li>`).join("")}</ul>${st.length > 12 ? `<details class="hlm"><summary>ดูสถานที่ทั้งหมดอีก ${st.length - 12} แห่ง</summary><ul class="plain citypl">${st.slice(12).map(x => `<li data-ph="${esc(x.n)}">${x.star ? "★ " : ""}${E(x.n)}</li>`).join("")}</ul></details>` : ""}<p class="sub" style="margin:10px 0 6px">แพ็คเที่ยวของเมืองนี้ (เลือกเข้าทริปได้)</p><div class="cards">${c.mods.map((m, q) => modCard(m, q + 1)).join("")}</div></div>` : ""}</section>`; };
    const citySec = !HASCM ? "" : (() => { const cs = cityGroups(); if (!cs.length) return ""; const open = !!S.cexp.city || cs.length <= 12, shown = open ? cs : cs.slice(0, 10);
      return `<section class="pgrp rv" style="--i:3"><div class="listhead"><h2>เมือง</h2><span>${cs.length} เมือง · แตะที่เมืองเพื่อดูสถานที่เที่ยวข้างใน</span></div><div class="cards citycards">${shown.map((c, q) => cityCard(c, q + 4)).join("")}</div>${cs.length > 12 ? `<div class="actions" style="margin-top:12px"><button class="btn" data-act="cmore" data-v="city">${open ? "แสดงน้อยลง" : "ดูเพิ่มอีก " + (cs.length - 10) + " เมือง"}</button></div>` : ""}</section>`; })();
    const natSec = !HASCM ? "" : (() => { const ns = list.filter(isNat).sort(sorter); if (!ns.length) return ""; const open = !!S.cexp.nat || ns.length <= 8, shown = open ? ns : ns.slice(0, 6);
      return `<section class="pgrp rv" style="--i:4"><div class="listhead"><h2>ธรรมชาติ</h2><span>${ns.length} จุด · ภูเขา ทะเล ทุ่งดอกไม้ อุทยาน (จุดที่จุดเด่นคือธรรมชาติ ไม่ใช่ตัวเมือง)</span></div><div class="cards">${shown.map((m, q) => modCard(m, q + 5)).join("")}</div>${ns.length > 8 ? `<div class="actions" style="margin-top:12px"><button class="btn" data-act="cmore" data-v="nat">${open ? "แสดงน้อยลง" : "ดูเพิ่มอีก " + (ns.length - 6) + " จุด"}</button></div>` : ""}</section>`; })();
    const groups = HASCM ? citySec + natSec : groupsOld;
    const topC = list.filter(m => m.kind === "daytrip" || m.kind === "city").slice().sort((a, b) => cityScore(b) - cityScore(a)).slice(0, 5);
    const apSel = (id, label, opts, cur) => `<label class="msel"><span>${E(label)}</span><select data-msel="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${E(l)}</option>`).join("")}</select></label>`;
    const apChip = (act, v, label, on) => `<button class="chip" aria-pressed="${on}" data-act="${act}" data-v="${esc(v)}">${label}</button>`;
    const selChips = S.sel.map(id => `<button class="chip" aria-pressed="true" data-act="selrm" data-id="${esc(id)}" data-ph="city:${esc(id)}">${E(shortT(MOD[id]))} ×</button>`).join("");
    const selbar = S.sel.length ? `<section class="glass selbar rv" style="--i:2"><div class="sec-h"><h2>เลือกไว้ ${S.sel.length} เมือง</h2><span class="aside">ให้ระบบจัดเป็นวันๆ ตามเมืองที่ไปด้วยกันได้</span></div>
        <div class="chips" style="margin-top:10px">${selChips}</div>
        <div class="actions"><button class="btn pri" data-act="apgo">${tx("จัดแพลนจาก " + S.sel.length + " เมืองที่เลือก", "Build a plan from " + S.sel.length + " picks")}</button><button class="btn" data-act="selclear">ล้างที่เลือก</button></div>${AP.err ? `<p class="ap-warn">${E(AP.err)}</p>` : ""}</section>` : "";
    const placeHtml = places.length ? sec("สถานที่ที่พบ", "แตะเพื่อเลือกเมืองและปักหมุดสถานที่นี้", `<div class="chips" style="margin-top:10px">${places.map(p => `<button class="chip" aria-pressed="${(S.want[p.m.id] || []).includes(p.s.name)}" data-act="wantstop" data-id="${esc(p.m.id)}" data-name="${esc(p.s.name)}" data-ph="${esc(p.s.name)}">${E(p.s.name)} · ${E(shortT(p.m))}</button>`).join("")}</div>`, 2) : "";
    return dpBanner() + `<div class="hero glass rv${S.how ? " how-on" : ""}" style="--i:0"><div class="hero-in"><span class="hero-kanji" aria-hidden="true">旅</span><span class="eyebrow">Build your own</span>
      <h1><span class="jp">行きたい所を選ぶ</span>เลือกเมืองหรือสถานที่ แล้วให้ระบบจัดวันให้</h1>${howBtn()}
      <p>เลือกเมืองหรือสถานที่ที่อยากไป ระบบจะจัดเป็นแผนรายวันให้ โดยดูว่าเมืองไหนไปด้วยกันได้ในวันเดียว และเรียงเมืองที่ใช้ pass ตัวเดียวกันให้ติดกัน</p></div></div>
      <section class="glass rv" style="--i:1"><div class="pick apnew">
        <div class="mfilter apf">${apSel("month", tx("เดือนที่ไป", "Month"), MONTHS.map(([v, l]) => [v, l]), S.month)}${themeBtn()}${apSel("len", tx("จำนวนวัน", "Days"), Array.from({ length: LEN_MAX - LEN_MIN + 1 }, (_, i) => [LEN_MIN + i, (LEN_MIN + i) + " " + tx("วัน", "days")]), S.len || 6)}</div>${themePanel()}
        ${(CAR_HUBS[HB.id] || []).length ? `<div class="chips" style="margin-top:10px">${apChip("apset", "mode:pt", tx("ขนส่งสาธารณะ / Pass", "Public transport / passes"), !AP.drive)}${apChip("apset", "mode:car", "🚗 " + tx("ขับรถเช่า", "Rental car"), AP.drive)}</div>` : ""}
        <p class="sub" style="margin:8px 0 0">${tx("ใช้ค่าเดียวกับหน้าแพลนสำเร็จรูป", "Same settings as the ready-made plans")}${AP.drive && (S.len || 6) < 4 ? " · " + tx("แผนขับรถเริ่มที่ 4 วัน", "self-drive plans start at 4 days") : ""}</p>
        <button class="btn sm" data-act="apadv" aria-expanded="${!!AP.adv}" style="margin-top:10px">${AP.adv ? "▲ " : "▼ "}${tx(AP.drive ? "ตั้งค่าเพิ่มเติม (สนามบินรับ-คืนรถ)" : "ตั้งค่าเพิ่มเติม (Pass · จังหวะ · ระยะเดินทาง)", AP.drive ? "More settings (car pick-up)" : "More settings (passes, pace, distance)")}</button>
        ${AP.adv ? `<div style="margin-top:10px">${apSteps(true)}</div>` : ""}</div></section>
      ${S.sel.length ? "" : `<section class="glass rv" style="--i:2"><div class="sec-h"><h2>${tx("เลือกที่อยากไป", "Pick where you want to go")}</h2></div><p class="sub" style="margin:6px 0 0">${tx("แตะเมืองบนแผนที่หรือในรายการด้านล่าง แล้วกดจัดแพลน ระบบจะจัดเป็นรายวันให้ ถ้ายังไม่รู้จะไปไหน ดูแพลนสำเร็จรูปก่อนได้", "Tap cities on the map or in the list below, then build: the planner turns them into days. Not sure where to go? Start from a ready-made plan.")}</p><div class="actions"><button class="btn" data-act="tab" data-tab="pick">${tx("ดูแพลนสำเร็จรูป", "See ready-made plans")}</button><button class="btn" data-act="apgo">${tx("จัดให้เลยโดยไม่เลือกเมือง", "Build without picking")}</button></div>${AP.err ? `<p class="ap-warn">${E(AP.err)}</p>` : ""}</section>`}
      ${selbar}<section class="glass rv" style="--i:2"><div class="pick"><div class="step"><span class="label">ค้นหาเมืองหรือสถานที่</span><input class="inp" id="lq" type="search" value="${esc(S.lq)}" placeholder="เช่น Zenkoji, Toshogu, Hakkoda, ซูชิ"></div></div></section>
      ${placeHtml}
      ${(() => { const mapOk = HASCM, cv = mapOk ? (S.cview || "map") : "list";
        const tog = mapOk ? `<div class="chips" style="margin:2px 2px 12px"><button class="chip" aria-pressed="${cv === "map"}" data-act="cview" data-v="map">แผนที่</button><button class="chip" aria-pressed="${cv === "list"}" data-act="cview" data-v="list">รายการ (จัดกลุ่มตามเมือง)</button></div>` : "";
        return tog + (cv === "map" ? kansaiMap(true) : (groups || `<p class="empty">ไม่พบเมืองที่ตรงกับตัวกรอง</p>`)); })()}`;
  }
  const planNotesCard = () => (S.planNotes && S.planNotes.length) ? sec(`${ic("check", "sm")} ระบบจัดวันให้แล้ว`, `${TRIP.days.length} วัน`, `<ul class="warnlist">${S.planNotes.map(n => `<li>${ic("check", "sm")}<span>${E(n)}</span></li>`).join("")}</ul><div class="actions"><button class="btn sm" data-act="dismissnotes">ปิดข้อความนี้</button></div>`, 0) : "";

  function tripSummaryText() {
    const out = ["แพลนทริปญี่ปุ่น (ฐาน " + HB.short + ") เลือกตัวเลือกของวันที่ชอบได้"];
    TRIP.days.forEach((d, i) => { const names = d.opts.map(id => MOD[id].title + (MOD[id].fromUeno?.minutes ? ` (${mins(MOD[id])})` : ""));
      out.push(`วัน ${i + 1}: ` + (names.length > 1 ? names.map((n, k) => String.fromCharCode(65 + k) + ") " + n).join(" / ") : names[0])); });
    return out.join("\n");
  }

  // ---------- weather per trip day: Open-Meteo (free, no key, CC BY 4.0). Shown only when S.tstart puts the day inside the 16-day forecast; one request per base city per page view, last result cached in localStorage (works offline); silent on any failure
  // one forecast per place (about 11 km grid) for the days inside the 16-day window; several places go in one request; answers are kept on the device for offline use
  const WX = { by: {}, at: {}, want: {}, asked: {}, t: 0 }, WXK = "jp:wx2";
  const wxOk = d => d && ["time", "weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_probability_max"].every(f => Array.isArray(d[f]) && d[f].length === d.time.length);
  try { Object.entries(JSON.parse(localStorage.getItem(WXK)) || {}).forEach(([k, x]) => { if (x && wxOk(x.d)) { WX.by[k] = x.d; WX.at[k] = +x.t || 0; } }); } catch (e) { }
  const wxDate = k => { const t = S.tstart; if (!/^\d{4}-\d{2}-\d{2}$/.test(t || "")) return ""; const dt = new Date(t + "T00:00:00Z"); return isNaN(dt) ? "" : new Date(dt.getTime() + k * 864e5).toISOString().slice(0, 10); };
  const wxCode = c => c === 0 ? ["☀️", "แจ่มใส", "Clear"] : c <= 2 ? ["🌤️", "มีเมฆบางส่วน", "Partly cloudy"] : c === 3 ? ["☁️", "เมฆมาก", "Overcast"] : c <= 48 ? ["🌫️", "หมอก", "Fog"] : c <= 57 ? ["🌦️", "ฝนปรอย", "Drizzle"] : c <= 67 ? ["🌧️", "ฝนตก", "Rain"] : c <= 77 || c === 85 || c === 86 ? ["🌨️", "หิมะ", "Snow"] : c <= 82 ? ["🌦️", "ฝนซู่", "Showers"] : ["⛈️", "พายุฝนฟ้าคะนอง", "Thunderstorm"];
  // the middle of the day's stops; within 15 km of the base it is simply the base city
  const wxPlace = d => { const base = { c: HB.coord, n: HB.short }, p = ((d && d.stops) || []).map(s => pg(s.gps)).filter(Boolean); if (!p.length) return base; const md = i => { const a = p.map(x => x[i]).sort((x, y) => x - y); return a[a.length >> 1]; }, c = [md(0), md(1)]; if (hav(c, HB.coord) < 15) return base;
    const m = MOD[d.mod || d.mid], a = String(d.area || "").split(/[·/→,(（+–]|\s-\s/)[0].trim(); return { c, n: (m && !/^pd~/.test(m.id) ? shortT(m) : "") || a || HB.short }; };
  const wxKey = c => c.map(x => x.toFixed(1)).join(",");
  const wxDay = (k, inPlan) => { try { if (inPlan) { const p = cur(); return p ? planDays(p)[k] : null; } return tripPlan().days[k]; } catch (e) { return null; } };
  const wxAhead = k => { const t = wxDate(k); if (!t) return -1; return Math.round((new Date(t + "T00:00:00") - new Date(new Date().toDateString())) / 864e5); }; // days from today
  const wxWant = c => { const k = wxKey(c); if (WX.asked[k] || Date.now() - (WX.at[k] || 0) < 36e5) return; WX.want[k] = c; if (!WX.t) WX.t = setTimeout(wxFetch, 80); };
  const wxFetch = async () => { WX.t = 0; const ks = Object.keys(WX.want).slice(0, 16), cs = ks.map(k => WX.want[k]); WX.want = {}; if (!ks.length) return; ks.forEach(k => { WX.asked[k] = 1; });
    try { const ac = new AbortController(), to = setTimeout(() => ac.abort(), 6000), f = i => cs.map(c => c[i].toFixed(2)).join(",");
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${f(0)}&longitude=${f(1)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTokyo&forecast_days=16`, { signal: ac.signal }).finally(() => clearTimeout(to));
      if (!r.ok) return; const j = await r.json(), L = Array.isArray(j) ? j : [j], now = Date.now(); L.forEach((x, i) => { if (ks[i] && x && wxOk(x.daily)) { WX.by[ks[i]] = x.daily; WX.at[ks[i]] = now; } });
      const keep = {}; Object.keys(WX.by).filter(k => now - WX.at[k] < 2 * 864e5).sort((a, b) => WX.at[b] - WX.at[a]).slice(0, 24).forEach(k => { keep[k] = { t: WX.at[k], d: WX.by[k] }; }); try { localStorage.setItem(WXK, JSON.stringify(keep)); } catch (e) { } wxPaint();
    } catch (e) { /* offline / blocked / timeout: no weather line */ } };
  const wxHtml = (k, inPlan) => {
    const ah = wxAhead(k); if (ah < 0 || ah > 15) return ""; const day = wxDay(k, inPlan), w0 = wxPlace(day); wxWant(w0.c);
    const d = WX.by[wxKey(w0.c)], i = d ? d.time.indexOf(wxDate(k)) : -1; if (i < 0) return "";
    const c = d.weather_code[i], hi = d.temperature_2m_max[i], lo = d.temperature_2m_min[i], p = d.precipitation_probability_max[i]; if (![c, hi, lo].every(Number.isFinite)) return "";
    const snowy = (c >= 71 && c <= 77) || c === 85 || c === 86 || lo <= 1, w = wxCode(c), wet = (Number.isFinite(p) && p >= 60) || c >= 51, hasB = !!(day && day.planB);
    return `${E(w0.n)}: ${w[0]} ${esc(tx(w[1], w[2]))} · ${Math.round(hi)}°/${Math.round(lo)}°${Number.isFinite(p) ? ` · ${esc(snowy ? tx("ฝน/หิมะ", "Rain/snow") : tx("ฝน", "Rain"))} ${Math.round(p)}%` : ""} <a href="https://open-meteo.com/" target="_blank" rel="noopener">${esc(tx("สภาพอากาศ", "Weather"))}: Open-Meteo.com</a>${wet && hasB ? `<br><button class="btn sm" data-act="wxplanb" style="margin-top:4px">☔ ${esc(tx("ฝนมีโอกาสสูง ดูแผนสำรองของวันนี้", "Rain likely: see today's backup plan"))}</button>` : ""}`;
  };
  const wxPaint = () => document.querySelectorAll("[data-wx]").forEach(el => { el.innerHTML = wxHtml(+el.dataset.wx, el.dataset.wxp === "1"); });
  // ask for every trip day inside the window at once, so the whole trip is on the device before going offline
  const wxLoad = () => { try { if (!TRIPMINE || !S.tstart) return; tripPlan().days.forEach((d, k) => { const a = wxAhead(k); if (a >= 0 && a <= 15) wxWant(wxPlace(d).c); }); } catch (e) { } };

  // ---------- trip helpers: my hotel, walking, closing days, flights, luggage, best area, food search (all work without a server)
  const DAYIN = d => { const p = ((d && d.stops) || []).map(s => ({ s, c: pg(s.gps) })).filter(x => x.c); return p; };
  const isoOk = t => /^\d{4}-\d{2}-\d{2}$/.test(t || ""), jpToday = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), jpClock = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(11, 16); // Japan has no daylight saving time
  const dayGap = (a, b) => Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 864e5);
  // stations and lines (data/stations.json, scripts/build_stations.py) are only fetched when a hotel is set or searched
  // nearest numbered exit of a station for places in the big cities (data/exits.json, scripts/build_exits.py); not shown where the text already names an exit
  let EXITS = null, EXITP = null; const exitLoad = () => EXITP || (EXITP = fetch("data/exits.json").then(r => r.ok ? r.json() : null).then(j => { EXITS = j || {}; bgDraw("trip", "plan"); }).catch(() => { EXITS = {}; }));
  const exitLine = s => { const c = pg(s.gps); if (!c || /ทางออก|\bexit\b/i.test((s.hi || "") + (s.tip || "") + s.name)) return ""; if (!EXITS) { exitLoad(); return ""; } const x = EXITS[c.map(v => v.toFixed(4)).join(",")]; return x ? `<p class="sub" style="margin:6px 0 0">${ic("walk", "sm")} ${E(tx("ทางออกที่ใกล้: สถานี " + x[0] + " ทางออก " + x[1] + " เดินราว " + x[2] + " นาที", "Nearby exit: " + x[0] + " Station, exit " + x[1] + ", about " + x[2] + " min on foot"))}</p>` : ""; };
  let STN = null, STNP = null, ELEV = null, ELEVP = null;
  const stnLoad = () => STNP || (STNP = fetch("data/stations.json").then(r => r.ok ? r.json() : null).then(j => { if (!j) { STNP = null; return; } const by = {}; j.s.forEach((s, i) => s[4].forEach(l => { (by[l] = by[l] || []).push(i); })); j.by = by; j.memo = {}; STN = j; bgDraw("trip", "plan"); }).catch(() => { STNP = null; }));
  const elevLoad = () => ELEVP || (ELEVP = fetch("data/elev.json").then(r => r.ok ? r.json() : null).then(j => { ELEV = j || {}; bgDraw("trip", "plan"); }).catch(() => { ELEV = {}; }));
  const stName = s => s[0] + (s[1] ? " (" + s[1] + ")" : ""), wMin = km => Math.max(1, Math.round(km * 1.3 / 4 * 60)), lineSh = l => STN.l[l][1] === 1, lineFast = l => /Rapid|Express|Skyliner/.test(STN.l[l][0]);
  const nearSt = (c, km, n, shin) => { const out = []; STN.s.forEach((s, i) => { if (Math.abs(s[2] - c[0]) > km / 100 || Math.abs(s[3] - c[1]) > km / 80) return; if (shin ? !s[4].some(lineSh) : s[4].every(lineSh)) return; const d = hav(c, [s[2], s[3]]); if (d <= km) out.push({ i, d }); }); return out.sort((a, b) => a.d - b.d).slice(0, n); };
  // a rough route between two points from the station map: no timetable, up to three trains. Result: { t, x, y, rides: [{ i, j, l }] } (x and y: first and last station with their walking distance)
  const flat = (p, q) => { const a = (p[0] - q[0]) * 111.2, b = (p[1] - q[1]) * 91; return Math.sqrt(a * a + b * b); };
  const rideMin = (d, l) => 4 + d * 1.15 / (Math.min(30 + d * .9, 62) * (lineFast(l) ? 1.2 : 1)) * 60;
  const nextTo = i => { const M = STN.nb || (STN.nb = {}); if (M[i]) return M[i]; const s = STN.s[i], out = []; STN.s.forEach((t, j) => { if (j !== i && Math.abs(s[2] - t[2]) < .004 && Math.abs(s[3] - t[3]) < .005) { const d = flat([s[2], s[3]], [t[2], t[3]]); if (d <= .35) out.push([j, d]); } }); return M[i] = out; };
  const railRoute = (a, b) => {
    const mk = a.concat(b).map(x => x.toFixed(3)).join(), hit = STN.memo[mk]; if (hit !== undefined) return hit;
    const P = STN.p || (STN.p = STN.s.map(s => [s[2], s[3]])), D = flat(a, b), ok = STN.s.map((_, i) => flat(a, P[i]) + flat(P[i], b) < D * 1.35 + 6), aw = (c, d) => isAir(c) ? 5 : wMin(d), A = nearSt(a, isAir(a) ? 1.9 : 1.3, 7), B = nearSt(b, isAir(b) ? 1.9 : 1.6, 6), end = {}; B.forEach(y => { end[y.i] = aw(b, y.d); });
    let best = null, cur = {}; A.forEach(x => { cur[x.i] = { t: aw(a, x.d), x, r: [] }; });
    for (let k = 0; k < 3; k++) { const board = {}; // line -> places to get on
      Object.keys(cur).forEach(i => { i = +i; const c = cur[i], put = (j, t) => STN.s[j][4].forEach(l => { if (lineSh(l) || c.r.some(z => z.l === l)) return; (board[l] = board[l] || []).push([j, t, c]); }); put(i, c.t + (k ? 6 : 0)); if (k) nextTo(i).forEach(([j, d]) => put(j, c.t + 6 + wMin(d))); });
      const nx = {}; Object.keys(board).forEach(l => { l = +l; const on = board[l].sort((p, q) => p[1] - q[1]).slice(0, 14); STN.by[l].forEach(j => { if (!ok[j]) return; let m = null; on.forEach(([i, t, c]) => { if (i === j) return; const v = t + rideMin(flat(P[i], P[j]), l); if (!m || v < m.t) m = { t: v, x: c.x, r: c.r.concat({ i, j, l }) }; }); if (!m || (best && m.t >= best.t)) return;
        if (end[j] !== undefined && (!best || m.t + end[j] < best.t)) best = { t: m.t + end[j], x: m.x, y: { i: j, m: end[j] }, rides: m.r }; if (!nx[j] || m.t < nx[j].t) nx[j] = m; }); });
      cur = nx; }
    if (best) best.x.m = aw(a, best.x.d); return STN.memo[mk] = best; };
  const myHotels = () => Array.isArray(S.myhs) ? S.myhs.filter(h => h && Array.isArray(h.c) && h.c.length === 2 && h.c.every(Number.isFinite)) : [];
  const AIRC = [[35.772, 140.393], [35.549, 139.78], [34.432, 135.23], [34.785, 135.438], [34.858, 136.805], [33.585, 130.451], [42.775, 141.692], [38.14, 140.917], [26.196, 127.646], [34.633, 135.224]], isAir = c => AIRC.some(a => hav(a, c) < 3);
  const gmDir = (a, b) => "https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=" + a.join(",") + "&destination=" + b.join(",");
  // the hotel used on a day: the saved one nearest to the day's places
  const hotelOfDay = d => { const H = myHotels(), p = DAYIN(d).filter(x => !isAir(x.c)); if (!H.length) return null; const q = p.length ? p : DAYIN(d); if (!q.length) return null; const best = H.map(h => ({ h, k: Math.min(...q.map(x => hav(h.c, x.c))) })).sort((a, b) => a.k - b.k)[0]; return best.k <= 400 ? best.h : null; };
  const routeText = r => { const Z = STN.s, foot = m => tx(" เดินราว " + m + " นาที", ", about " + m + " min on foot"); return tx("ขึ้นที่ ", "Board at ") + stName(Z[r.x.i]) + foot(r.x.m) + " · " + r.rides.map((z, k) => { const pv = k && r.rides[k - 1]; return (k ? tx(" → เปลี่ยนที่ ", " → change at ") + Z[pv.j][0] + (Z[pv.j][0] !== Z[z.i][0] ? " / " + Z[z.i][0] : "") + " → " : "") + STN.l[z.l][0]; }).join("") + tx(" · ลง ", " · get off at ") + stName(Z[r.y.i]) + foot(r.y.m) + tx(" · รวมราว " + Math.round(r.t / 5) * 5 + " นาที", " · about " + Math.round(r.t / 5) * 5 + " min in all"); };
  // { h, legs: [{ k: "go"|"back", from, to, text }] } for a day, or null
  const hotelDay = d => {
    if (!STN) { if (myHotels().length) stnLoad(); return null; } const h = hotelOfDay(d); if (!h) return null; const p = DAYIN(d); if (!p.length) return null;
    const legs = [], leg = (k, a, b) => { const km = hav(a, b); if (km < .15) return; let text = "";
      if (km <= 1.2) text = tx("เดินราว " + wMin(km) + " นาที", "About " + wMin(km) + " min on foot");
      else if (km <= 75) { const r = railRoute(a, b); text = r && (km > 2.2 || r.t < wMin(km)) ? routeText(r) : km <= 2.5 ? tx("เดินราว " + wMin(km) + " นาที หรือนั่งแท็กซี่", "About " + wMin(km) + " min on foot, or a taxi") : tx("รถไฟไปไม่ถึงใกล้ ๆ หรือต้องเปลี่ยนหลายต่อ ดูเส้นทางใน Google Maps", "Trains do not stop nearby or need many changes: see the route in Google Maps"); }
      else { const H = k === "go" ? a : b, t = String(d.transit || "") + " " + (d.stops || []).map(s => s.name).join(" "), sh = /shinkansen|ชินคันเซ็น|新幹線|nozomi|hikari|sakura \d/i.test(t) ? nearSt(H, 40, 1, true)[0] : null, r = sh && sh.d > 1.2 ? railRoute(H, [STN.s[sh.i][2], STN.s[sh.i][3]]) : null;
        text = sh ? tx("สถานีชินคันเซ็นใกล้ที่พักที่สุดคือ ", "The nearest Shinkansen station to the hotel is ") + stName(STN.s[sh.i]) + (sh.d <= 1.2 ? tx(" เดินราว " + wMin(sh.d) + " นาที", ", about " + wMin(sh.d) + " min on foot") : r ? " · " + (k === "go" ? routeText(r) : tx("แล้วต่อ ", "then ") + STN.l[r.rides[0].l][0]) : "") : tx("เดินทางไกล ดูขบวนที่หัวข้อการเดินทาง", "A long trip: see the trains under Transport"); }
      legs.push({ k, a, b, text }); };
    const first = p[0], last = p[p.length - 1], air0 = isAir(first.c), air1 = p.length > 0 && isAir(last.c);
    if (air0 && !air1) { leg("in", first.c, h.c); if (p.length > 1 && hav(last.c, h.c) > 1.3) leg("back", last.c, h.c); }
    else { leg("go", h.c, first.c); if (air1 && p.length > 1) leg("air", h.c, last.c); else if (p.length > 1 && hav(last.c, h.c) > 1.3) leg("back", last.c, h.c); }
    return legs.length ? { h, legs } : null; };
  const LEGN = { go: () => tx("ไปจุดแรก", "To the first stop"), back: () => tx("กลับที่พัก", "Back to the hotel"), in: () => tx("จากสนามบินไปที่พัก", "Airport to the hotel"), air: () => tx("ไปสนามบิน", "To the airport") };
  const hotelDayText = d => { const r = hotelDay(d); return r ? r.legs.map(l => LEGN[l.k]() + ": " + l.text).join("\n") : ""; };
  const hotelDayHtml = d => { const r = hotelDay(d); if (!r) return ""; return `<div class="wide keep"><dt>${E(tx("จากที่พัก", "From my hotel"))}</dt><dd>${r.legs.map(l => `<p style="margin:0 0 6px"><b>${E(LEGN[l.k]())}</b> ${E(l.text)} <a href="${esc(gmDir(l.a, l.b))}" target="_blank" rel="noopener">${E(tx("เวลาจริงใน Google Maps", "Real times in Google Maps"))}</a></p>`).join("")}<span class="sub">${E(r.h.n)} · ${E(tx("คำนวณจากแผนที่สถานี ไม่ใช่ตารางเดินรถ", "Worked out from the station map, not from timetables") + (d._pn ? tx(" วันนี้ใช้ " + d._pn + " ถ้ามีเส้นทางที่พาสครอบคลุม ใช้เส้นนั้นแทนได้", ". You use " + d._pn + " today: take a route it covers if there is one") : ""))} <button class="btn sm" data-act="myhgo">${E(tx("เปลี่ยนที่พัก", "Change hotel"))}</button></span></dd></div>`; };
  const hotelAsk = d => myHotels().length || !DAYIN(d).length ? "" : `<div class="wide"><dt>${E(tx("จากที่พัก", "From my hotel"))}</dt><dd><button class="btn sm" data-act="myhgo">${E(tx("ใส่ที่พัก เพื่อดูสถานีที่ต้องขึ้น", "Add your hotel to see where to board"))}</button></dd></div>`;
  // ---- the "my hotel" card
  const myHotelCard = () => { const H = myHotels(); if (H.length) stnLoad();
    const row = (h, i) => { const n = STN ? nearSt(h.c, 1.5, 4) : []; return `<li><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${E(h.n)}</b><button class="btn sm" data-act="myhrm" data-v="${i}" aria-label="${E(tx("เอาที่พักนี้ออก", "Remove this hotel"))}">×</button></div>${!STN ? "" : n.length ? `<ul class="near-l" style="margin:4px 0 0;padding-left:18px">${n.map(x => { const s = STN.s[x.i]; return `<li>${E(stName(s))} · ${E(tx("เดินราว " + wMin(x.d) + " นาที", "about " + wMin(x.d) + " min on foot"))}<br><span class="sub">${s[4].filter(l => !lineSh(l)).slice(0, 5).map(l => E(STN.l[l][0])).join(" · ")}</span></li>`; }).join("")}</ul>` : `<p class="sub">${E(tx("ไม่มีสถานีรถไฟในระยะเดิน", "No railway station within walking distance"))}</p>`}</li>`; };
    return `<div id="myHotel">${sec(`${ic("bed", "sm")} ${tx("ที่พักของฉัน", "My hotel")}`, "", `<p style="margin:4px 0 8px">${E(tx("ใส่ที่พัก แล้วทุกวันจะบอกว่าต้องขึ้นรถที่สถานีไหน สายไหน และเดินกี่นาที", "Add your hotel and each day shows which station to board at, which line, and how far you walk"))}</p>${H.length ? `<ul class="xl">${H.map(row).join("")}</ul>` : ""}
      <label class="sub" for="myhq">${E(tx("ชื่อสถานีใกล้ที่พัก (ภาษาอังกฤษหรือญี่ปุ่น) พิกัด หรือลิงก์ Google Maps", "A station near the hotel, coordinates, or a Google Maps link"))}</label><input id="myhq" class="inp" type="text" autocomplete="off" placeholder="Namba · 34.6655, 135.5010" style="margin-top:6px;width:100%"><div id="myhres" class="chips" style="margin-top:8px"></div>
      <p class="sub" style="margin:8px 0 0">${E(tx("หาพิกัด: ใน Google Maps แตะค้างที่ตัวที่พัก แล้วคัดลอกตัวเลขสองชุดมาวางที่นี่ ใส่ได้หลายที่ถ้าเปลี่ยนที่พัก ข้อมูลนี้ไม่ติดไปกับลิงก์แชร์", "To get coordinates, long-press the hotel in Google Maps and copy the two numbers here. Add several if you change hotels. This is not included in share links"))}</p>`, 0)}</div>`; };
  const myhFind = q => { q = String(q || "").trim(); let m = q.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || q.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || q.match(/(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
    if (m) { const c = [+m[1], +m[2]], nm = (q.match(/\/place\/([^/@]+)/) || [])[1]; let n = ""; try { n = nm ? decodeURIComponent(nm.replace(/\+/g, " ")).slice(0, 60) : ""; } catch (e) { } return c[0] > 24 && c[0] < 46 && c[1] > 122 && c[1] < 146 ? [{ n: n || tx("ที่พัก ", "Hotel ") + c.map(x => x.toFixed(4)).join(", "), c }] : { err: tx("พิกัดนี้ไม่ได้อยู่ในญี่ปุ่น", "These coordinates are not in Japan") }; }
    if (/goo\.gl|https?:/i.test(q)) return { err: tx("ลิงก์นี้ไม่มีพิกัด เปิดลิงก์ในเบราว์เซอร์แล้วคัดลอกที่อยู่เว็บแบบยาว หรือคัดลอกพิกัดแทน", "This link has no coordinates in it. Open it in a browser and copy the long address, or copy the coordinates") };
    if (q.length < 2 || !STN) return []; const k = q.toLowerCase().replace(/\s*(station|สถานี|駅)\s*/g, "").replace(/[\s-]+/g, ""), nz = s => s.toLowerCase().replace(/[\s-]+/g, ""), hub = HB.coord;
    return STN.s.map(s => { const a = nz(s[0]), r = a === k || s[1] === q || s[1] === k ? 0 : a.startsWith(k) || (s[1] && s[1].startsWith(k)) ? 1 : a.includes(k) ? 2 : 9; return { s, r, d: r < 9 ? hav(hub, [s[2], s[3]]) : 0 }; }).filter(x => x.r < 9).sort((a, b) => a.r - b.r || a.d - b.d).slice(0, 8).map(x => ({ n: x.s[0] + tx(" (สถานี)", " Station"), c: [x.s[2], x.s[3]], l: stName(x.s) })); };
  let MYHF = []; const myhShow = () => { const el = document.getElementById("myhres"), q = document.getElementById("myhq"); if (!el || !q) return; const r = myhFind(q.value); MYHF = Array.isArray(r) ? r : [];
    el.innerHTML = r.err ? `<p class="mc-note warnt" role="alert">${E(r.err)}</p>` : MYHF.length ? MYHF.map((x, i) => `<button class="chip" data-act="myhadd" data-v="${i}">+ ${E(x.l || x.n)}</button>`).join("") : q.value.trim().length > 1 && STN ? `<p class="sub">${E(tx("ไม่พบสถานีชื่อนี้ ลองชื่อภาษาอังกฤษ หรือวางพิกัด", "No station with this name. Try the English name or paste coordinates"))}</p>` : ""; };
  document.addEventListener("input", e => { if (e.target && e.target.id === "myhq") { stnLoad().then(myhShow); myhShow(); } });
  // ---- walking per day: legs short enough to walk (straight line x 1.3), about 800 m of station walks for a ride, stairs named in the text
  const stepsOf = d => { const out = []; (d.stops || []).forEach(s => { const m = ((s.hi || "") + " " + (s.tip || "")).match(/(\d[\d,]{1,4})\s*(?:ขั้น(?!ต่ำ|ตอน)|(?:stone )?steps\b)/); if (m && +m[1].replace(/,/g, "") >= 50 && +m[1].replace(/,/g, "") <= 5000) out.push([m[1], s.name]); }); return out; };
  const walkDay = d => { const p = DAYIN(d); if (p.length < 2) return null; let km = 0, up = 0, rides = 0; const el = c => ELEV ? ELEV[c.map(x => x.toFixed(3)).join(",")] : undefined;
    for (let i = 0; i < p.length - 1; i++) { const L = legOf(p[i].c, p[i + 1].c); if (L.mode === "same") continue; if (L.mode === "walk") { km += L.road; const a = el(p[i].c), b = el(p[i + 1].c); if (a !== undefined && b !== undefined && b - a > 12) up += b - a; } else { rides++; km += L.mode === "either" ? Math.min(L.road, 1) : .8; } }
    return { km, up, rides, steps: stepsOf(d) }; };
  const walkText = d => { const w = walkDay(d); if (!w || w.km < .3) return ""; return tx("ราว " + w.km.toFixed(1) + " กม. ระหว่างจุด", "About " + w.km.toFixed(1) + " km between places") + (w.up >= 30 ? tx(" · ขึ้นเนินรวมราว " + Math.round(w.up / 10) * 10 + " ม.", " · about " + Math.round(w.up / 10) * 10 + " m uphill") : "") + (w.steps.length ? " · " + w.steps.slice(0, 2).map(x => tx("บันได " + x[0] + " ขั้นที่ ", x[0] + " steps at ") + x[1]).join(", ") : ""); };
  const walkCard = days => { elevLoad(); const W = days.map(walkDay), mx = Math.max(...W.map(w => w ? w.km : 0)); if (!mx) return ""; const top = W.reduce((b, w, i) => w && (b < 0 || w.km > W[b].km) ? i : b, -1);
    return sec(`${ic("walk", "sm")} ${tx("เดินวันละเท่าไร", "Walking per day")}`, "", `<p style="margin:4px 0 10px">${E(tx("วันที่เดินมากสุดคือวันที่ " + (top + 1) + " ราว " + W[top].km.toFixed(1) + " กม.", "Day " + (top + 1) + " has the most walking, about " + W[top].km.toFixed(1) + " km"))}</p><table class="wkt" style="width:100%;border-collapse:collapse"><tbody>${W.map((w, i) => w ? `<tr><td style="white-space:nowrap;padding:3px 8px 3px 0">${E(tx("วัน " + (i + 1), "Day " + (i + 1)))}</td><td style="width:60%"><div style="height:8px;border-radius:4px;background:var(--shu);width:${Math.max(3, Math.round(w.km / mx * 100))}%"></div></td><td class="num" style="white-space:nowrap;padding-left:8px">${w.km.toFixed(1)} ${E(tx("กม.", "km"))}${w.up >= 30 ? `<br><span class="sub">${E(tx("ขึ้นเนิน ", "up "))}${Math.round(w.up / 10) * 10} ${E(tx("ม.", "m"))}</span>` : ""}</td></tr>` : "").join("")}</tbody></table><p class="mp-note">${E(tx("ประมาณจากระยะระหว่างจุด รวมเดินเข้าออกสถานี ไม่รวมเดินภายในสถานที่ ซึ่งมักเพิ่มอีกหลายกิโลเมตร ความสูงจาก Open-Meteo", "Estimated from the distance between places, with station walks. Walking inside each place is not counted and often adds several km. Heights from Open-Meteo"))}</p>`, 3); };
  // ---- closing days and Japanese public holidays (Cabinet Office list, read 23 Dec 2026)
  const JPH = { "2027-01-01": ["วันปีใหม่", "New Year's Day"], "2027-01-11": ["วันบรรลุนิติภาวะ", "Coming of Age Day"], "2027-02-11": ["วันสถาปนาประเทศ", "National Foundation Day"], "2027-02-23": ["วันคล้ายวันพระราชสมภพจักรพรรดิ", "Emperor's Birthday"], "2027-03-21": ["วันวสันตวิษุวัต", "Vernal Equinox Day"], "2027-03-22": ["วันหยุดชดเชย", "Substitute holiday"], "2027-04-29": ["วันโชวะ", "Showa Day"], "2027-05-03": ["วันรัฐธรรมนูญ", "Constitution Day"], "2027-05-04": ["วันสีเขียว", "Greenery Day"], "2027-05-05": ["วันเด็ก", "Children's Day"], "2027-07-19": ["วันทะเล", "Marine Day"], "2027-08-11": ["วันภูเขา", "Mountain Day"], "2027-09-20": ["วันเคารพผู้สูงอายุ", "Respect for the Aged Day"], "2027-09-23": ["วันศารทวิษุวัต", "Autumnal Equinox Day"], "2027-10-11": ["วันกีฬา", "Sports Day"], "2027-11-03": ["วันวัฒนธรรม", "Culture Day"], "2027-11-23": ["วันขอบคุณแรงงาน", "Labour Thanksgiving Day"] };
  const WDT = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"], WDE = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const wdIx = s => { const t = String(s).toLowerCase(); let i = WDT.findIndex(x => t.startsWith(x.slice(0, 5))); return i < 0 ? WDE.findIndex(x => t.startsWith(x.slice(0, 3).toLowerCase())) : i; };
  // weekly closing days written in a text: [{ wd, nth, ex }]
  const closedIn = t => { t = String(t || ""); if (!/ปิด|หยุด|clos/i.test(t)) return []; const out = [], WT = "(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)", WE = "(?:Sun|Mon|Tues?|Wed(?:nes)?|Thu(?:rs)?|Fri|Sat(?:ur)?)(?:days?)?\\b", add = (m, list, pre) => { const at = m.index + pre, tail = t.slice(at, at + 90).split(/[;\n]| · /)[0]; const nt = (m[0] + t.slice(m.index + m[0].length, m.index + m[0].length + 34)).match(/ที่\s*(\d(?:[\s,]*(?:และ)?\s*\d)*)\s*ของเดือน|((?:first|second|third|fourth|1st|2nd|3rd|4th)(?:[\s,]*(?:and)?\s*(?:first|second|third|fourth|1st|2nd|3rd|4th))*)/i); const nth = nt ? (nt[1] || nt[2]).toLowerCase().replace(/first/g, "1").replace(/second/g, "2").replace(/third/g, "3").replace(/fourth/g, "4").match(/\d/g).map(Number) : null; list.forEach(w => { const wd = wdIx(w); if (wd >= 0) out.push({ wd, nth, ex: tail.trim() }); }); }; let m;
    const r1 = new RegExp("(?:(^|[^เ])ปิด|(^|[^น])หยุด)((?:(?!เปิด|ยกเว้น|ถัดไป|หยุดราชการ|หยุดนักขัต)[^;\\n]){0,18}?)(?:ทุก)?(?:วัน)?(" + WT + "(?:\\s*(?:และ|หรือ|กับ|,|/|–|-| )\\s*(?:วัน)?" + WT + ")*)", "g"); while ((m = r1.exec(t))) add(m, m[4].match(new RegExp(WT, "g")), (m[1] || m[2] || "").length);
    const r4 = new RegExp("วัน(" + WT + ")\\s*\\(?ปิด", "g"); while ((m = r4.exec(t))) add(m, [m[1]], 0);
    const r3 = new RegExp("และบางวัน(" + WT + ")", "g"); if (/ปิด/.test(t)) while ((m = r3.exec(t))) add(m, [m[1]], 3);
    const r2 = new RegExp("\\b(closed?|closes|closing day:?)((?:(?!open|except)[^;.\\n]){0,24}?)\\b(" + WE + "(?:\\s*(?:and|or|,|/|–|-)\\s*" + WE + ")*)", "gi"); while ((m = r2.exec(t))) add(m, m[3].match(new RegExp(WE, "gi")), 0);
    return out; };
  // what may be shut on a date: [{ name, ex, hol }]
  const shutOn = (d, iso) => { if (!d || !isoOk(iso)) return []; const dt = new Date(iso + "T00:00:00Z"), wd = dt.getUTCDay(), nth = Math.ceil(dt.getUTCDate() / 7), hol = JPH[iso], out = [], seen = new Set();
    const see = (x, texts, food) => { const hit = texts.flatMap(closedIn).find(c => c.wd === wd && (!c.nth || c.nth.includes(nth))); if (!hit || seen.has(x.name)) return; seen.add(x.name); out.push({ name: x.name, ex: hit.ex, hol: !!hol, food }); };
    (d.stops || []).forEach(s => see(s, [s.name, s.hi, s.tip, s.book, s.cost])); (d.eats || []).forEach(s => see(s, [s.name, s.what, s.price], 1)); return out; };
  const dateOf = i => isoOk(S.tstart) ? new Date(Date.parse(S.tstart + "T00:00:00Z") + i * 864e5).toISOString().slice(0, 10) : "";
  const wdName = iso => { const w = new Date(iso + "T00:00:00Z").getUTCDay(); return tx("วัน" + WDT[w], WDE[w]); };
  const edgeDay = d => { const p = DAYIN(d); return p.some(x => isAir(x.c)); };
  // the first trip day this one can change places with so that nothing is shut on either day
  const swapFor = i => { const D = tripPlan().days; if (edgeDay(D[i])) return -1; const n = (k, j) => shutOn(D[k], dateOf(j)).filter(x => !x.food).length, now = n(i, i); if (!now) return -1; for (let s = 1; s < D.length; s++) for (const j of [i - s, i + s]) if (D[j] && !edgeDay(D[j]) && !n(i, j) && n(j, i) <= 0 && !D[i].block && !D[j].block && !(MOD[D[i].mid] || {}).overnight && !(MOD[D[j].mid] || {}).overnight) return j; return -1; };
  const shutNote = (d, i, inTrip) => { const iso = dateOf(i); if (!iso) return ""; const L = shutOn(d, iso), hol = JPH[iso], md = iso.slice(5), ny = md >= "12-29" || md <= "01-03"; if (!L.length && !hol && !ny) return "";
    const pl = L.filter(x => !x.food), fd = L.filter(x => x.food), j = inTrip && pl.length ? swapFor(i) : -1;
    return `<div class="note n1"><span>${E(tx("เช็กวันปิด", "Closing days"))}</span><p>${E(wdName(iso) + " " + dIso(iso) + (hol ? tx(" เป็นวันหยุดราชการ: " + hol[0] + " คนเยอะกว่าปกติ จองที่นั่งรถไฟล่วงหน้า", " is a public holiday: " + hol[1] + ". Expect crowds and reserve train seats early") : ""))}${ny ? "<br>" + E(tx("ช่วง 29 ธ.ค.–3 ม.ค. พิพิธภัณฑ์ ร้านค้า และตลาดจำนวนมากปิด เช็กทุกจุดก่อนไป", "Many museums, shops and markets close between 29 Dec and 3 Jan: check every place before you go")) : ""}</p>${pl.concat(fd).slice(0, 5).map(x => `<p><b>${E(x.name)}</b> ${E(x.hol ? tx("ปกติปิดวันนี้ของสัปดาห์ แต่วันหยุดราชการมักเปิดแล้วไปปิดวันถัดไป", "normally shut on this weekday, but many places open on public holidays and close the next day") : tx("อาจปิดวันนี้", "may be shut on this day"))}: “${E(x.ex)}”</p>`).join("")}${j >= 0 ? `<button class="btn sm" data-act="swapdays" data-v="${i}" data-w="${j}">${E(tx("สลับกับวันที่ " + (j + 1), "Swap with day " + (j + 1)))}</button>` : ""}</div>`; };
  // ---- flights: what the landing and take-off times leave for the first and last day. Train minutes are approximate.
  const AIRT = { tokyo: [["NRT", "Narita → Ueno (Skyliner)", 41], ["HND", "Haneda → Hamamatsucho (Monorail)", 13]], osaka: [["KIX", "Kansai Airport → Namba", 45]], nagoya: [["NGO", "Centrair → Nagoya", 35]], fukuoka: [["FUK", "Fukuoka Airport → Hakata", 10]], sapporo: [["CTS", "New Chitose → Sapporo", 40]], sendai: [["SDJ", "Sendai Airport → Sendai", 25]], okinawa: [["OKA", "Naha Airport → Kencho-mae", 15]] };
  const hm = t => { const m = String(t || "").match(/(\d{1,2})[:.](\d{2})/); return m ? +m[1] * 60 + +m[2] : null; }, mh = n => { const x = Math.max(0, Math.round(n / 5) * 5); return String(Math.floor(x / 60) % 24).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0"); };
  const flt = () => { const A = AIRT[HB.id] || AIRT.tokyo, f = S.flt || {}, a = A.find(x => x[0] === f.ap) || A[0], i = hm(f.in), o = hm(f.out); return { A, a, in: i, out: o, town: i === null ? null : i + 75 + a[2] + 15, leave: o === null ? null : o - 120 - a[2] - 15 }; };
  const flightNote = (d, i, n) => { const f = flt(), first = i === 0 && f.in !== null, last = i === n - 1 && f.out !== null; if (!first && !last) return ""; const st = (d.stops || []).map(s => ({ s, t: hm(s.time), c: pg(s.gps) })).filter(x => x.t !== null && !(x.c && isAir(x.c)) && !/→|^(นั่ง|ขึ้นรถ|กลับ|เดินทาง|ออกจาก|ถึงสนามบิน)|^(take|ride|back to|return|to |train|leave)|nankai to/i.test(x.s.name));
    const bad = st.filter(x => (first && x.t < f.town) || (last && x.t > f.leave && !/สนามบิน|airport/i.test(x.s.name)));
    return `<div class="note n1"><span>${E(tx("เวลาเที่ยวบิน", "Flight times"))}</span><p>${E(first ? tx("เครื่องลง " + S.flt.in + " ถึงในเมืองได้ราว " + mh(f.town) + (f.town >= 1440 ? " (หลังเที่ยงคืน รถไฟอาจหมดแล้ว)" : f.town > 1380 ? " ใกล้หมดรอบรถไฟ เช็กเที่ยวสุดท้าย" : ""), "Landing at " + S.flt.in + " puts you in the city around " + mh(f.town) + (f.town >= 1440 ? " (after midnight: trains may have stopped)" : f.town > 1380 ? ", close to the last trains: check them" : "")) : "")}${first && last ? "<br>" : ""}${E(last ? tx("เครื่องออก " + S.flt.out + " ควรออกจากเมืองไม่เกิน " + mh(f.leave), "Take-off at " + S.flt.out + ": leave the city by " + mh(f.leave)) : "")}</p>${bad.length ? `<p>${E(tx("จุดที่ไม่ทัน: ", "Out of reach: ") + bad.map(x => x.s.time + " " + x.s.name).join(" · "))}</p>` : st.length ? `<p>${E(tx("ทุกจุดของวันนี้ยังทัน", "All of today's stops still fit"))}</p>` : ""}</div>`; };
  const flightCard = () => { const f = flt(), v = S.flt || {}, inp = (k, l) => `<label class="sub" style="display:inline-block;margin:0 14px 8px 0">${E(l)} <input type="time" data-flt="${k}" value="${esc(v[k] || "")}" style="min-height:34px"></label>`;
    return sec(`${ic("clock", "sm")} ${tx("เวลาเที่ยวบิน", "Flight times")}`, "", `${f.A.length > 1 ? `<div class="chips" style="margin-bottom:8px">${f.A.map(x => `<button class="chip" data-act="fltap" data-v="${x[0]}" aria-pressed="${x === f.a}">${x[0]}</button>`).join("")}</div>` : ""}${inp("in", tx("เครื่องลงวันแรก", "Landing, first day"))}${inp("out", tx("เครื่องออกวันสุดท้าย", "Take-off, last day"))}${f.town !== null ? `<p style="margin:4px 0">${E(tx("ถึงในเมืองราว ", "In the city around ") + mh(f.town))}</p>` : ""}${f.leave !== null ? `<p style="margin:4px 0">${E(tx("ออกจากเมืองไม่เกิน ", "Leave the city by ") + mh(f.leave))}</p>` : ""}<p class="mp-note">${E(tx("คิดเวลาออกจากสนามบินราว 75 นาที ถึงสนามบินก่อนบิน 2 ชั่วโมง และรถไฟ " + f.a[1] + " ราว " + f.a[2] + " นาที เช็กเที่ยวแรกและเที่ยวสุดท้ายก่อนเดินทาง", "Counts about 75 minutes to get out of the airport, arriving 2 hours before take-off, and " + f.a[1] + " in about " + f.a[2] + " minutes. Check the first and last trains"))}</p>`, 1); };
  // ---- luggage: facts read on the operators' own pages on 23 Dec 2026
  const lugCard = days => { const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${E(t)}</a>`, li = (th, en, x) => `<li style="margin:6px 0">${E(tx(th, en))}${x ? " " + x : ""}</li>`, mv = (days || []).map((d, i) => { const m = MOD[d.mid || d.mod] || {}; return m.overnight || (d.block && d.block.i === 0) ? i + 1 : 0; }).filter(Boolean);
    return sec(`${ic("check", "sm")} ${tx("กระเป๋าใบใหญ่", "Large luggage")}`, "", `${mv.length ? `<p style="margin:4px 0 8px"><b>${E(tx("แพลนนี้ค้างนอกฐานในวันที่ " + mv.join(", "), "This plan sleeps away from the base on day " + mv.join(", ")))}</b> ${E(tx("ฝากใบใหญ่ไว้ที่โรงแรมหลัก แล้วเอาใบเล็กไป", "Leave the big bag at your main hotel and take a small one"))}</p>` : ""}<ul style="margin:0;padding-left:20px">${li("ส่งกระเป๋าข้ามเมือง (TA-Q-BIN): ฝากที่โรงแรมหรือสาขา ถึงเร็วสุดวันถัดไป เช่น สถานีโตเกียวไปโรงแรมในเกียวโตเริ่มที่ ¥3,160 ต่อใบ เก็บของที่ต้องใช้คืนนั้นไว้กับตัว", "Send it between cities (TA-Q-BIN) from the hotel or a branch: it arrives the next day at the earliest. Tokyo Station to a Kyoto hotel starts at ¥3,160 per suitcase. Keep what you need that night with you", A("https://www.global-yamato.com/en/hands-free-travel/", "Yamato"))}${li("ชินคันเซ็นสาย Tokaido, Sanyo, Kyushu และ Nishi-Kyushu: กระเป๋าที่กว้าง+ยาว+สูงรวม 161–250 ซม. ต้องจองที่นั่งพร้อมที่วางกระเป๋า ไม่เสียเพิ่ม ถ้าไม่จองเสีย ¥1,000 เกิน 250 ซม. ขึ้นไม่ได้", "Tokaido, Sanyo, Kyushu and Nishi-Kyushu Shinkansen: bags of 161–250 cm (length + width + height) need a seat with the oversized baggage area. It costs nothing extra, or ¥1,000 without a reservation. Over 250 cm is not allowed", A("https://global.jr-central.co.jp/en/info/oversized-baggage/", "JR Central"))}${li("ล็อกเกอร์ที่สถานีใหญ่เต็มเร็วช่วงสายและวันหยุด ใบใหญ่มีช่องน้อย ถ้าเป็นวันย้ายเมืองให้ถามโรงแรมเรื่องฝากก่อนเช็กอินหรือหลังเช็กเอาต์", "Lockers at big stations fill up by late morning and on holidays, and few fit large bags. On a moving day, ask the hotel to keep bags before check-in or after check-out")}</ul>`, 4); };
  // ---- which area is the shortest ride from the plan's days
  const AREAS = { tokyo: [["Ueno", 35.7128, 139.7764], ["Asakusa", 35.7107, 139.7976], ["Tokyo Station", 35.6812, 139.7671], ["Shinjuku", 35.6897, 139.6998], ["Shibuya", 35.6585, 139.7013], ["Ikebukuro", 35.7298, 139.7109], ["Ginza", 35.6717, 139.765], ["Shinagawa", 35.6285, 139.7388]], osaka: [["Namba", 34.6655, 135.5010], ["Umeda", 34.7025, 135.4959], ["Shin-Osaka", 34.7335, 135.5002], ["Tennoji", 34.6472, 135.5138], ["Shinsaibashi", 34.6751, 135.5006], ["Kyoto Station", 34.9858, 135.7588], ["Sannomiya (Kobe)", 34.6946, 135.1955]], nagoya: [["Nagoya Station", 35.1709, 136.8815], ["Sakae", 35.1699, 136.9087], ["Kanayama", 35.143, 136.9007], ["Fushimi", 35.1692, 136.8971]], fukuoka: [["Hakata", 33.5897, 130.4207], ["Tenjin", 33.5914, 130.3989], ["Nakasu-Kawabata", 33.5947, 130.4063]], sapporo: [["Sapporo Station", 43.0686, 141.3508], ["Odori", 43.0605, 141.3545], ["Susukino", 43.0553, 141.3531]], sendai: [["Sendai Station", 38.2602, 140.8824], ["Hirose-dori", 38.2632, 140.8745], ["Kotodai-koen", 38.2675, 140.8703]], okinawa: [["Kencho-mae", 26.2144, 127.6793], ["Makishi", 26.2165, 127.6891], ["Omoromachi", 26.2230, 127.6985]] };
  const bestArea = days => { const D = days.map(d => DAYIN(d)).filter(p => p.length), A = AREAS[HB.id] || [], H = myHotels().map(h => [h.n, h.c[0], h.c[1], 1]).filter(h => hav(HB.coord, [h[1], h[2]]) < 80), one = (a, c) => { const km = hav(a, c); if (km > 75) return null; if (km <= 1.2) return wMin(km); const r = railRoute(a, c); return r ? Math.min(r.t, wMin(km)) : null; }; let use = null;
    const R = A.concat(H).map(a => { const c = [a[1], a[2]], t = D.map(p => { const x = one(c, p[0].c), y = one(c, p[p.length - 1].c); return x === null || y === null ? null : x + y; }); return { a, t }; });
    use = D.map((_, i) => R.every(r => r.t[i] !== null)); const n = use.filter(Boolean).length; if (n < 2) return null; return { n, of: D.length, L: R.map(r => ({ a: r.a, m: r.t.reduce((s, x, i) => s + (use[i] ? x : 0), 0) / n })).sort((x, y) => x.m - y.m) }; };
  const areaCard = days => { if (S.areaon !== HB.id) return sec(`${ic("bed", "sm")} ${tx("นอนย่านไหนเดินทางสั้นสุด", "Which area means shorter rides")}`, "", `<button class="btn" data-act="areaon">${E(tx("เทียบย่านที่พักกับแพลนนี้", "Compare areas for this plan"))}</button>`, 5); if (!STN) { stnLoad(); return ""; }
    const r = bestArea(days); if (!r) return sec(`${ic("bed", "sm")} ${tx("นอนย่านไหนเดินทางสั้นสุด", "Which area means shorter rides")}`, "", `<p>${E(tx("แพลนนี้ไปไกลหรือไม่มีรถไฟตรงพอจะเทียบได้", "Most days of this plan are too far or have no simple train route, so areas cannot be compared"))}</p>`, 5); const mx = r.L[r.L.length - 1].m;
    return sec(`${ic("bed", "sm")} ${tx("นอนย่านไหนเดินทางสั้นสุด", "Which area means shorter rides")}`, "", `<p style="margin:4px 0 10px">${E(tx(r.L[0].a[0] + " สั้นที่สุด ไป-กลับราว " + Math.round(r.L[0].m) + " นาทีต่อวัน", r.L[0].a[0] + " is the shortest, about " + Math.round(r.L[0].m) + " minutes a day there and back"))}</p><table style="width:100%;border-collapse:collapse"><tbody>${r.L.map(x => `<tr><td style="padding:3px 8px 3px 0">${x.a[3] ? "<b>" + E(x.a[0]) + "</b>" : E(x.a[0])}</td><td style="width:45%"><div style="height:8px;border-radius:4px;background:${x.a[3] ? "var(--shu)" : "var(--muted)"};width:${Math.round(x.m / mx * 100)}%"></div></td><td class="num" style="white-space:nowrap;padding-left:8px">${Math.round(x.m)} ${E(tx("นาที", "min"))}</td></tr>`).join("")}</tbody></table><p class="mp-note">${E(tx("คิดจาก " + r.n + " จาก " + r.of + " วันที่มีรถไฟไปได้ในระยะ 75 กม. จากที่พักไปจุดแรกและจากจุดสุดท้ายกลับ เป็นค่าประมาณจากแผนที่สถานี ไม่รวมราคาที่พัก", "Uses " + r.n + " of " + r.of + " days that trains reach within 75 km: hotel to the first stop and last stop back. Estimated from the station map; room prices are not considered"))}</p>`, 5); };
  // ---- food search: opens Tabelog or Google Maps, stores nothing
  const FDISH = [["ร้านดังทุกแบบ", "Anything", ""], ["ราเมน", "Ramen", "ラーメン"], ["ซูชิ", "Sushi", "寿司"], ["ข้าวหน้าทะเล", "Seafood bowl", "海鮮丼"], ["เนื้อย่าง", "Yakiniku", "焼肉"], ["วากิว", "Wagyu", "和牛"], ["ชาบู/สุกี้ยากี้", "Shabu-shabu, sukiyaki", "しゃぶしゃぶ"], ["อุด้ง", "Udon", "うどん"], ["โซบะ", "Soba", "そば"], ["เทมปุระ", "Tempura", "天ぷら"], ["ทงคัตสึ", "Tonkatsu", "とんかつ"], ["ปลาไหล", "Eel", "うなぎ"], ["โอโคโนมิยากิ", "Okonomiyaki", "お好み焼き"], ["ทาโกยากิ", "Takoyaki", "たこ焼き"], ["อิซากายะ", "Izakaya", "居酒屋"], ["ไก่ย่าง", "Yakitori", "焼き鳥"], ["แกงกะหรี่", "Curry", "カレー"], ["ปู", "Crab", "かに"], ["คาเฟ่", "Cafe", "カフェ"], ["ขนมมัทฉะ", "Matcha sweets", "抹茶"], ["มื้อเช้า", "Breakfast", "朝食"], ["มังสวิรัติ", "Vegetarian", "ベジタリアン"], ["ฮาลาล", "Halal", "ハラール"]];
  const FAREA = { tokyo: ["上野", "浅草", "銀座", "東京駅", "新宿", "渋谷", "池袋", "秋葉原", "六本木", "横浜", "鎌倉", "日光", "箱根"], osaka: ["難波", "心斎橋", "梅田", "天王寺", "新大阪", "京都駅", "祇園", "河原町", "嵐山", "三宮", "奈良", "姫路", "和歌山", "広島"], nagoya: ["名古屋駅", "栄", "大須", "熱田", "高山", "金沢", "伊勢", "岐阜"], fukuoka: ["博多", "天神", "中洲", "太宰府", "門司港", "別府", "由布院", "長崎", "熊本"], sapporo: ["札幌駅", "大通", "すすきの", "小樽", "旭川", "富良野", "函館"], sendai: ["仙台駅", "国分町", "松島", "山形", "会津若松", "平泉"], okinawa: ["国際通り", "首里", "北谷", "名護", "石垣"] };
  const FAEN = { "上野": "Ueno", "浅草": "Asakusa", "銀座": "Ginza", "東京駅": "Tokyo Station", "新宿": "Shinjuku", "渋谷": "Shibuya", "池袋": "Ikebukuro", "秋葉原": "Akihabara", "六本木": "Roppongi", "横浜": "Yokohama", "鎌倉": "Kamakura", "日光": "Nikko", "箱根": "Hakone", "難波": "Namba", "心斎橋": "Shinsaibashi", "梅田": "Umeda", "天王寺": "Tennoji", "新大阪": "Shin-Osaka", "京都駅": "Kyoto Station", "祇園": "Gion", "河原町": "Kawaramachi", "嵐山": "Arashiyama", "三宮": "Sannomiya", "奈良": "Nara", "姫路": "Himeji", "和歌山": "Wakayama", "広島": "Hiroshima", "名古屋駅": "Nagoya Station", "栄": "Sakae", "大須": "Osu", "熱田": "Atsuta", "高山": "Takayama", "金沢": "Kanazawa", "伊勢": "Ise", "岐阜": "Gifu", "博多": "Hakata", "天神": "Tenjin", "中洲": "Nakasu", "太宰府": "Dazaifu", "門司港": "Mojiko", "別府": "Beppu", "由布院": "Yufuin", "長崎": "Nagasaki", "熊本": "Kumamoto", "札幌駅": "Sapporo Station", "大通": "Odori", "すすきの": "Susukino", "小樽": "Otaru", "旭川": "Asahikawa", "富良野": "Furano", "函館": "Hakodate", "仙台駅": "Sendai Station", "国分町": "Kokubuncho", "松島": "Matsushima", "山形": "Yamagata", "会津若松": "Aizu-Wakamatsu", "平泉": "Hiraizumi", "国際通り": "Kokusai-dori", "首里": "Shuri", "北谷": "Chatan", "名護": "Nago", "石垣": "Ishigaki" };
  const foodCard = () => { const A = FAREA[HB.id] || FAREA.tokyo, f = S.fd || {}, a = A.includes(f.a) ? f.a : A[0], d = FDISH[f.d | 0] || FDISH[0], b = f.b | 0, B = [["ทุกราคา", "Any price", ""], ["ประหยัด", "Cheap", "安い"], ["หรู", "Fine dining", "高級"]], sel = (k, L, v) => `<select class="inp" data-fd="${k}" style="margin:0 8px 8px 0">${L.map(([x, l]) => `<option value="${esc(x)}"${String(x) === String(v) ? " selected" : ""}>${E(l)}</option>`).join("")}</select>`;
    const tb = "https://tabelog.com/rstLst/?vs=1&SrtT=rt&sa=" + encodeURIComponent(a) + "&sk=" + encodeURIComponent(d[2]), gm = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([B[b][2], d[2] || "レストラン", a].filter(Boolean).join(" "));
    return `<div id="foodFind">${sec(`${ic("bowl", "sm")} ${tx("หาร้านอาหาร", "Find a restaurant")}`, "", `<div>${sel("d", FDISH.map((x, i) => [i, tx(x[0], x[1])]), f.d | 0)}${sel("a", A.map(x => [x, FAEN[x] || x]), a)}${sel("b", B.map((x, i) => [i, tx(x[0], x[1])]), b)}</div><div class="actions"><a class="btn pri" href="${esc(tb)}" target="_blank" rel="noopener">${E(tx("เรียงตามคะแนนใน Tabelog", "Sorted by rating on Tabelog"))}</a><a class="btn" href="${esc(gm)}" target="_blank" rel="noopener">Google Maps</a></div><p class="mp-note">${E(tx("Tabelog เป็นภาษาญี่ปุ่น คะแนน 3.5 ขึ้นไปถือว่าดีมาก ตัวเลือกราคาใช้กับ Google Maps ส่วนใน Tabelog ตั้งงบได้ในหน้าผลค้นหา", "Tabelog is in Japanese, and 3.5 or more is a very good score. The price choice applies to Google Maps; on Tabelog set the budget on its results page"))}</p>${dietBtn()}`, 5)}</div>`; };
  // ---- bloom: would another order of the days meet the average full bloom better? Only for trips in March-April with a start date
  const bloomDay = d => { const p = DAYIN(d).filter(x => /ซากุระ|sakura|cherry|桜/i.test(x.s.name + " " + (x.s.hi || ""))); if (!p.length || !SEAS) return null; const c = p[0].c; let b = null; SEAS.stations.forEach(s => { const e = seaEst(s, "full"); if (!e) return; const k = hav(c, [s.lat, s.lon]); if (!b || k < b.k) b = { k, e: e.e }; }); return b && b.k < 90 ? b.e : null; };
  const bloomCard = () => { if (!isoOk(S.tstart) || !SEAS) return ""; const m = +S.tstart.slice(5, 7); if (m < 3 || m > 5) return ""; const D = tripPlan().days, e = D.map(bloomDay), doy = i => mdDoy(dateOf(i).slice(5)), miss = (k, i) => e[k] === null ? 0 : Math.max(0, e[k] - 2 - doy(i), doy(i) - e[k] - 5), free = D.map((d, i) => i).filter(i => !edgeDay(D[i]) && !D[i].block && !(MOD[D[i].mid] || {}).overnight), n = e.filter(x => x !== null).length; if (!n) return "";
    let best = null; free.forEach(i => free.forEach(j => { if (j <= i) return; const g = miss(i, i) + miss(j, j) - miss(i, j) - miss(j, i); if (g >= 2 && (!best || g > best.g)) best = { i, j, g }; })); const O = D.map((d, i) => miss(i, i) > 0 ? i + 1 : 0).filter(Boolean), out = O.length;
    return sec(tx("🌸 วันเที่ยวกับช่วงซากุระบาน", "🌸 Your days and the cherry blossoms"), "", `<p style="margin:4px 0">${E(out ? tx(out + " จาก " + n + " วันชมซากุระอยู่นอกช่วงบานเต็มที่โดยเฉลี่ย (วันที่ " + O.join(", ") + ")", out + " of " + n + " blossom days fall outside the average full bloom (day " + O.join(", ") + ")") : tx("ทุกวันชมซากุระอยู่ในช่วงบานเต็มที่โดยเฉลี่ย", "All blossom days fall within the average full bloom"))}</p>${best ? `<p style="margin:4px 0 8px">${E(tx("สลับวันที่ " + (best.i + 1) + " กับ " + (best.j + 1) + " จะใกล้ช่วงบานขึ้นรวม " + best.g + " วัน", "Swapping day " + (best.i + 1) + " and day " + (best.j + 1) + " brings them " + best.g + " days closer to the bloom in total"))}</p><button class="btn" data-act="swapdays" data-v="${best.i}" data-w="${best.j}">${E(tx("สลับสองวันนี้", "Swap these two days"))}</button>` : ""}<p class="mp-note">${E(tx("คิดจากสถิติกรมอุตุนิยมวิทยาญี่ปุ่น ไม่ใช่พยากรณ์ปีนี้ ดูพยากรณ์อีกครั้งก่อนเดินทาง", "Based on Japan Meteorological Agency averages, not this year's forecast. Check the forecast before you go"))}</p>`, 2); };

  // ---------- votes on places and trips shared by a group. Both need the rules in firestore.rules to be live, so they stay hidden until CLOUD_ON is true (or ?beta=1 for a look at the screens)
  const CLOUD_ON = false, cloud = (() => { try { if (/[?&]beta=1\b/.test(location.search)) sessionStorage.setItem("jp:beta", "1"); return CLOUD_ON || sessionStorage.getItem("jp:beta") === "1"; } catch (e) { return CLOUD_ON; } })();
  const CLM = { signin: () => tx("เข้าสู่ระบบก่อน (ปุ่มมุมขวาบน)", "Sign in first (button at the top right)"), deny: () => tx("ยังทำไม่ได้ตอนนี้ รอสักครู่แล้วลองใหม่", "Not possible right now. Wait a moment and try again"), err: () => tx("เชื่อมต่อไม่ได้ ลองใหม่เมื่อมีเน็ต", "No connection. Try again when you are online"), old: () => tx("มีคนแก้ทริปนี้ก่อนคุณ ดึงฉบับล่าสุดก่อน", "Someone changed this trip before you: get the latest version first"), full: () => tx("กลุ่มนี้เต็มแล้ว (12 คน)", "This group is full (12 people)"), gone: () => tx("ไม่พบทริปกลุ่มนี้ เจ้าของอาจลบไปแล้ว", "This group trip was not found. Its owner may have deleted it") };
  const clMsg = r => (CLM[r] || CLM.err)();
  const voteKey = s => { let a = 0x811c9dc5, b = 5381; for (const ch of placeId(s.name)) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; } return (a.toString(36) + b.toString(36)).padStart(8, "0"); }, VT = {}; // key -> { u, d, me }
  const voteRow = s => { if (!cloud || !s.name || /→|สถานี|Station|สนามบิน|Airport|เช็ค|กลับ/i.test(thOf(s, "name"))) return ""; const k = voteKey(s), v = VT[k]; return `<div class="vt" data-vk="${esc(k)}">${voteIn(k, v)}</div>`; };
  const voteIn = (k, v) => !v ? `<button class="btn sm" data-act="vtopen" data-v="${esc(k)}">${E(tx("คนไทยว่าไง", "What travellers say"))}</button>` : v.w ? `<span class="sub">${E(tx("กำลังโหลด…", "Loading…"))}</span>` : `<button class="btn sm" data-act="vote" data-v="${esc(k)}" data-w="1" aria-pressed="${v.me === 1}">👍 ${E(tx("น่าไป", "Worth it"))} ${v.u}</button> <button class="btn sm" data-act="vote" data-v="${esc(k)}" data-w="-1" aria-pressed="${v.me === -1}">👎 ${E(tx("ข้ามได้", "Skip it"))} ${v.d}</button>${v.msg ? `<p class="sub" role="alert" style="margin:4px 0 0">${E(v.msg)}</p>` : ""}`;
  const votePaint = k => document.querySelectorAll(`#app .vt[data-vk="${k}"]`).forEach(el => { el.innerHTML = voteIn(k, VT[k]); });
  const voteOpen = async k => { VT[k] = { w: 1 }; votePaint(k); const r = window.__ntCl ? await window.__ntCl.tally(k) : "err"; if (typeof r === "string") { delete VT[k]; votePaint(k); miniToast(clMsg(r)); return; } VT[k] = r; votePaint(k); };
  const voteSet = async (k, w) => { const c = VT[k]; if (!c || c.w) return; const r = window.__ntCl ? await window.__ntCl.vote(k, c.me === w ? 0 : w) : "err"; VT[k] = typeof r === "string" ? Object.assign({}, c, { msg: clMsg(r) }) : r; votePaint(k); };
  // ---- group trip: S.grp = { id, v, code (as last synced), n: { uid: name }, o, me }
  let GRP = { busy: 0, msg: "" }; const grpNew = () => S.grp && tripCode() + "|" + (S.tstart || "") !== S.grp.code;
  const grpLink = () => location.origin + "/?hub=" + HB.id + "&join=" + S.grp.id;
  const grpKeep = g => { S.grp = { id: g.id, v: g.v, code: g.c + "|" + (g.s || ""), n: g.m, o: g.o, by: g.by, h: g.h }; };
  const grpTake = g => { if (g.c && g.c !== tripCode()) { const r = importTrip(g.c); if (!r.ok) return false; } if (g.s) S.tstart = g.s; grpKeep(g); saveTrip(); return true; };
  const grpDo = async f => { if (GRP.busy) return; GRP = { busy: 1, msg: "" }; render(); let r; try { r = window.__ntCl ? await f(window.__ntCl) : "err"; } catch (e) { r = "err"; } GRP = { busy: 0, msg: typeof r === "string" ? clMsg(r) : (r && r.msg) || "" }; save(); render(); };
  const grpNm = () => String(((document.getElementById("grpNm") || {}).value || "").trim() || S.grpnm || tx("เพื่อน", "Friend")).slice(0, 24);
  const grpAct = { create: () => { S.grpnm = grpNm(); return grpDo(async c => { const g = await c.gcreate({ c: tripCode(), h: HB.id, s: S.tstart || "" }, S.grpnm); if (typeof g === "string") return g; grpKeep(g); return { msg: tx("สร้างแล้ว ส่งลิงก์ให้เพื่อนได้เลย", "Created: send the link to your friends") }; }); },
    pull: () => grpDo(async c => { const g = await c.gget(S.grp.id); if (typeof g === "string") { if (g === "gone") S.grp = null; return g; } if (!g.m[c.me()]) { S.grp = null; return { msg: tx("คุณไม่ได้อยู่ในกลุ่มนี้แล้ว ทริปในเครื่องยังอยู่", "You are no longer in this group. Your copy of the trip is still here") }; } return grpTake(g) ? { msg: tx("ได้ฉบับล่าสุดแล้ว", "You have the latest version") } : "err"; }),
    push: () => grpDo(async c => { const g = await c.gsave(S.grp.id, S.grp.v, { c: tripCode(), s: S.tstart || "" }); if (typeof g === "string") return g; grpKeep(g); return { msg: tx("ส่งให้กลุ่มแล้ว", "Sent to the group") }; }),
    leave: () => grpDo(async c => { const g = await c.gleave(S.grp.id); if (typeof g === "string" && g !== "gone") return g; S.grp = null; return { msg: tx("ออกจากกลุ่มแล้ว ทริปในเครื่องยังอยู่", "You left the group. Your copy of the trip is still here") }; }),
    join: () => { S.grpnm = grpNm(); return grpDo(async c => { const g = await c.gjoin(GRPJ, S.grpnm); if (typeof g === "string") return g; if (!grpTake(g)) return "err"; GRPJ = ""; return { msg: tx("เข้ากลุ่มแล้ว", "You joined the group") }; }); } };
  let GRPJ = ""; try { const j = new URLSearchParams(location.search).get("join"); if (cloud && j && /^[A-Za-z0-9]{20,32}$/.test(j)) { GRPJ = j; S.tab = "trip"; S.ttab = "days"; const u = new URL(location.href); u.searchParams.delete("join"); history.replaceState(null, "", u.pathname + u.search + u.hash); } } catch (e) { }
  const groupCard = () => { if (!cloud) return ""; const g = S.grp, B = (v, l, p) => `<button class="btn${p ? " pri" : ""}" data-act="grp" data-v="${v}"${GRP.busy ? " disabled" : ""}>${E(l)}</button>`, nm = `<label class="sub">${E(tx("ชื่อที่เพื่อนเห็น", "Name your friends see"))} <input id="grpNm" class="inp" maxlength="24" value="${esc(S.grpnm || "")}" style="margin:6px 0 8px;max-width:240px"></label>`, msg = GRP.msg ? `<p class="sub" role="status" style="margin:8px 0 0">${E(GRP.msg)}</p>` : "";
    const body = GRPJ ? `<p style="margin:4px 0 8px">${E(TRIPMINE ? tx("เพื่อนชวนเข้าทริปกลุ่ม ถ้าเข้าร่วม ทริปในเครื่องนี้จะถูกแทนด้วยทริปของกลุ่ม", "You are invited to a group trip. Joining replaces the trip on this device with the group's trip") : tx("เพื่อนชวนเข้าทริปกลุ่ม", "You are invited to a group trip"))}</p>${nm}<div class="actions">${B("join", tx("เข้าร่วม", "Join"), 1)}${B("nojoin", tx("ไม่เข้า", "No thanks"))}</div>`
      : !g ? `<p style="margin:4px 0 8px">${E(tx("ให้เพื่อนเปิดและแก้ทริปเดียวกันได้ ทุกคนต้องเข้าสู่ระบบ ใครมีลิงก์ก็เข้าร่วมได้", "Friends can open and edit the same trip. Everyone signs in, and anyone with the link can join"))}</p>${nm}<div class="actions">${B("create", tx("สร้างทริปกลุ่ม", "Create a group trip"), 1)}</div>`
      : g.h && g.h !== HB.id ? `<p style="margin:4px 0 8px">${E(tx("ทริปกลุ่มของคุณอยู่ที่ฐาน " + pxHubName(g.h), "Your group trip is based in " + pxHubName(g.h)))}</p><div class="actions"><a class="btn" href="${esc("/?hub=" + g.h + "&join=" + g.id)}">${E(tx("เปิดทริปกลุ่ม", "Open the group trip"))}</a></div>`
      : `<p style="margin:4px 0">${E(tx("ในกลุ่ม: ", "In the group: ") + Object.values(g.n || {}).join(", "))}</p><p class="sub" style="margin:0 0 8px">${E(grpNew() ? tx("คุณแก้ทริปแล้วแต่ยังไม่ได้ส่งให้กลุ่ม", "You changed the trip but have not sent it to the group") : tx("ตรงกับฉบับที่ดึงมาล่าสุด แก้โดย ", "Same as the version you last got, changed by ") + ((g.n || {})[g.by] || "-"))}</p><div class="actions">${grpNew() ? B("push", tx("ส่งการแก้ไขให้กลุ่ม", "Send my changes"), 1) : ""}${B("pull", tx("ดึงฉบับล่าสุด", "Get the latest"))}${B("link", tx("คัดลอกลิงก์ชวนเพื่อน", "Copy the invite link"))}${B("leave", tx("ออกจากกลุ่ม", "Leave the group"))}</div><p class="mp-note">${E(tx("แชร์เฉพาะวันและที่เที่ยวที่เลือกกับวันเริ่มทริป ไม่แชร์ที่พัก ค่าใช้จ่าย หรือการแก้รายละเอียดในแต่ละวัน", "Only the chosen days and places and the start date are shared: not your hotel, spending, or edits inside a day"))}</p>`;
    return sec(`${ic("route", "sm")} ${tx("ทริปกลุ่ม", "Group trip")}`, "", body + msg, 1); };

  // the facts of one day, shared by the day page, the printout and the text for LINE: [key, label, text]
  const dayFacts = (d, tr) => [["go", tx("การเดินทาง", "Transport"), tr || d.transit], ["board", tx("ขึ้นรถที่", "Board at"), hotelDayText(d) || d.board], ["pass", tx("Pass ที่ใช้", "Pass used"), d.passUsed], ["must", tx("ห้ามพลาด", "Must-see"), d.must], ["rain", tx("ฝนตก/ปิด", "Rain/closed"), d.planB]].filter(x => x[2]);
  // one day, the same in "My trip" and in a plan. o: i (day index), days, act (pager button), p (the plan; none for the trip), tag (text after the area), after (html below the timeline)
  function dayView(d, o) {
    const p = o.p, i = o.i, id = d.mod || d.mid, F = Object.fromEntries(dayFacts(d, p ? dayTr(p, d, i) : "").map(x => [x[0], x])), row = (k, html) => F[k] ? `<div class="wide"><dt>${esc(F[k][1])}</dt><dd>${html || E(F[k][2])}</dd></div>` : "";
    const note = (k, cls, at) => F[k] ? `<div class="note${cls}"${at || ""}><span>${esc(F[k][1])}</span><p>${E(F[k][2])}</p></div>` : "", more = (sum, t) => `<details><summary style="cursor:pointer;color:var(--muted);font-size:12.5px">${sum}</summary><p>${E(t)}</p></details>`;
    const t = String((p ? daySeasonLine(d) : d.season) || ""), sp = t.lastIndexOf(" ", 230), short = t.length > 230 ? t.slice(0, sp > 120 ? sp : 230) + "…" : t, sl = p && p.car ? "" : farSuggest(d, MOD[id]);
    const go = (k, l) => `<button class="btn" data-act="${o.act}" data-v="${k}">${l}</button>`;
    return `<header class="dh glass rv" style="--i:${p ? 2 : 4}">
        <div class="label"><span class="dnum">DAY ${i + 1}</span>${E(d.area)}${o.tag || ""}</div>
        <h2>${E(d.title)}</h2>
        <p class="sub wx" data-wx="${i}"${p ? ' data-wxp="1"' : ""}>${wxHtml(i, !!p)}</p>
        <dl class="facts">
          ${row("go")}${p && p.car ? "" : hotelDayHtml(d) || row("board") + hotelAsk(d)}${walkText(d) && !(p && p.car) ? `<div class="wide"><dt>${E(tx("เดิน", "On foot"))}</dt><dd>${E(walkText(d))}</dd></div>` : ""}${row("pass", passBadge2(d) + " " + E(d.passUsed))}
          ${hotelLine(id || modOfDay(d))}
          ${verifiedRow(MOD[id])}
        </dl>
        <div class="notes">
          ${flightNote(d, i, o.days.length)}${shutNote(d, i, !p)}${note("must", " n1")}${note("rain", "", ' id="dayPlanB"')}
          ${short || d.whyFull ? `<div class="note"><span>${tx("ตามเดือน", "By month")}</span>${short ? `<p>${E(short)}</p>` : ""}${t.length > 230 ? more("ดูทั้งหมด", t) : ""}${d.whyFull ? more("ทำไมระบบเลือกวันนี้", d.whyFull) : ""}</div>` : ""}
          ${timingNote(d, !!p && !d.extra)}
          ${sl ? `<div class="note"><span>${tx("ที่นอน", "Where to sleep")}</span><p>${E(sl)}</p></div>` : ""}
        </div>
      </header>
      ${dayMap(d)}
      ${dayRouteBtn(d)}
      <ol class="tline glass">${stopsHtml(d, !!p && !d.extra, o.days, i)}</ol>
      ${o.after || ""}
      ${(d.eats || []).length ? sec(`${ic("bowl", "sm")} กินอะไรดีวันนี้`, "", (d.eats || []).map(eatItem).join("") + dietBtn(), 4) : ""}
      ${eventsSec(id)}
      <div class="pager">${i > 0 ? go(i - 1, `${ic("left", "sm")}D${i}`) : "<span></span>"}${i < o.days.length - 1 ? go(i + 1, `D${i + 2}${ic("chev", "sm")}`) : ""}</div>`;
  }
  const tripDayDetail = () => { const days = tripPlan().days, d = days[S.tday];
    return dayView(d, { i: S.tday, days, act: "viewday", tag: d.aiEdited ? ` · <span class="tag shu">${tx("ปรับเอง", "Edited")}</span> <button class="btn sm" data-act="resetmday" data-id="${esc(d.mid)}">คืนค่าเดิม</button>` : "" }); };
  const fold = (title, sub, html) => html ? `<details class="fold glass"><summary><b>${E(title)}</b><span class="sub">${E(sub)}</span></summary>${html}</details>` : "";
  // ---------- "today" card on the trip tab: remembers the trip start date and opens the matching day
  const todayNow = k => { const d = tripPlan().days[k]; if (!d) return ""; const now = hm(jpClock()), L = (d.stops || []).map(s => ({ s, t: hm(s.time), c: pg(s.gps) })).filter(x => x.t !== null), nx = L.find(x => x.t >= now - 15), hd = hotelDay(d), go = hd && hd.legs[0], back = hd && hd.legs[1], late = (d.stops || []).map(s => ({ n: s.name, m: String(s.tip || "").split(/[;\n]| · /).find(x => /เที่ยวสุดท้าย|รอบสุดท้าย|last (?:train|bus|boat|ferry|ropeway|departure)/i.test(x)) })).filter(x => x.m)[0], P = (l, x) => `<p style="margin:6px 0 0"><b>${E(l)}</b> ${x}</p>`;
    return (nx ? P(nx.t <= now + 15 ? tx("ตอนนี้", "Now") : tx("จุดถัดไป", "Next stop"), E(nx.s.time + " " + nx.s.name) + (nx.c ? ` <a href="${esc("https://www.google.com/maps/dir/?api=1&travelmode=transit&destination=" + nx.c.join(","))}" target="_blank" rel="noopener">${E(tx("นำทาง", "Directions"))}</a>` : "")) : L.length ? P(tx("จบแผนของวันนี้แล้ว", "Today's plan is done"), "") : "") + (go && (!nx || nx === L[0]) ? P(LEGN[go.k](), E(go.text)) : "") + (back ? P(LEGN[back.k](), E(back.text) + ` <a href="${esc(gmDir(back.a, back.b))}" target="_blank" rel="noopener">Google Maps</a>`) : "") + (late ? P(tx("รถเที่ยวสุดท้าย", "Last departure"), E(late.n + ": " + late.m.trim().slice(0, 140))) : "") + (shutNote(d, k, true) ? `<div style="margin-top:8px">${shutNote(d, k, true)}</div>` : ""); };
  const todayCard = () => {
    const n = TRIP.days.length, ts = /^\d{4}-\d{2}-\d{2}$/.test(S.tstart || "") ? S.tstart : "";
    const inp = `<label class="sub">${tx("วันเริ่มทริป", "Trip start date")} <input type="date" data-tstart value="${esc(ts)}" style="margin-left:6px;min-width:150px;min-height:34px">${ts ? "" : ` <span class="sub">${E(tx("← แตะช่องเพื่อเลือกวัน", "← tap to pick a date"))}</span>`}</label>`;
    let body = `<p class="sub" style="margin:8px 0 0">${E(tx("ใส่วันเริ่มทริป แล้วระหว่างเที่ยวหน้านี้จะเปิดวันนี้ให้เลย", "Set your start date and, during the trip, this page opens today's day for you"))}</p>`;
    if (ts) {
      const k = dayGap(ts, jpToday()); // the date in Japan, whatever the phone clock is set to
      if (k < 0) body = `<p style="margin:8px 0 0"><b>${E(tx(`อีก ${-k} วันถึงวันเดินทาง`, `${-k} day${-k === 1 ? "" : "s"} to go`))}</b></p>`;
      else if (k >= n) body = `<p class="sub" style="margin:8px 0 0">${E(tx("ทริปนี้จบแล้ว หวังว่าสนุกนะ", "This trip is over. Hope it was great"))}</p>`;
      else { const d = TRIP.days[k], t = d ? pickOf(d).title : ""; body = `<p style="margin:8px 0 0"><b>${E(tx(`วันนี้คือวันที่ ${k + 1} จาก ${n}`, `Today is day ${k + 1} of ${n}`))}</b><br>${E(t)}</p><p class="sub wx" data-wx="${k}" style="margin:4px 0 0">${wxHtml(k)}</p>${todayNow(k)}<div class="actions" style="margin-top:8px"><button class="btn pri" data-act="todaygo" data-v="${k}">${E(tx("เปิดแผนวันนี้", "Open today's plan"))}</button><button class="btn" data-act="tab" data-tab="info">${E(tx("เบอร์ฉุกเฉิน / ประโยคยื่นให้ดู", "Emergency numbers / show-the-staff phrases"))}</button></div>`; }
    }
    return sec(`${ic("clock", "sm")} ${tx("วันนี้ในทริป", "Today in your trip")}`, "", inp + body, 0);
  };
  // ---------- real spending log (trip tab > budget): yen entries, converted to baht with data/fx.json, compared with a baht cap the user types in. Stored in the saved state (and synced when signed in).
  const SPCAT = [["food", "อาหาร", "Food"], ["move", "เดินทาง", "Transport"], ["stay", "ที่พัก", "Hotel"], ["shop", "ช้อปปิ้ง", "Shopping"], ["tix", "ตั๋ว/ค่าเข้า", "Tickets"], ["oth", "อื่นๆ", "Other"]];
  const spendCard = () => {
    const L = Array.isArray(S.spend) ? S.spend : [], fx = FX && FX.r ? FX.r : 0, tot = L.reduce((a, x) => a + (+x.y || 0), 0), cap = +S.spcap || 0, thb = v => fx ? Math.round(v * fx) : 0;
    const by = SPCAT.map(([k, th, en]) => [tx(th, en), L.filter(x => x.c === k).reduce((a, x) => a + (+x.y || 0), 0)]).filter(x => x[1] > 0);
    const left = cap ? cap - thb(tot) : 0;
    const rows = L.slice().reverse().slice(0, 40).map(x => { const c = SPCAT.find(z => z[0] === x.c) || SPCAT[5]; return `<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.2))"><span><b>¥${(+x.y || 0).toLocaleString()}</b>${fx ? ` <span class="sub">≈ ฿${thb(+x.y || 0).toLocaleString()}</span>` : ""} · ${E(tx(c[1], c[2]))}${x.n ? " · " + E(x.n) : ""}<br><span class="sub">${E(x.d || "")}</span></span><button class="btn sm" data-act="spenddel" data-v="${esc(x.id)}" aria-label="${esc(tx("ลบรายการ", "Delete entry"))}">×</button></div>`; }).join("");
    const form = `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><input class="inp" id="spY" type="number" inputmode="numeric" min="1" placeholder="${esc(tx("จำนวนเงิน (เยน)", "Amount (yen)"))}" style="width:150px"><select class="inp" id="spC">${SPCAT.map(([k, th, en]) => `<option value="${k}">${E(tx(th, en))}</option>`).join("")}</select><input class="inp" id="spN" type="text" maxlength="60" placeholder="${esc(tx("บันทึกสั้นๆ (ไม่บังคับ)", "Short note (optional)"))}" style="flex:1;min-width:140px"><button class="btn pri" data-act="spendadd">${E(tx("เพิ่ม", "Add"))}</button></div>`;
    const sum = `<p style="margin:10px 0 0"><b>${E(tx("ใช้ไปแล้ว", "Spent so far"))}: ¥${tot.toLocaleString()}${fx ? ` ≈ ฿${thb(tot).toLocaleString()}` : ""}</b>${cap ? ` · ${E(tx("งบ", "cap"))} ฿${cap.toLocaleString()} · ${left >= 0 ? E(tx("เหลือ", "left")) + " ฿" + left.toLocaleString() : `<span style="color:var(--warn)">${E(tx("เกินงบ", "over by"))} ฿${(-left).toLocaleString()}</span>`}` : ""}</p>${by.length ? `<p class="sub" style="margin:4px 0 0">${by.map(x => `${E(x[0])} ¥${x[1].toLocaleString()}`).join(" · ")}</p>` : ""}`;
    const capIn = `<label class="sub" style="display:block;margin-top:10px">${E(tx("งบรวมทั้งทริป (บาท)", "Total trip cap (baht)"))} <input class="inp" data-spcap type="number" inputmode="numeric" min="0" value="${cap || ""}" style="width:130px;margin-left:6px"></label>`;
    return sec(`${ic("coin", "sm")} ${tx("บันทึกค่าใช้จ่ายจริง", "Log real spending")}`, tx("เก็บในเครื่องนี้ (ซิงก์เมื่อเข้าสู่ระบบ)", "Saved on this device (synced when signed in)"), form + sum + capIn + (rows ? `<div style="margin-top:8px">${rows}</div>` : "") + `<p class="sub" style="margin:8px 0 0">${E(fx ? tx(`แปลงเป็นบาทด้วยเรทอ้างอิง ¥1 = ฿${fx.toFixed(4)} (${FX.d || ""}) ไม่ใช่เรทบัตรหรือร้านแลกเงิน`, `Converted with the reference rate ¥1 = ฿${fx.toFixed(4)} (${FX.d || ""}), not your card or exchange rate`) : tx("ยังโหลดเรทเยน-บาทไม่ได้ จึงแสดงเป็นเยนอย่างเดียว", "Yen-baht rate not loaded yet, showing yen only"))}</p>`, 5);
  };
  // readiness bar (idea from NixeTales): share of the pre-trip checklist that is ticked
  const readyCard = () => { const c = chkMap(), all = CHK.flatMap(g => g.items), done = all.filter(x => c[x[0]]).length, pct = all.length ? Math.round(done / all.length * 100) : 0;
    return `<section class="glass" style="padding:12px 16px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b>${E(tx("ความพร้อม", "Readiness"))} ${pct}%</b><span class="sub">${done}/${all.length} · ${E(tx("เช็กลิสต์ก่อนไปญี่ปุ่น", "pre-trip checklist"))}</span></div><div style="height:7px;border-radius:4px;background:var(--tile-edge);margin:8px 0 10px"><div style="height:100%;width:${pct}%;border-radius:4px;background:var(--shu)"></div></div><button class="btn sm" data-act="ttab" data-v="prep">${E(tx("เปิดเช็กลิสต์", "Open the checklist"))}</button></section>`; };
  // ---------- "Near me now": one tap asks the browser for the position ONCE (no watch), sorts today's stops (else all trip stops) that have GPS by straight-line distance. The position is never stored or sent: only the computed rows live in memory.
  let NEAR = null;
  const nearStops = () => { const tp = tripPlan(), seen = new Set(), all = []; let k = -1;
    if (/^\d{4}-\d{2}-\d{2}$/.test(S.tstart || "")) { const n = new Date(); k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(S.tstart + "T00:00:00")) / 864e5); }
    const pick = days => { const out = []; let total = 0; days.forEach(d => (d.stops || []).forEach(s => { const c = pg(s.gps); if (!c) { total++; return; } const key = c.join(",") + "|" + s.name; if (seen.has(key)) return; seen.add(key); out.push({ name: s.name, c }); })); return { out, total }; };
    if (k >= 0 && k < tp.days.length) { const t = pick([tp.days[k]]); if (t.out.length) return { scope: "today", list: t.out, total: t.total }; seen.clear(); }
    const a = pick(tp.days); return { scope: "all", list: a.out, total: a.total, todayMissing: k >= 0 && k < tp.days.length }; };
  const fmtNear = m => m < 1000 ? tx(Math.max(10, Math.round(m / 10) * 10) + " ม.", Math.max(10, Math.round(m / 10) * 10) + " m") : tx((m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)) + " กม.", (m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)) + " km");
  const nearCard = () => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(S.tstart || "")) { const n = new Date(), k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(S.tstart + "T00:00:00")) / 864e5); if (k < -1 || k > tripPlan().days.length) return ""; }
    const busy = NEAR && NEAR.st === "busy";
    const msg = { denied: tx("ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง เปิดสิทธิ์ตำแหน่งของเว็บนี้ในเบราว์เซอร์แล้วลองใหม่", "Location permission was denied. Allow location for this site in your browser and try again."),
      timeout: tx("หาตำแหน่งไม่ทันใน 10 วินาที ลองใหม่ในที่โล่ง", "Could not get a position within 10 seconds. Try again outdoors."),
      err: tx("หาตำแหน่งไม่ได้ในตอนนี้", "Could not get your position right now."),
      insecure: tx("เบราว์เซอร์ไม่ให้ใช้ตำแหน่งในหน้านี้ (ต้องเปิดผ่าน https)", "The browser blocks location on this page (it must be opened over https)."),
      unsupported: tx("อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการหาตำแหน่ง", "This device or browser does not support location."),
      nogps: tx("จุดในทริปนี้ยังไม่มีพิกัด GPS จึงเรียงตามระยะไม่ได้ (บางที่เช่นโอกินาวะมีพิกัดไม่ครบ)", "None of the stops in this trip have GPS coordinates, so they cannot be sorted by distance (some areas such as Okinawa lack coordinates).") };
    let body = "";
    if (NEAR && NEAR.st === "busy") body = `<p class="sub" role="status" style="margin:8px 0 0">${E(tx("กำลังหาตำแหน่ง…", "Finding your position…"))}</p>`;
    else if (NEAR && msg[NEAR.st]) body = `<p class="mc-note warnt" role="alert" style="margin:8px 0 0">${ic("warn", "sm")} ${E(msg[NEAR.st])}</p>`;
    else if (NEAR && NEAR.st === "ok") {
      const head = NEAR.scope === "today" ? tx("จุดของวันนี้ เรียงจากใกล้ไปไกล", "Today's stops, nearest first") : (NEAR.todayMissing ? tx("วันนี้ไม่มีจุดที่มีพิกัด แสดงทุกจุดในทริปแทน", "Today has no stops with GPS, showing all trip stops instead") : tx("ทุกจุดในทริป เรียงจากใกล้ไปไกล (ยังไม่ได้ตั้งวันเริ่มทริปหรือวันนี้อยู่นอกทริป)", "All trip stops, nearest first (no start date set, or today is outside the trip)"));
      body = `<p class="sub" style="margin:8px 0 0"><b>${E(head)}</b></p><ol class="near-l" style="list-style:none;margin:6px 0 0;padding:0">${NEAR.rows.map(r => `<li style="display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.25))"><span style="min-width:0"><b>${E(r.name)}</b><br><span class="sub">${E(fmtNear(r.m))}</span></span><a class="btn sm" style="flex:none;white-space:nowrap" href="${esc("https://www.google.com/maps/dir/?api=1&destination=" + r.c[0] + "," + r.c[1] + "&travelmode=" + (r.m > 3000 ? "transit" : "walking"))}" target="_blank" rel="noopener">${ic("map", "sm")}${E(r.m > 3000 ? tx("เส้นทาง", "Directions") : tx("เดินไป", "Walk there"))}</a></li>`).join("")}</ol>`
        + `<p class="sub" style="margin:8px 0 0">${E(NEAR.more > 0 ? tx(`แสดง ${NEAR.rows.length} จุดที่ใกล้สุด · อีก ${NEAR.more} จุดอยู่ไกลกว่า`, `Showing the nearest ${NEAR.rows.length} · ${NEAR.more} more are farther away`) : tx("ระยะเป็นเส้นตรง ไม่ใช่ระยะเดินจริง", "Distances are straight-line, not walking distance"))}${NEAR.noGps > 0 ? E(" · " + tx(`${NEAR.noGps} จุดไม่มีพิกัดจึงไม่แสดง`, `${NEAR.noGps} stops without GPS are not shown`)) : ""}</p>`;
    }
    return sec(`${ic("map", "sm")} ${tx("ใกล้ฉันตอนนี้", "Near me now")}`, "", `<div class="actions"><button class="btn pri" data-act="nearme" ${busy ? "disabled" : ""}>${E(NEAR && NEAR.st === "ok" ? tx("อัปเดตตำแหน่งอีกครั้ง", "Refresh my position") : tx("หาจุดใกล้ฉัน", "Find stops near me"))}</button></div>${body}<p class="sub" style="margin:8px 0 0">${E(tx("ตำแหน่งใช้ในเครื่องนี้เท่านั้น ไม่ได้ส่งไปที่ไหน", "Your location is used on this device only and is not sent anywhere"))}</p>`, 0);
  };
  const nearAsk = () => {
    if (!navigator.geolocation) { NEAR = { st: "unsupported" }; return render(); }
    if (window.isSecureContext === false) { NEAR = { st: "insecure" }; return render(); }
    const g = nearStops(); if (!g.list.length) { NEAR = { st: "nogps" }; return render(); }
    NEAR = { st: "busy" }; const bt = document.querySelector('[data-act="nearme"]'); if (bt) { bt.disabled = true; bt.textContent = tx("กำลังหาตำแหน่ง…", "Finding your position…"); } // no full render here: two quick renders abort the map while it loads
    navigator.geolocation.getCurrentPosition(pos => {
      const me = [pos.coords.latitude, pos.coords.longitude], rows = g.list.map(x => ({ name: x.name, c: x.c, m: hav(me, x.c) * 1000 })).sort((a, b) => a.m - b.m).filter((x, i, L) => !L.slice(0, i).some(y => { const km = hav(x.c, y.c); if (km < 0.04) return true; const w = placeId(x.name); return km < 0.4 && w.length > 3 && w === placeId(y.name); }));
      NEAR = { st: "ok", scope: g.scope, todayMissing: g.todayMissing, rows: rows.slice(0, 15), more: Math.max(0, rows.length - 15), noGps: g.total }; render();
    }, e => { NEAR = { st: e && e.code === 1 ? "denied" : e && e.code === 3 ? "timeout" : "err" }; render(); }, { timeout: 10000, maximumAge: 300000 });
  };
  const tripEmpty = () => sec(`${ic("route", "sm")} ${tx("ยังไม่มีทริปของคุณ", "You have no trip yet")}`, "", `<p style="margin:8px 0 0">${E(tx("เลือกแพลนสำเร็จรูปแล้วกด “ใช้แพลนนี้เป็นทริปของฉัน” หรือเลือกเมืองที่อยากไปแล้วให้ระบบจัดวันให้", "Pick a ready-made plan and press “Use this plan as my trip”, or choose the places you want and let the app arrange the days"))}</p>
      <div class="actions" style="margin-top:12px"><button class="btn pri" data-act="tab" data-tab="pick">${E(tx("เลือกแพลน", "Choose a plan"))}</button><button class="btn pri" data-act="tab" data-tab="lib">${E(tx("จัดเอง", "Build my own"))}</button><button class="btn" data-act="imptoggle">${E(tx("นำเข้าทริปจากเพื่อน", "Import a friend's trip"))}</button></div>${sharePanel()}
      ${STARTERS.length ? `<p class="sub" style="margin:14px 0 6px">${E(tx("หรือเริ่มจากทริปตัวอย่างแล้วปรับเอง", "Or start from a sample trip and change it"))}</p><div class="chips">${STARTERS.map((s, i) => `<button class="chip" data-act="starter" data-v="${i}" title="${esc(s.d)}">${E(s.t)}</button>`).join("")}</div>` : ""}`, 0);
  function vTrip() {
    if (!TRIPMINE) return (GRPJ ? groupCard() : "") + tripEmpty();
    const n = TRIP.days.length;
    const days = TRIP.days.map((d, i) => {
      const opts = d.opts.map((id, k) => { const m = MOD[id], sc = mscore(m, S.month);
        return `<div class="opt ${k === d.pick ? "on" : ""}"><button class="opt-b" data-act="pickopt" data-day="${i}" data-v="${k}" aria-pressed="${k === d.pick}"><span class="opt-t" data-ph="city:${esc(id)}">${d.opts.length > 1 ? String.fromCharCode(65 + k) + ") " : ""}${E(m.title)}</span><span class="opt-s">${m.overnight ? '<span class="tag warn">ค้างคืน</span>' : ""}${m.combo ? '<span class="tag ok">รวม 2 เมือง</span>' : ""}${esc(mins(m))} · ${esc(MTH[S.month])} ${pips(sc)}</span></button>
          <button class="opt-x" data-act="rmopt" data-day="${i}" data-v="${k}" aria-label="เอาตัวเลือกนี้ออก">×</button></div>`; }).join("");
      const m = pickOf(d), mo = m.months && m.months[S.month];
      const warn = mscore(m, S.month) && mscore(m, S.month) <= 2 ? `<p class="mc-note warnt">${ic("warn", "sm")} ${esc(MTH[S.month])} ไม่ค่อยเหมาะกับตัวเลือกนี้${mo && mo.note ? ": " + E(mo.note) : ""}</p>` : "";
      return `<div class="dcard ${i === S.tday ? "cur" : ""}"><div class="dc-h"><button class="dc-n" data-act="viewday" data-v="${i}">วัน ${i + 1}</button>
        <div class="dc-ctl"><button class="btn sm" data-act="mvday" data-v="${i}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="เลื่อนขึ้น">↑</button><button class="btn sm" data-act="mvday" data-v="${i}" data-d="1" ${i === n - 1 ? "disabled" : ""} aria-label="เลื่อนลง">↓</button><button class="btn sm" data-act="rmday" data-v="${i}" ${n <= 1 ? "disabled" : ""}>ลบวัน</button></div></div>
        <div class="opts">${opts}</div>${warn}${(() => { const sg = farSuggest(null, m); return sg ? `<p class="mc-note warnt">${ic("warn", "sm")} ${E(sg)}</p>` : ""; })()}</div>`; }).join("");
    const starters = STARTERS.map((s, i) => `<button class="chip" data-act="starter" data-v="${i}" title="${esc(s.d)}">${esc(s.t)}</button>`).join("");
    const editSec = sec(`${ic("route", "sm")} ทริปของฉัน · ${n} วัน`, `ฐานที่พัก ${HB.short}`,
      `<div class="step"><span class="label">เริ่มทริป</span><div class="chips"><button class="chip" data-act="tab" data-tab="lib">+ เลือกจากที่เที่ยว</button></div>
         <select id="impPlan" class="inp" style="margin-top:10px"><option value="">หรือคัดลอกจากแพลนสำเร็จรูป (แล้วปรับเองต่อ)…</option>${(HB.id === "tokyo" ? CATS.map(c => [c[1], PLANS.filter(p => p.mode === c[0])]) : [["h:city", "เที่ยวในเมือง"], ["h:near", "ไปกลับวันเดียว · เมืองใกล้ๆ"], ["h:far", "ไปไกลและค้างคืนเมืองอื่น"]].map(([k, t]) => [t, PLANS.filter(p => planCat(p) === k && !p.tf && !p._dup).sort((x, y) => score(y) - score(x)).slice(0, 30)])).map(([t, L]) => L.length ? `<optgroup label="${esc(t)}">${L.map(p => `<option value="${esc(p.id)}">${E(p.title)}</option>`).join("")}</optgroup>` : "").join("")}</select>${S.importNote ? `<p class="sub" style="margin:6px 0 0">${E(S.importNote)}${S.tripUndo ? ` <button class="btn sm" data-act="tripundo">ย้อนกลับเป็นทริปเดิม</button>` : ""}</p>` : ""}</div>
       <div class="step" style="margin-top:12px"><span class="label">เดือนที่ไป</span><div class="chips">${MONTHS.map(([v, l]) => `<button class="chip" aria-pressed="${S.month === v}" data-act="month" data-v="${v}">${l}</button>`).join("")}</div></div>
       <div class="days">${days}</div>
       <div class="actions"><button class="btn pri" data-act="tab" data-tab="lib">+ เพิ่มที่เที่ยว</button><button class="btn" data-act="copytrip" id="copyBtn">คัดลอกสรุปส่งเพื่อน</button><button class="btn" data-act="addday" data-id="arrival">+ วันมาถึง</button><button class="btn" data-act="addday" data-id="departure">+ วันกลับ</button><button class="btn" data-act="shrtoggle">แชร์ทริป (รหัส)</button><button class="btn" data-act="imptoggle">นำเข้าทริป</button><button class="btn" data-act="printpage" data-src="trip" data-v="short" title="ข้อความย่อ ประหยัดหน้ากระดาษ">พิมพ์/PDF แบบย่อ</button><button class="btn" data-act="printpage" data-src="trip" data-v="full" title="มีรูปประกอบแต่ละจุดและรายละเอียดครบ">พิมพ์/PDF แบบเต็ม (มีรูป)</button></div>${sharePanel()}
       <p class="sub" style="margin:10px 0 0">วันที่มีหลายตัวเลือก (A/B/C) คือให้แต่ละคนเลือกเอง แตะตัวเลือกที่คุณจะไปเพื่อดูแผนและคำนวณ pass ของตัวเอง</p>`, 0)
;
    return planNotesCard()
      + (() => { const tb = S.ttab || "days", td = tripPlan().days, tt = [["days", tx("แผนรายวัน", "Daily plan")], ["money", tx("งบและ Pass", "Budget & passes")], ["prep", tx("เตรียมตัว", "Prepare")], ["stay", tx("ที่พัก", "Stay")]];
        const bar = `<div class="chips ptabs" role="tablist" aria-label="${esc(tx("หมวดของทริป", "Trip sections"))}">${tt.map(([k, l]) => `<button class="chip" role="tab" aria-selected="${tb === k}" aria-pressed="${tb === k}" data-act="ttab" data-v="${k}">${l}</button>`).join("")}</div>`;
        const strip = `<div class="stripw"><button type="button" class="sn l" data-act="stripgo" data-v="-1" aria-label="ก่อนหน้า">‹</button><button type="button" class="sn r" data-act="stripgo" data-v="1" aria-label="ถัดไป">›</button><div class="strip rv" style="--i:3" role="tablist" aria-label="ดูแผนรายวัน">${TRIP.days.map((d, i) => `<button class="dchip" aria-current="${i === S.tday}" data-act="viewday" data-v="${i}"><b>D${i + 1}</b><span>${E(pickOf(d).title)}</span>${passBadge2(Object.assign({}, modDay(pickOf(d)), tripDayPass(i) || {}))}</button>`).join("")}</div></div>`;
        if (tb === "money") return bar + tripBudget() + spendCard() + tripPassCmp() + sec(`${ic("ticket", "sm")} ${tx("วันไหนใช้ Pass / วันไหนไม่ต้องใช้", "Pass days and pay-per-ride days")}`, HB.id === "tokyo" ? "" : `<button class="btn sm" data-act="hubpass" data-v="${HB.id}">${tx("ดู Pass ของฐานนี้", "Passes of this base")}</button>`, `<p style="margin:0">${passSummary(td)}</p>`, 4) + budgetCard();
        if (tb === "prep") return bar + checklistCard() + (S.grp ? "" : groupCard()) + flightCard() + walkCard(td) + lugCard(td) + foodCard() + packCard() + tripWarnsCard() + tripSourcesCard() + fold("ส่งออกและแชร์", "ปฏิทิน · Google Maps · ส่งเพื่อน", tripExport() + mapsCard() + icsCard("icstrip"));
        if (tb === "stay") return bar + myHotelCard() + areaCard(td);
        return bar + (GRPJ || S.grp ? groupCard() : "") + readyCard() + todayCard() + bloomCard() + nearCard() + editSec + (infoTrip(td) || overviewCard(td)) + strip + hubCard(td.map(x => Object.assign({}, x, { mod: x.mid })), "") + tripDayDetail(); })();
  }

  // ---------- prices: static files written by the daily GitHub action
  const WINDOWS = [["w1", "2027-01-13", "2027-01-18"], ["w2", "2027-01-27", "2027-02-01"], ["w3", "2027-02-10", "2027-02-15"],
    ["w4", "2027-02-24", "2027-03-01"], ["w5", "2027-03-10", "2027-03-15"], ["w6", "2027-03-17", "2027-03-22"], ["w7", "2027-03-31", "2027-04-05"], ["w8", "2027-04-07", "2027-04-12"]].map(([id, ci, co]) => ({ id, ci, co }));
  S.rooms = S.rooms || 1; ["pxw", "pxall", "pxfull", "fwin"].forEach(k => { delete S[k]; }); // state keys of the former price tracker
  const thb = n => typeof n === "number" ? "฿" + Math.round(n).toLocaleString("en-US") : "—";
  const spark = vals => { const v = vals.filter(x => typeof x === "number"); if (v.length < 2) return ""; const mn = Math.min(...v), mx = Math.max(...v), W = 96, H = 26, sp = mx - mn || 1;
    const pts = v.map((x, i) => (i * W / (v.length - 1)).toFixed(1) + "," + (H - 3 - (x - mn) / sp * (H - 6)).toFixed(1));
    return `<svg class="spk" viewBox="0 0 ${W} ${H}" aria-label="กราฟราคา ${v.length} ครั้ง"><polyline points="${pts.join(" ")}"/><circle cx="${pts[pts.length - 1].split(",")[0]}" cy="${pts[pts.length - 1].split(",")[1]}" r="2.5"/></svg>`; };
  const delta = (cur, prev) => { if (typeof cur !== "number" || typeof prev !== "number" || cur === prev) return ""; const d = cur - prev;
    return `<span class="${d < 0 ? "gain" : "loss"}">${d < 0 ? "▼" : "▲"} ${thb(Math.abs(d))}</span>`; };
  const pxDraw = () => bgDraw("px", "trip", "pick", "plan");
  let PXSUM = null; fetch("data/px_summary.json").then(r => r.json()).then(j => { PXSUM = j; pxDraw(); }).catch(() => { });
  const pxStatic = (links) => { const d = PXSUM && PXSUM[HB.id]; if (!d || !(d.flights || []).length) return ""; const mx = Math.max(...d.flights.map(f => f.thb)), mn = Math.min(...d.flights.map(f => f.thb)), dm = x => { const t = String(x).split("-"); return (+t[2]) + " " + ["ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."][(+t[1]) - 1] + " " + t[0]; };
    const rows = d.flights.map(f => `<tr><td>${esc(dm(f.dep))}</td><td style="width:55%"><div style="height:10px;border-radius:6px;background:linear-gradient(90deg,var(--accent,#c0392b),var(--accent,#c0392b));width:${Math.round(40 + 60 * (f.thb - mn) / Math.max(1, mx - mn) * 0.6)}%;opacity:${f.thb === mn ? 1 : .55}"></div></td><td class="num">${thb(f.thb)}</td><td class="num" style="opacity:.8">${f.directThb ? thb(f.directThb) : "–"}</td></tr>`).join("");
    const h = d.hotel || {}, ha = h.asOf && h.asOf !== d.asOf ? ` (ข้อมูลโรงแรม ณ ${esc(h.asOf)})` : "", hl = (h.median ? `ห้องคู่ต่อคืน ประมาณ ${thb(h.low)}–${thb(h.median)} (ต่ำสุด–กลาง)` : `ที่ถูกที่สุดที่พบ ${thb(h.low)} ต่อคืน`) + ha;
    return pxHubDetail() + tgCard() + hotelCard() + (HB.id === "tokyo" ? hotelsOther() : "") + pxCalc(d) + sec(`${ic("coin", "sm")} เช็กราคาล่าสุดก่อนจอง`, "", `<p class="mp-note" style="margin:0 0 8px">ราคาด้านบนเป็นค่าประมาณจากการค้นหาที่เก็บไว้ ไม่ใช่ราคาตอนจอง กดปุ่มด้านล่างเพื่อดูราคาจริงวันนี้</p>${links}`, 0); };

  const MTHX = ["ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."];
  let PXH = null; fetch("data/px_history.json").then(r => r.json()).then(j => { PXH = j; bgDraw("px"); }).catch(() => { });
  const pxHist = (hid, k) => ((PXH && PXH[hid] && PXH[hid][k]) || []);
  const hubMonths = hid => { const o = {}; ((PXSUM && PXSUM[hid] && PXSUM[hid].flights) || []).forEach(f => { const k = String(f.dep).slice(0, 7); if (!o[k] || f.thb < o[k].thb) o[k] = f; }); return o; };
  const pxHubName = h => h === "tokyo" ? "Tokyo" : (HUBCFG[h] && HUBCFG[h].short) || h;
  // ---------- selected hub: 12-month flight prices, non-stop vs 1-stop, best 10 date pairs per month (data/px_months.json, filled by the daily action)
  const AIRL = { XJ: "Thai AirAsia X", FD: "Thai AirAsia", AK: "AirAsia", D7: "AirAsia X", VJ: "VietJet Air", VZ: "Thai VietJet", NX: "Air Macau", ZG: "ZIPAIR Tokyo", SL: "Thai Lion Air", TG: "Thai Airways", VN: "Vietnam Airlines", HO: "Juneyao Air", MU: "China Eastern", CA: "Air China", CZ: "China Southern", HX: "Hong Kong Airlines", "5J": "Cebu Pacific", FM: "Shanghai Airlines", UO: "HK Express", MH: "Malaysia Airlines", MF: "XiamenAir", SC: "Shandong Airlines", NH: "ANA", JL: "Japan Airlines", BR: "EVA Air", CI: "China Airlines", CX: "Cathay Pacific", SQ: "Singapore Airlines", TR: "Scoot", KE: "Korean Air", OZ: "Asiana Airlines", MM: "Peach Aviation", GK: "Jetstar Japan", "3K": "Jetstar Asia", JX: "Starlux Airlines", IT: "Tigerair Taiwan", QR: "Qatar Airways", EK: "Emirates", TK: "Turkish Airlines", PR: "Philippine Airlines", GA: "Garuda Indonesia", HU: "Hainan Airlines", "3U": "Sichuan Airlines", "9C": "Spring Airlines", "7C": "Jeju Air", TW: "T'way Air", LJ: "Jin Air", BX: "Air Busan", AI: "Air India", UL: "SriLankan Airlines", W5: "Mahan Air", FY: "Firefly", OD: "Batik Air Malaysia", ID: "Batik Air", QZ: "Indonesia AirAsia", Z2: "AirAsia Philippines", XW: "NokScoot", DD: "Nok Air", WE: "Thai Smile", PG: "Bangkok Airways", "8L": "Lucky Air", GS: "Tianjin Airlines", KC: "Air Astana" };
  const airN = c => AIRL[c] || c;
  const HUBN = { SGN: "โฮจิมินห์", HAN: "ฮานอย", DAD: "ดานัง", KUL: "กัวลาลัมเปอร์", SIN: "สิงคโปร์", HKG: "ฮ่องกง", TPE: "ไทเป", ICN: "โซลอินชอน", GMP: "โซลกิมโป", PUS: "ปูซาน", PVG: "เซี่ยงไฮ้ผู่ตง", SHA: "เซี่ยงไฮ้หงเฉียว", PEK: "ปักกิ่ง", PKX: "ปักกิ่งต้าซิง", CAN: "กวางโจว", SZX: "เซินเจิ้น", CTU: "เฉิงตู", TFU: "เฉิงตู", KMG: "คุนหมิง", XIY: "ซีอาน", MFM: "มาเก๊า", HGH: "หางโจว", NKG: "หนานจิง", XMN: "เซียะเหมิน", CKG: "ฉงชิ่ง", MNL: "มะนิลา", CEB: "เซบู", CGK: "จาการ์ตา", DPS: "บาหลี", DMK: "ดอนเมือง", BKK: "สุวรรณภูมิ", KHH: "เกาสง", NRT: "นาริตะ", HND: "ฮาเนดะ", KIX: "คันไซ", ITM: "อิตามิ", NGO: "ชูบุ", FUK: "ฟุกุโอกะ", CTS: "ชินชิโตเสะ", SDJ: "เซนได", OKA: "โอกินาวา" };
  let PXM = null; fetch("data/px_months.json").then(r => r.json()).then(j => { PXM = j; pxDraw(); }).catch(() => { });
  const pxHubDetail = () => { const hubD = PXM && PXM.hubs && PXM.hubs[HB.id], name = pxHubName(HB.id);
    if (!hubD) return sec(`${ic("coin", "sm")} ตั๋วบิน BKK → ${E(name)} · 12 เดือน`, "", `<p class="empty">กำลังรอข้อมูลรอบถัดไป: แยกบินตรง / ต่อเครื่อง 1 จุด พร้อม 10 ช่วงวันที่ถูกสุดของแต่ละเดือน จะอัปเดตอัตโนมัติทุกวัน</p>`, 1);
    const months = Object.keys(hubD).filter(k => /^\d{4}-\d{2}$/.test(k)).sort(), cheap = m => { const d = hubD[m]; return { n: d.nonstop && d.nonstop[0] ? d.nonstop[0].p : null, o: d.one && d.one[0] ? d.one[0].p : null }; };
    if (!months.length) return "";
    const nm = ymLab, dm = x => { const t = String(x).split("-"); return (+t[2]) + " " + MTHX[+t[1] - 1]; };
    const all = months.flatMap(m => { const c = cheap(m); return [c.n, c.o].filter(v => v != null); }), mn = Math.min(...all), mx = Math.max(...all);
    const best = months.slice().sort((a, b) => Math.min(...Object.values(cheap(a)).filter(v => v != null)) - Math.min(...Object.values(cheap(b)).filter(v => v != null)))[0];
    const selM = months.includes(S.pxm) ? S.pxm : best, bar = v => v == null ? `<span style="opacity:.35">–</span>` : `<div style="display:flex;align-items:center;gap:6px"><div style="height:8px;border-radius:5px;background:var(--accent,#c0392b);width:${Math.round(18 + 70 * (v - mn) / Math.max(1, mx - mn))}%;opacity:${v === mn ? 1 : .55}"></div><b class="mono" style="font-size:12.5px">${(v / 1000).toFixed(1)}k</b></div>`;
    const rows = months.map(m => { const c = cheap(m); return `<tr data-act="pxmonth" data-v="${m}" style="cursor:pointer;${m === selM ? "background:rgba(240,106,78,.14)" : ""}"><td style="white-space:nowrap">${m === best ? "⭐ " : ""}${E(nm(m))}</td><td>${bar(c.n)}</td><td>${bar(c.o)}</td></tr>`; }).join("");
    const d = hubD[selM] || {}, list = (arr, title) => `<div style="min-width:0"><b style="display:block;margin:0 0 6px">${title}</b>${arr && arr.length ? `<ol class="plain" style="margin:0;padding:0;list-style:none">${arr.slice(0, 10).map((x, i) => { const dur = m => m ? Math.floor(m / 60) + tx(" ชม. ", " h ") + (m % 60 ? m % 60 + tx(" น.", " min") : "") : "", st = n => n == null ? "" : n === 0 ? tx("บินตรง", "Nonstop") : tx("ต่อเครื่อง " + n + " จุด", n + (n === 1 ? " stop" : " stops")), nights = x.r && new Date(x.r) > new Date(x.d) ? Math.round((new Date(x.r) - new Date(x.d)) / 86400000) : 0;
          const via = (() => { const r = (String(x.u || "").match(/[0-9]([A-Z]{6,12})(?=[0-9_])/g) || []).map(q => q.slice(1).match(/.{3}/g)); return r.map(a => a.slice(1, -1).map(c => (LANG !== "en" && HUBN[c] ? HUBN[c] + " " : "") + c).join(", ")); })();
          const go = [x.t1 ? tx("ไป ", "Out ") + x.t1 : "", dur(x.m1) ? "(" + dur(x.m1).trim() + ")" : "", st(x.s1) + (via[0] ? tx(" ที่ ", " via ") + via[0] : "")].filter(Boolean).join(" "), back = [x.t2 ? tx("กลับ ", "Back ") + x.t2 : "", dur(x.m2) ? "(" + dur(x.m2).trim() + ")" : "", st(x.s2) + (via[1] ? tx(" ที่ ", " via ") + via[1] : "")].filter(Boolean).join(" ");
          return `<li style="padding:7px 0;border-top:${i ? "1px solid var(--tile-edge)" : "0"}"><div style="display:flex;justify-content:space-between;gap:8px;font-size:13.5px"><span>${i + 1}. <b>${E(dm(x.d))}${x.r ? " – " + E(dm(x.r)) : ""}</b>${nights ? ` <small style="color:var(--muted)">(${nights}${tx(" คืน", nights === 1 ? " night" : " nights")})</small>` : ""}</span><b class="mono">${thb(x.p)}</b></div>
          <div style="font-size:12px;line-height:1.5;color:var(--muted);margin-top:2px">${E(airN(x.a || ""))}${x.fn ? " · " + E((x.a || "") + x.fn) : ""}${x.ap ? tx(" · ถึง ", " · arrives ") + E(x.ap) : ""}<br>${E(go)}${back ? "<br>" + E(back) : ""}${typeof x.u === "string" && /^\/[A-Za-z0-9]/.test(x.u) ? `<br><a href="https://www.aviasales.com${esc(x.u)}" target="_blank" rel="noopener nofollow">${tx("ดูตั๋วและเวลาต่อเครื่องที่ Aviasales ↗", "View tickets and layover times on Aviasales ↗")}</a>` : ""}</div></li>`; }).join("")}</ol>` : `<p class="sub" style="margin:0">${tx("ไม่พบตั๋วประเภทนี้ในเดือนนี้", "No tickets of this type found for this month")}</p>`}</div>`;
    return sec(`${ic("coin", "sm")} ตั๋วบิน BKK → ${E(name)} · 12 เดือน`, `ข้อมูล ณ ${E(PXM.asOf || "")}`,
      `<p class="sub" style="margin:8px 0 10px;font-size:13.5px;color:var(--ink-2)">${tx("ราคาไป-กลับถูกสุดต่อคนในแต่ละเดือน เฉพาะทริปไม่เกิน 15 วัน (ฟรีวีซ่าคนไทย) แยกบินตรงกับต่อเครื่อง 1 จุด แตะเดือนเพื่อดู 10 ช่วงวันที่ถูกสุด (ราคาแคชจากการค้นหาล่าสุด ราคาจริงเปลี่ยนทุกวัน และอาจไม่รวมสัมภาระ) เวลาเดินทางแต่ละขา (ในวงเล็บ) นับรวมเวลารอต่อเครื่องแล้ว ระบบแสดงเมืองที่ต่อเครื่อง แต่ไม่มีเวลารอต่อเครื่องแยก ดูรายละเอียดเที่ยวบินที่หน้าจอง", "Cheapest round trip per person each month, trips of up to 15 days only (visa-free stay for Thai passports), split into non-stop and 1-stop. Tap a month to see the 10 cheapest date pairs (cached fares, real prices change daily and may exclude baggage). Travel time per leg (in brackets) includes layovers; the layover city is shown but not the layover length, check the booking page for flight details.")}</p>${hubD.via ? `<p class="mp-note" style="margin-bottom:8px">ไม่มีตั๋วเข้า${E(HB.short)}โดยตรงในข้อมูล ตารางนี้เป็นราคาบินถึงโตเกียว ต้องต่อชินคันเซ็นเพิ่ม</p>` : ""}
      <div class="tblwrap"><table class="cmp fit"><thead><tr><th>เดือน</th><th>บินตรง</th><th>ต่อเครื่อง 1 จุด</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h3 style="margin:16px 0 8px;font-size:15px">${tx("10 ช่วงวันที่ถูกสุด", "10 cheapest dates")} · ${E(nm(selM))}</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px">${list(d.nonstop, "บินตรง")}${list(d.one, "ต่อเครื่อง 1 จุด")}</div>`, 1); };
  // ---------- hotel prices per night for the selected hub (data/hotel_prices.json from scripts/update_hotels.mjs; card stays hidden until that file exists)
  let HOTELPX = null; fetch("data/hotel_prices.json").then(r => r.ok ? r.json() : null).then(j => { HOTELPX = j; if (j) pxDraw(); }).catch(() => { });
  const hotelCard = () => { const d = HOTELPX && HOTELPX.hubs && HOTELPX.hubs[HB.id]; if (!d) return ""; const ms = Object.keys(d).filter(k => /^\d{4}-\d{2}$/.test(k)).sort(); if (!ms.length) return "";
    const nm = ymLab, mx = Math.max(...ms.map(m => d[m].median)), mn = Math.min(...ms.map(m => d[m].low));
    const cheapest = ms.slice().sort((a, b) => d[a].median - d[b].median)[0], selM = ms.includes(S.pxm) ? S.pxm : cheapest;
    const rows = ms.map(m => `<tr data-act="pxmonth" data-v="${m}" style="cursor:pointer;${m === selM ? "background:rgba(240,106,78,.14)" : ""}"><td style="white-space:nowrap">${m === cheapest ? "⭐ " : ""}${E(nm(m))}</td><td class="num">${thb(d[m].low)}</td><td class="num"><b>${thb(d[m].median)}</b></td><td><div style="height:8px;border-radius:5px;background:var(--accent,#c0392b);opacity:.6;width:${Math.round(12 + 80 * (d[m].median - mn) / Math.max(1, mx - mn))}%"></div></td></tr>`).join("");
    const topAll = (d[selM] && d[selM].top) || [], hs = S.hstar || 0, top = hs ? topAll.filter(x => x.c && x.c >= hs) : topAll, area = (HOTELPX.area && HOTELPX.area[HB.id]) || "";
    const star = c => c ? " · " + "★".repeat(Math.min(5, c)) : "", walkT = t => { if (!t) return ""; const [pl, du] = String(t).split("|"); return `<br><span style="color:var(--muted)">🚶 ${E(du)} จาก ${E(pl)}</span>`; };
    const starChips = `<div class="chips" style="margin:6px 0">${[[0, tx("ทุกระดับ", "All")], [3, "3★+"], [4, "4★+"]].map(([n, l]) => `<button class="chip" aria-pressed="${hs === n}" data-act="hstar" data-v="${n}">${l}</button>`).join("")}</div>`, list = topAll.length ? `<h3 style="margin:16px 0 4px;font-size:15px">${tx("ตัวอย่างโรงแรม ราคาถูกสุดที่คะแนนดี", "Sample hotels: lowest prices with good ratings")} · ${E(nm(selM))}</h3><p class="sub" style="margin:0 0 8px;font-size:12.5px">ห้องสำหรับ 2 คน 1 คืน เข้าพัก ${E(String(d[selM].checkIn || ""))} เรียงจากราคาต่ำ (คัดคะแนนรีวิว 4.0 ขึ้นไปก่อน)</p>${starChips}${top.length ? "" : `<p class="sub">${tx("ไม่มีโรงแรมระดับนี้ในรายการของเดือนนี้", "No hotels of this class in this month's list")}</p>`}<ol class="plain" style="margin:0;padding:0;list-style:none">${top.map((x, i) => `<li style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:${i ? "1px solid var(--tile-edge)" : "0"};font-size:13.5px"><span style="min-width:0">${i + 1}. <b>${safeUrl(x.u) ? `<a href="${esc(safeUrl(x.u))}" target="_blank" rel="noopener nofollow">${E(x.n)}</a>` : `<a href="https://www.google.com/travel/search?q=${encodeURIComponent(x.n + " " + pxHubName(HB.id))}" target="_blank" rel="noopener nofollow">${E(x.n)}</a>`}</b>${E(star(x.c))}${x.r != null ? ` · ⭐${x.r}${x.rv ? ` <small style="color:var(--muted)">(${Number(x.rv).toLocaleString("en-US")} รีวิว)</small>` : ""}` : ""}<span style="display:block;font-size:12px">${walkT(x.t).replace(/^<br>/, "")}</span></span><b class="mono" style="white-space:nowrap">${thb(x.p)}</b></li>`).join("")}</ol>` : "";
    return sec(`${ic("coin", "sm")} โรงแรมแถว ${E(pxHubName(HB.id))} · ราคาต่อคืน 12 เดือน`, `ข้อมูล ณ ${E(HOTELPX.asOf || "")}`,
      `<p class="sub" style="margin:8px 0 10px;font-size:13.5px;color:var(--ink-2)">${LANG === "en" ? `Google Hotels results for the area <b>${E(area || pxHubName(HB.id))}</b>: a room for 2 adults, 1 night, mid-week mid-month (Mon–Thu), from about 20 hotels Google shows each month. The table summarises all of them (lowest and median). Tap a month to see the hotel names. Real prices change by date, festivals and availability; check the booking site before deciding.` : `ผลค้นหา Google Hotels ย่าน <b>${E(area || pxHubName(HB.id))}</b> ห้องสำหรับผู้ใหญ่ 2 คน 1 คืน เข้าพักกลางสัปดาห์ กลางเดือน (จันทร์–พฤหัส) จากโรงแรมประมาณ 20 แห่งที่ Google แสดงในแต่ละเดือน ตารางสรุปจากทุกแห่ง "ถูกสุด" และ "ราคากลาง" แตะเดือนเพื่อดูรายชื่อโรงแรม ราคาจริงเปลี่ยนตามวัน ช่วงเทศกาลและห้องว่าง ตรวจที่เว็บจองก่อนตัดสินใจ`}</p>
      <div class="tblwrap"><table class="cmp fit"><thead><tr><th>เดือน</th><th style="text-align:right">ถูกสุด</th><th style="text-align:right">ราคากลาง</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${list}`, 1); };
  // ---------- English mode: UI strings come from data/i18n_en.json (Thai UI text -> English; numbers kept). Plan/stop descriptions that are data stay in Thai.
  let I18N = null, I18N_LOAD = false;
  const i18nLoad = () => { if (I18N || I18N_LOAD) return; I18N_LOAD = true; Promise.all([fetch("data/i18n_en.json").then(r => r.ok ? r.json() : null), fetch("data/en/tpl.json").then(r => r.ok ? r.json() : null).catch(() => null)]).then(([j, t]) => { I18N = j || {}; if (Array.isArray(t)) tplBuild(t); draw(); i18nShell(); }).catch(() => { I18N = {}; }); };
  const THAI = /[\u0E00-\u0E3E\u0E40-\u0E7F]/;
  // template matching for strings composed in code ("แผน {0} วัน ฐาน {1}" ...): data/en/tpl.json = [[thai template with {n}, english template], ...]
  let TPLS = [], TPLF = [];
  const tplEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tplBuild = arr => { TPLS = []; TPLF = []; arr.forEach(([th, en]) => { const t = String(th).replace(/\s+/g, " ").trim(); if (!t || !en) return; if (!/\{\d+\}/.test(t)) { if (t.length >= 4) TPLF.push([t, String(en).replace(/\s+/g, " ").trim()]); return; }
      const parts = t.split(/\{\d+\}/), anchor = parts.filter(p => THAI.test(p)).sort((a, b) => b.length - a.length)[0]; if (!anchor) return; const idx = (t.match(/\{(\d+)\}/g) || []).map(m => +m.slice(1, -1));
      let re; try { re = new RegExp("^" + parts.map(tplEsc).join("([\\s\\S]*?)") + "$"); } catch (e) { return; } TPLS.push({ re, anchor, idx, en: String(en).replace(/\s+/g, " ").trim(), n: parts.join("").length }); });
    TPLS.sort((a, b) => b.n - a.n); TPLF.sort((a, b) => b[0].length - a[0].length); };
  const TPLC = new Map();
  const tplOne = (core, depth) => { if (depth > 3 || !THAI.test(core)) return null; if (TPLC.has(core)) return TPLC.get(core); let res = null;
    for (const t of TPLS) { if (core.indexOf(t.anchor) < 0) continue; const m = t.re.exec(core); if (!m) continue; res = t.en.replace(/\{(\d+)\}/g, (_, k) => { const pos = t.idx.indexOf(+k); const v = pos >= 0 ? m[pos + 1] : ""; return i18nOne(v, depth + 1) ?? v; }); break; }
    if (res == null) { let x = core, hit = false; for (const [th, en] of TPLF) { if (x.indexOf(th) >= 0) { x = x.split(th).join(" " + en + " "); hit = true; } } x = x.replace(/\s+/g, " ").trim(); if (hit && !THAI.test(x)) res = x; }
    TPLC.set(core, res); return res; };
  const i18nOne = (raw, depth = 0) => { if (!I18N || !THAI.test(raw)) return null; const nums = [], key = raw.replace(/\d[\d,.]*/g, m => { nums.push(m); return "#"; });
    let v = I18N[key]; if (v == null && key.length > 2) { const parts = key.split(/(\s·\s|\s\/\s|:\s|\s–\s|\s—\s)/); if (parts.length > 1) { let any = false, out = parts.map(x => { if (!THAI.test(x)) return x; const t = I18N[x.trim()]; if (t == null) return x; any = true; return x.replace(x.trim(), t); }).join(""); if (any) v = out; } }
    if (v == null || THAI.test(v)) { const c = raw.replace(/\s+/g, " ").trim(), r = TPLS.length || TPLF.length ? tplOne(c, depth) : null; if (r != null && (v == null || !THAI.test(r))) return r; if (v == null) return null; } let i = 0; return v.replace(/#/g, () => (i < nums.length ? nums[i++] : "#")); };
  const i18nApply = root => { if (!I18N || LANG !== "en") return; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode && !/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName) && THAI.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT }), nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(n => { try { const raw = n.nodeValue, lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0], core = raw.trim().replace(/\s+/g, " "), t = i18nOne(core); if (t != null) { if (!n.__th) n.__th = raw; n.nodeValue = lead + t + trail; } } catch (e) { } });
    root.querySelectorAll("[placeholder],[title],[aria-label]").forEach(e => { for (const a of ["placeholder", "title", "aria-label"]) { const v = e.getAttribute(a); if (v && THAI.test(v)) { const t = i18nOne(v.replace(/\s+/g, " ").trim()); if (t != null) { if (!e.hasAttribute("data-th-" + a)) e.setAttribute("data-th-" + a, v); e.setAttribute(a, t); } } } }); };
  // static shell (tab bar, modals, header): translated in place; the Thai original is kept so the language can be switched back
  const i18nShell = () => { const roots = [document.body]; roots.forEach(r => { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode && !/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName) && !(n.parentNode.closest && n.parentNode.closest("#app,#printRoot,script")) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT }), nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
      nodes.forEach(n => { if (!THAI.test(n.__th || n.nodeValue) || !n.nodeValue.trim()) return; if (LANG === "en") { const core = (n.__th || n.nodeValue).trim().replace(/\s+/g, " "), t = i18nOne(core); if (t != null) { if (!n.__th) n.__th = n.nodeValue; n.nodeValue = t; } } else if (n.__th) { n.nodeValue = n.__th; n.__th = null; } });
      r.querySelectorAll("[placeholder],[title],[aria-label]").forEach(e => { for (const a of ["placeholder", "title", "aria-label"]) { const o = e.getAttribute("data-th-" + a); if (LANG === "en") { const v = o || e.getAttribute(a); if (v && THAI.test(v)) { const t = i18nOne(v.replace(/\s+/g, " ").trim()); if (t != null) { e.setAttribute("data-th-" + a, v); e.setAttribute(a, t); } } } else if (o) { e.setAttribute(a, o); e.removeAttribute("data-th-" + a); } } }); }); };
  // ---------- DOM post-processing after every render: (1) show baht next to yen amounts, (2) English dictionary (see I18N)
  let FX = null; fetch("data/fx.json").then(r => r.ok ? r.json() : null).then(j => { if (j && j.rates && j.rates.THB) { FX = { r: j.rates.THB, d: j.date }; bgDraw(); } }).catch(() => { });
  // one yen-baht rate for the whole page: the visitor's choice on the budget card, else the latest reference rate (data/fx.json), else a rough 0.21
  const rateNow = () => +S.rate || (FX && FX.r) || 0.21;
  const yenToBaht = (n) => { const v = n * rateNow(), r = v >= 1000 ? Math.round(v / 10) * 10 : Math.round(v); return "฿" + r.toLocaleString("en-US"); };
  // "(ควรเช็คอีกครั้ง)" / "(recheck)" repeated in every line became noise: each one is shown as a small "?" with one explanation at the end of the page
  const CKRE = /\s*\(\s*(?:please |should (?:be )?)?(?:ควรเช็[คก](?:อีกครั้ง)?(?:ก่อน(?:ไป|เดินทาง|จอง|ซื้อ))?|re-?check(?:ed)?|(?:check|verify) again|double-?check(?:ed)?|re-?verify|verify|check)(?: recommended| advised| needed| again| before (?:going|you go))?\s*\)|[\s;,]*(?:ควรเช็[คก]อีกครั้ง|(?:please |should )?(?:re-?check|double-check|check again|verify again)(?: needed| recommended)?)(?=\))/gi;
  const ckTip = () => tx("ข้อมูลนี้ยังไม่ยืนยัน ควรเช็กอีกครั้งก่อนไป", "Not confirmed yet: check again before you go");
  const ckMarks = root => { const skip = /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|SELECT|CODE)$/, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => /เช็[คก]|check|verify/i.test(n.nodeValue) && n.parentNode && !skip.test(n.parentNode.nodeName) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT }), nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(n => { const t = n.nodeValue; CKRE.lastIndex = 0; let m, last = 0, f = null; while ((m = CKRE.exec(t))) { f = f || document.createDocumentFragment(); f.appendChild(document.createTextNode(t.slice(last, m.index))); const i = document.createElement("i"); i.className = "ckq"; i.textContent = "?"; i.title = ckTip(); i.setAttribute("aria-label", ckTip()); i.setAttribute("role", "img"); f.appendChild(i); last = m.index + m[0].length; }
      if (f) { f.appendChild(document.createTextNode(t.slice(last))); n.parentNode.replaceChild(f, n); } });
    const lg = root.querySelector(".cklg"); if (root.querySelector(".ckq") && !lg) { const p = document.createElement("p"); p.className = "mp-note cklg"; p.innerHTML = '<i class="ckq" aria-hidden="true">?</i> ' + esc(ckTip()); (root.querySelector(":scope > .view, :scope > section") || root).appendChild(p); } };
  document.addEventListener("click", e => { const q = e.target.closest && e.target.closest("#app .ckq"); if (!q || q.closest("button, a, summary, label, .cklg")) return; const o = q.nextElementSibling; if (o && o.classList.contains("ckt")) { o.remove(); return; } const s = document.createElement("small"); s.className = "ckt"; s.textContent = " " + ckTip(); q.after(s); });
  const postProcess = () => { const root = document.getElementById("app"); if (!root) return;
    if (LANG === "en" && typeof i18nApply === "function") i18nApply(root);
    ckMarks(root);
    if (!FX && !S.rate) return; const skip = /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|CODE|SELECT|SMALL)$/, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.indexOf("¥") >= 0 && n.parentNode && !skip.test(n.parentNode.nodeName) && !(n.parentNode.closest && n.parentNode.closest("small.fx,[data-nofx]")) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT }), nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    const re = /¥\s?(\d[\d,]*)(?:\s?[–~-]\s?¥?\s?(\d[\d,]*))?/g;
    nodes.forEach(n => { const t = n.nodeValue; re.lastIndex = 0; let m, last = 0, frag = null; while ((m = re.exec(t))) { const a = +m[1].replace(/,/g, ""), b = m[2] ? +m[2].replace(/,/g, "") : null; if (a < 100 && !(b && b >= 100)) continue; frag = frag || document.createDocumentFragment(); const end = m.index + m[0].length; frag.appendChild(document.createTextNode(t.slice(last, end))); const sm = document.createElement("small"); sm.className = "fx"; sm.style.cssText = "color:var(--muted);font-weight:400;margin-left:3px;white-space:nowrap"; sm.textContent = "(≈" + yenToBaht(a) + (b ? "–" + yenToBaht(b).slice(1) : "") + ")"; frag.appendChild(sm); last = end; }
      if (frag) { frag.appendChild(document.createTextNode(t.slice(last))); n.parentNode.replaceChild(frag, n); } }); };
  // ---------- Telegram flight-price alert (card appears once data/telegram.json has the bot username)
  let TGC = null; fetch("data/telegram.json").then(r => r.ok ? r.json() : null).then(j => { TGC = j; if (j && j.bot) bgDraw("px"); }).catch(() => { });
  const tgCard = () => { if (!TGC || !TGC.bot) return ""; const hubD = PXM && PXM.hubs && PXM.hubs[HB.id]; if (!hubD) return ""; const ms = Object.keys(hubD).filter(k => /^\d{4}-\d{2}$/.test(k)).sort();
    const all = ms.flatMap(m => [hubD[m].nonstop && hubD[m].nonstop[0], hubD[m].one && hubD[m].one[0]]).filter(Boolean).map(x => x.p); if (!all.length) return ""; const mn = Math.min(...all);
    if (!S.tgthr || S.tgHub !== HB.id) { S.tgthr = Math.max(3000, Math.floor(mn * 1.05 / 100) * 100); S.tgHub = HB.id; } S.tgm = S.tgm === "any" || ms.includes(S.tgm) ? S.tgm : "any";
    const nm = ymLab;
    return sec(`✈️ ${tx("แจ้งเตือนราคาตั๋วผ่าน Telegram", "Fare alerts on Telegram")}`, "", `<p class="sub" style="margin:8px 0 10px;font-size:13.5px;color:var(--ink-2)">${tx("ตั้งราคาที่อยากได้ แล้วเปิด Telegram กด Start ระบบจะส่งข้อความหาเมื่อพบตั๋วไป-กลับ (ไม่เกิน 15 วัน) ถูกกว่าที่ตั้ง ตรวจวันละครั้ง ยกเลิกได้ด้วย /stop", "Set the price you want, open Telegram and press Start. You get a message when a round trip (max 15 days) is found at or below your limit, checked once a day. Cancel any time with /stop.")}</p>
      <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:end"><label style="display:grid;gap:4px;font-size:13px">${tx("ราคาไม่เกิน (บาท/คน)", "Max price (THB per person)")}<input type="number" min="3000" max="150000" step="100" value="${S.tgthr}" data-tgthr style="padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;width:140px"></label>
      <label style="display:grid;gap:4px;font-size:13px">${tx("เดือนที่ไป", "Month")}<select data-tgmonth style="padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit"><option value="any" ${S.tgm === "any" ? "selected" : ""}>${tx("ทุกเดือน", "Any month")}</option>${ms.map(m => `<option value="${m}" ${S.tgm === m ? "selected" : ""}>${nm(m)}</option>`).join("")}</select></label>
      <label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-tgdirect ${S.tgd ? "checked" : ""}> ${tx("บินตรงเท่านั้น", "Non-stop only")}</label></div>
      <div class="actions" style="margin-top:10px"><button class="btn pri" data-act="tgopen">${tx("เปิด Telegram เพื่อตั้งแจ้งเตือน", "Open Telegram to set the alert")}</button></div>
      <p class="mp-note">${tx(`ตอนนี้ราคาถูกสุดของ ${pxHubName(HB.id)} คือ ${thb(mn)} ข้อความยืนยันในแชตอาจมาช้า (บางครั้งหลายชั่วโมง) แต่ระบบยังตรวจราคาและส่งแจ้งเตือนทุกวันตามปกติ`, `Cheapest fare for ${pxHubName(HB.id)} right now: ${thb(mn)}. The confirmation message in the chat can be slow (sometimes several hours), but fares are still checked and alerts sent every day as usual.`)}</p>`, 1); };
  const ymLab = k => { const t = String(k || "").split("-"); return t[1] ? (LANG === "en" ? ENM[+t[1] - 1] + " " + t[0] : MTHX[+t[1] - 1] + " " + String(+t[0] + 543).slice(2)) : ""; };
  // ---------- budget estimators shared by the price page calculator and the trip-tab summary (real fares from px_months, real hotel prices from hotel_prices)
  const ymForMonth = mkey => { const mm = MONTHS.findIndex(x => x[0] === mkey) + 1, ks = PXM && PXM.hubs && PXM.hubs[HB.id] ? Object.keys(PXM.hubs[HB.id]).filter(k => /^\d{4}-\d{2}$/.test(k)).sort() : []; return ks.find(k => +k.slice(5) === mm) || null; };
  const fltT = s => LANG !== "en" ? s : s === "บินตรง" ? "Nonstop" : (m => m ? m[1] + (m[1] === "1" ? " stop" : " stops") : s)(String(s).match(/(\d+)/));
  const fareFor = ym => { const pm = ym && PXM && PXM.hubs && PXM.hubs[HB.id] && PXM.hubs[HB.id][ym]; if (!pm) return null; const c = [pm.nonstop && pm.nonstop[0] ? Object.assign({ t: "บินตรง" }, pm.nonstop[0]) : null, pm.one && pm.one[0] ? Object.assign({ t: "ต่อเครื่อง 1 จุด" }, pm.one[0]) : null].filter(Boolean).sort((a, b) => a.p - b.p); return c[0] || null; };
  const hotelFor = (ym, tier) => { const h = ym && HOTELPX && HOTELPX.hubs && HOTELPX.hubs[HB.id] && HOTELPX.hubs[HB.id][ym]; if (!h) return null; return Math.round(tier <= 0.6 ? h.p25 : tier >= 1.7 ? h.median * 1.6 : h.median); };
  const pxCalc = d => { const per = hubMonths(HB.id), ks = Object.keys(per).sort(); if (!ks.length) return "";
    S.pxn = S.pxn || 5; S.pxd = S.pxd || 2000; S.pxt = S.pxt || 1; const k = per[S.pxm] ? S.pxm : ks.sort((a, b) => per[a].thb - per[b].thb)[0], f = per[k], rooms = Math.max(1, Math.ceil(S.people / 2)), fareR = fareFor(k), fp = fareR ? fareR.p : f.thb, hn = hotelFor(k, S.pxt) || Math.round((PX_BASE.hotelNight || 3000) * S.pxt);
    const air = fp * S.people, hot = hn * rooms * S.pxn, loc = S.pxd * S.people * (S.pxn + 1), tot = air + hot + loc, nmx = x => { const t = x.split("-"); return LANG === "en" ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+t[1] - 1] + " " + t[0] : MTHX[+t[1] - 1] + " " + (+t[0] + 543); };
    const row = (l, v, sub) => `<tr><td>${l}${sub ? `<div class="sub">${sub}</div>` : ""}</td><td class="num">${thb(v)}</td></tr>`;
    return sec(`${ic("coin", "sm")} คำนวณงบทริป · ${E(pxHubName(HB.id))}`, "ปรับได้", `<p class="sub" style="margin:8px 0 10px;font-size:13.5px;color:var(--ink-2)">ประมาณการงบรวมจากราคาตั๋วจริงของเดือนที่เลือก + ค่าที่พักและค่าใช้จ่ายรายวันที่ปรับได้ (เป็นค่าประมาณเพื่อวางแผน)</p>
      <div class="step"><span class="label">เดือนที่ไป</span><div class="chips">${ks.map(x => `<button class="chip" aria-pressed="${x === k}" data-act="pxm" data-v="${x}">${nmx(x)} ${(per[x].thb / 1000).toFixed(1)}k</button>`).join("")}</div></div>
      <div class="step" style="margin-top:8px"><span class="label">จำนวนคืน</span><div class="chips"><button class="btn sm" data-act="pxn" data-v="-1">−</button><b class="mono" style="min-width:28px;text-align:center">${S.pxn}</b><button class="btn sm" data-act="pxn" data-v="1">+</button></div></div>
      <div class="step" style="margin-top:8px"><span class="label">ระดับที่พัก</span><div class="chips">${[[0.6, "ประหยัด"], [1, "กลางๆ"], [1.7, "สบาย"]].map(([m, l]) => `<button class="chip" aria-pressed="${S.pxt === m}" data-act="pxt" data-v="${m}">${l}</button>`).join("")}</div></div>
      <div class="step" style="margin-top:8px"><span class="label">กิน+เดินทาง+เข้าชม ต่อคนต่อวัน</span><div class="chips"><button class="btn sm" data-act="pxd" data-v="-500">−</button><b class="mono" style="min-width:60px;text-align:center">${thb(S.pxd)}</b><button class="btn sm" data-act="pxd" data-v="500">+</button></div></div>
      <div class="tblwrap" style="margin-top:12px"><table class="cmp fit"><tbody>${row(tx("ตั๋วบิน ไป-กลับ", "Return flight"), air, S.people + tx(" คน × ", " × ") + thb(fp) + " (" + nmx(k) + (fareR ? " · " + fltT(fareR.t) : "") + ")")}${row(tx("ที่พัก", "Accommodation"), hot, rooms + tx(" ห้อง × ", rooms === 1 ? " room × " : " rooms × ") + S.pxn + tx(" คืน × ", S.pxn === 1 ? " night × " : " nights × ") + thb(hn))}${row(tx("กิน เดินทาง เข้าชม", "Food, transport, entry fees"), loc, S.people + tx(" คน × ", " × ") + (S.pxn + 1) + tx(" วัน × ", " days × ") + thb(S.pxd))}<tr><td><b>${tx("รวมทั้งกลุ่ม", "Group total")}</b></td><td class="num"><b>${thb(tot)}</b></td></tr><tr><td><b>${tx("เฉลี่ยต่อคน", "Per person")}</b></td><td class="num"><b>${thb(tot / S.people)}</b></td></tr></tbody></table></div>
      ${(() => { const a = pxHist(HB.id, k); if (a.length < 2) return `<p class="mp-note">แนวโน้มราคา: เริ่มเก็บประวัติราคารายวันแล้ว (ตั้งแต่ ${E(a[0] ? a[0][0] : "วันนี้")}) กราฟจะขึ้นเมื่อมีข้อมูลอย่างน้อย 2 วัน</p>`; const v = a.map(x => x[1]), lo = Math.min(...v), cur = v[v.length - 1], d = cur - v[0]; return `<div class="hx on" style="margin-top:10px"><div class="hx-main"><b>แนวโน้มตั๋ว ${nmx(k)}</b><div class="hx-s">${a.length} วันที่เก็บ · ต่ำสุดที่เคยเห็น ${thb(lo)} · ${d === 0 ? "ราคาเท่าเดิม" : (d < 0 ? "ลดลง " : "เพิ่มขึ้น ") + thb(Math.abs(d)) + " จากวันแรก"}${cur === lo ? " · <b>ตอนนี้ต่ำสุดเท่าที่เคยเห็น</b>" : ""}</div></div><div class="hx-p">${spark(v)}</div></div>`; })()}
      <p class="mp-note">จำนวนคนปรับได้ที่ปุ่มในหน้านี้ ห้องคำนวณเป็นคู่ละห้อง ไม่รวมประกัน ซิม ช้อปปิ้ง และตั๋ว Pass ที่ต้องซื้อเพิ่ม (ดูเปรียบเทียบ Pass ในหน้าข้อมูล)</p>
      <div class="step" style="margin-top:8px"><span class="label">จำนวนคน</span><div class="chips"><button class="btn sm" data-act="people" data-v="-1">−</button><b class="mono" style="min-width:28px;text-align:center">${S.people}</b><button class="btn sm" data-act="people" data-v="1">+</button></div></div>`, 1); };
  const tripBudget = () => { const days = (tripPlan().days || []).filter(d => !d.end).length || TRIP.days.length; if (!days) return ""; const nights = Math.max(1, TRIP.days.length - 1); S.pxd = S.pxd || 2000; S.pxt = S.pxt || 1;
    const ym = ymForMonth(S.month), fr = fareFor(ym), per = hubMonths(HB.id), fallback = per[ym] ? per[ym].thb : (Object.values(per)[0] || {}).thb, fp = fr ? fr.p : fallback, hn = hotelFor(ym, S.pxt) || Math.round((PX_BASE.hotelNight || 3000) * S.pxt), rooms = Math.max(1, Math.ceil(S.people / 2));
    if (!fp) return ""; const air = fp * S.people, hot = hn * rooms * nights, loc = S.pxd * S.people * TRIP.days.length, tot = air + hot + loc, mn = x => { const t = String(x || "").split("-"); return t[1] ? (LANG === "en" ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+t[1] - 1] + " " + t[0] : MTHX[+t[1] - 1] + " " + (+t[0] + 543)) : ""; };
    const row = (l, v, sub) => `<tr><td>${l}<div class="sub">${sub}</div></td><td class="num">${thb(v)}</td></tr>`;
    return sec(`${ic("coin", "sm")} ${tx("งบทริปโดยประมาณ · " + TRIP.days.length + " วัน " + nights + " คืน", "Estimated trip budget · " + TRIP.days.length + " days " + nights + " nights")}`, tx(S.people + " คน", S.people + (S.people === 1 ? " traveller" : " travellers")), `<div class="tblwrap"><table class="cmp fit"><tbody>${row(tx("ตั๋วบิน ไป-กลับ", "Return flight"), air, S.people + tx(" คน × ", " × ") + thb(fp) + (ym ? " (" + mn(ym) + (fr ? " · " + fltT(fr.t) : "") + ")" : ""))}${row(tx("ที่พัก", "Accommodation"), hot, rooms + tx(" ห้อง × ", rooms === 1 ? " room × " : " rooms × ") + nights + tx(" คืน × ", nights === 1 ? " night × " : " nights × ") + thb(hn) + (hotelFor(ym, S.pxt) ? "" : tx(" (ค่าประมาณ)", " (estimate)")))}${row(tx("กิน เดินทาง เข้าชม", "Food, transport, entry fees"), loc, S.people + tx(" คน × ", " × ") + TRIP.days.length + tx(" วัน × ", " days × ") + thb(S.pxd))}<tr><td><b>${tx("รวมทั้งกลุ่ม", "Group total")}</b></td><td class="num"><b>${thb(tot)}</b></td></tr><tr><td><b>${tx("เฉลี่ยต่อคน", "Per person")}</b></td><td class="num"><b>${thb(Math.round(tot / S.people))}</b></td></tr></tbody></table></div>
      <p class="mp-note">${tx("ตั๋วบินและที่พักใช้ราคาจริงล่าสุดของเดือนที่เลือก (ตั๋วบินไม่เกิน 15 วัน) ปรับจำนวนคน ระดับที่พัก และค่าใช้จ่ายรายวันได้ที่หน้า \"ราคา\" ไม่รวมตั๋ว Pass ประกัน ซิม และช้อปปิ้ง", "Flights and hotels use the latest real prices for the selected month (flights up to 15 days). Change travellers, hotel level and daily spend on the Prices tab. Excludes passes, insurance, SIM and shopping.")}</p>`, 1); };
  // ---------- export & share of the trip: calendar (.ics), Google My Maps (.kml), share link
  const dlFile = (name, mime, text) => { const b = new Blob([text], { type: mime + ";charset=utf-8" }), u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
  const tripKml = () => { const days = tripPlan().days, xe = s => String(s == null ? "" : s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])), pm = [];
    days.forEach((d, i) => (d.stops || []).forEach(x => { const g = typeof pg === "function" ? pg(x.gps) : null; if (g) pm.push(`<Placemark><name>${xe(x.name)}</name><description>${xe("Day " + (i + 1) + " · " + (d.title || "") + (x.time ? " · " + x.time : ""))}</description><Point><coordinates>${g[1]},${g[0]},0</coordinates></Point></Placemark>`); }));
    return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xe("Nihontabi · " + HB.short)}</name>${pm.join("")}</Document></kml>`; };
  const tripLink = () => location.origin + "/?hub=" + HB.id + "&trip=" + tripCode().slice(5);
  const tripExport = () => sec(`${ic("route", "sm")} ${tx("แชร์ทริปและส่งออกหมุด", "Share this trip & export pins")}`, "", `<p class="sub" style="margin:8px 0 10px;font-size:13.5px;color:var(--ink-2)">${tx("ส่งลิงก์ให้เพื่อนเปิดทริปเดียวกัน (ใช้ได้กับฐานที่พักเดียวกัน) หรือดาวน์โหลดหมุดทุกจุดไปนำเข้า Google My Maps เพื่อดูบนแผนที่ระหว่างเที่ยว ส่วนปฏิทินอยู่ในปุ่ม “เพิ่มลงปฏิทิน” ด้านล่าง", "Send a link so friends open the same trip (same base city), or download every stop as pins to import into Google My Maps. The calendar file is in the “Add to calendar” button below.")}</p>
      <div class="actions"><button class="btn pri" data-act="triplink">${tx("คัดลอกลิงก์แชร์ทริป", "Copy share link")}</button><button class="btn" data-act="tripkml">${tx("ไฟล์หมุด (.kml) สำหรับ Google My Maps", "Pins file (.kml) for Google My Maps")}</button><button class="btn" data-act="shareimg">${tx("แชร์เป็นรูป", "Share as image")}</button></div>`, 1);
  // ---------- pre-trip checklist for Thai travellers: one list, grouped by when each item is due. [id, Thai, English, official link, () => shop links]. Ticks live in S.chk (saved, synced)
  const CHK = [
    { k: "now", b4: 999, g: ["ทำได้ตั้งแต่ตอนนี้", "Start now"], items: [
      ["pp", "พาสปอร์ตอายุเหลือเกิน 6 เดือน และมีหน้าว่างพอ", "Passport valid for 6+ months with blank pages", null],
      ["visa", "คนไทยเข้าญี่ปุ่นแบบฟรีวีซ่าอยู่ได้ไม่เกิน 15 วัน (ตั๋วขากลับและที่พักต้องแสดงได้)", "Thai passport holders: visa-free stays up to 15 days (keep return ticket and accommodation proof)", ["https://www.mofa.go.jp/j_info/visit/visa/short/novisa.html", "MOFA Japan"]],
      ["flt", "จองตั๋วเครื่องบิน (ดูเดือนที่ถูกสุดที่แท็บ ราคา)", "Book flights (the Prices tab shows the cheapest months)", null, () => PXLINKS().slice(0, 2)],
      ["hotel", "จองที่พัก เลือกแบบยกเลิกฟรีไว้ก่อน ช่วงเทศกาลเต็มเร็ว และตรวจเวลาเช็กอิน", "Book accommodation: prefer free cancellation, festival dates fill up early; check the check-in hours", null, () => PXLINKS().slice(2, 4)],
      ["ins", "ซื้อประกันการเดินทางที่คุ้มครองการรักษาพยาบาลในต่างประเทศ", "Buy travel insurance with overseas medical cover", null],
      ["vjw", "ลงทะเบียน Visit Japan Web (ตม. และศุลกากร) ล่วงหน้าบนเว็บทางการ", "Register on Visit Japan Web (immigration & customs) in advance", ["https://services.digital.go.jp/en/visit-japan-web/", "Visit Japan Web"]],
      ["idp", "ถ้าจะขับรถเที่ยว (แผนขับรถ) ต้องเตรียมใบขับขี่ไทยพร้อมใบขับขี่สากล (IDP) ตรวจเงื่อนไขล่าสุดกับกรมการขนส่งทางบกและแหล่งทางการของญี่ปุ่นก่อนเดินทาง (ไม่ขับรถ ติ๊กผ่านได้)", "If you plan to drive (self-drive plans): bring your Thai licence and an International Driving Permit (IDP); check the current rules with the Department of Land Transport and official Japanese sources before you go (not driving? just tick it)", null]] },
    { k: "month", b4: 30, g: ["ราว 1 เดือนก่อนเดินทาง", "About 1 month before"], items: [
      ["pass", "ซื้อ Pass หรือตั๋ว IC ที่ต้องซื้อล่วงหน้า (ดู Pass ที่คุ้มกับทริปนี้ในแท็บ งบและ Pass) ที่นั่งชินคันเซ็นจองได้ราว 1 เดือนก่อนวันนั่ง ตรวจกติกาล่าสุดกับผู้ให้บริการ", "Buy the pass or IC card you need in advance (the Budget & passes tab shows which pass pays off). Shinkansen seats open about 1 month before you ride; check the operator's latest rules", null, () => [affA("klook", "Japan Rail Pass", "Pass บน Klook"), affA("kkday", "Japan Rail Pass", "Pass บน KKday")]],
      ["tix", "จองตั๋วสถานที่ที่ต้องจอง (สวนสนุก พิพิธภัณฑ์ จุดชมวิว) บางแห่งขายหมดก่อนวันเที่ยว", "Book timed tickets (theme parks, museums, observation decks); some sell out before the day", null, () => [affA("klook", HB.short, "ตั๋วเข้าชมบน Klook"), affA("kkday", HB.short, "ตั๋วเข้าชมบน KKday")]],
      ["rest", "จองร้านที่คิวแน่น หรือเตรียมแผนสำรอง", "Reserve popular restaurants or prepare a backup", null]] },
    { k: "weeks", b4: 14, g: ["1–2 สัปดาห์ก่อนเดินทาง", "1–2 weeks before"], items: [
      ["sim", "เตรียม eSIM / ซิม / Pocket WiFi ก่อนบิน", "Arrange an eSIM / SIM / pocket WiFi before you fly", null, () => [affA("airalo", "", "eSIM Airalo"), affA("klook", "Japan eSIM", "eSIM บน Klook"), affA("kkday", "Japan eSIM", "eSIM บน KKday")]],
      ["yen", "แลกเงินเยนบางส่วน (หลายร้านยังรับเงินสดเท่านั้น) และเตรียมบัตรที่ใช้ต่างประเทศได้", "Carry some yen cash (many places are cash-only) and a card that works abroad", null],
      ["suica", "เตรียมบัตร IC (Welcome Suica / PASMO / ICOCA) หรือเพิ่มใน Wallet", "Get an IC card (Welcome Suica / PASMO / ICOCA) or add one to your phone wallet", null],
      ["apps", "ติดตั้งแอปแผนที่/รถไฟ (Google Maps, Japan Transit by Navitime หรือ Yahoo! Transit) และดาวน์โหลดแผนที่ออฟไลน์", "Install map/train apps (Google Maps, Japan Transit by Navitime or Yahoo! Transit) and download offline maps", null],
      ["med", "ยาประจำตัว (ตรวจว่ายาบางชนิดต้องมีใบรับรองแพทย์หรือห้ามนำเข้า)", "Personal medicine (check which drugs need a doctor's letter or are restricted)", null],
      ["wear", "เสื้อผ้าตามเดือนที่ไป (ดูหน้า ข้อมูล หรือหน้า ซากุระ) รองเท้าเดินสบาย ร่ม/เสื้อกันฝน", "Clothes for your month, comfortable shoes, umbrella/rain jacket", null],
      ["plug", "ปลั๊กแบนแบบญี่ปุ่น (Type A) และพาวเวอร์แบงก์ (พกขึ้นเครื่องเท่านั้น)", "Japanese flat plug adapter (Type A) and power bank (cabin bag only)", null],
      ["bag", "ถุงผ้า/กระเป๋าใบเล็กสำหรับช้อปปิ้ง และเผื่อน้ำหนักกระเป๋าขากลับ", "Foldable shopping bag and spare baggage allowance for the way back", null]] },
    { k: "last", b4: 2, g: ["ก่อนออกเดินทาง", "Right before you leave"], items: [
      ["ci", "เช็กอินออนไลน์ และดูน้ำหนักกระเป๋า", "Online check-in and baggage weight", null],
      ["arr", "จดวิธีเดินทางจากสนามบินเข้าที่พัก และเวลารถไฟรอบสุดท้าย", "Note how to get from the airport to your hotel and the last-train time", null],
      ["copy", "ถ่ายสำเนาพาสปอร์ต ตั๋ว และที่พัก เก็บไว้ในมือถือและกระดาษ", "Keep copies of passport, tickets and bookings (phone + paper)", null],
      ["note", "แชร์แพลนให้คนที่บ้านหรือเพื่อนร่วมทาง (ปุ่มแชร์ด้านบน)", "Share the plan with family or friends (share button above)", null]] }
  ];
  const CHK_OLD = { flight: "flt", esim: "sim", cash: "yen" }; // ids of the former second list
  const chkMap = () => { const c = S.chk = S.chk && typeof S.chk === "object" ? S.chk : {}; Object.keys(CHK_OLD).forEach(o => { if (o in c) { if (c[o]) c[CHK_OLD[o]] = true; delete c[o]; } }); if (S.chkl) { Object.keys(S.chkl).forEach(k => { if (S.chkl[k]) c[k] = true; }); delete S.chkl; } return c; };
  const checklistCard = () => { const c = chkMap(), all = CHK.flatMap(g => g.items), done = all.filter(x => c[x[0]]).length, ts = /^\d{4}-\d{2}-\d{2}$/.test(S.tstart || "") ? S.tstart : "", now = new Date();
    const D = ts ? Math.round((new Date(ts + "T00:00:00") - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5) : null, ahead = D != null && D > 0;
    const row = x => { const on = !!c[x[0]], L = x[4] ? x[4]().filter(Boolean) : []; return `<li><label class="ckl${on ? " on" : ""}"><input type="checkbox" data-act="chkl" data-v="${x[0]}" ${on ? "checked" : ""}><span>${E(tx(x[1], x[2]))}</span></label>${x[3] || L.length ? `<div class="aff-row ck-l">${x[3] ? `<a class="aff-a" href="${esc(x[3][0])}" target="_blank" rel="noopener nofollow">${E(x[3][1])} ↗</a>` : ""}${L.join("")}</div>` : ""}</li>`; };
    const due = g => { if (!ahead || g.b4 > 900) return ""; const left = D - g.b4, d = new Date(ts + "T00:00:00"); d.setDate(d.getDate() - g.b4); const lab = LANG === "en" ? ENM[d.getMonth()] + " " + d.getDate() : d.getDate() + " " + MTHX[d.getMonth()]; return left <= 0 ? tx("ถึงช่วงนี้แล้ว", "due now") : tx(`เริ่ม ${lab} (อีก ${left} วัน)`, `from ${lab} (in ${left} days)`); };
    const body = CHK.map(g => { const n = g.items.filter(x => c[x[0]]).length, du = due(g); return `<h3 class="ck-h">${E(tx(g.g[0], g.g[1]))} <span class="sub">${n}/${g.items.length}${du ? " · " + E(du) : ""}</span></h3><ul class="ck">${g.items.map(row).join("")}</ul>`; }).join("");
    return sec(`${ic("check", "sm")} ${tx("เช็กลิสต์ก่อนไปญี่ปุ่น", "Pre-trip checklist for Japan")}`, `${done}/${all.length}`, `<div id="chkFold"><label class="sub" style="display:block;margin:6px 0 0">${E(tx("วันเริ่มทริป", "Trip start date"))} <input type="date" data-tstart value="${esc(ts)}" style="margin-left:6px;min-width:150px;min-height:40px"></label>${ahead ? `<p style="margin:8px 0 0"><b>${E(tx(`อีก ${D} วันถึงวันเดินทาง`, `${D} day${D === 1 ? "" : "s"} to go`))}</b></p>` : ""}<div style="height:6px;border-radius:4px;background:var(--tile-edge);margin:10px 0 0"><div style="height:100%;border-radius:4px;width:${Math.round(done / all.length * 100)}%;background:var(--shu)"></div></div>${body}<p class="sub" style="margin:12px 0 0">${E(tx("สำหรับคนไทย ติ๊กแล้วระบบจำไว้ในเครื่องนี้ (ซิงก์เมื่อเข้าสู่ระบบ) กฎเข้าเมืองเปลี่ยนได้ ตรวจกับเว็บทางการก่อนบินเสมอ", "For Thai travellers. Ticks are saved on this device (synced when signed in). Entry rules can change; always check the official sites before you fly."))}</p>${affNote()}</div>`, 1); };
  function vPx() {
    const g = x => "https://www.google.com/travel/" + x;
    const links = `<div class="actions"><a class="btn pri" href="${g("flights?q=" + encodeURIComponent(HB.flightQ) + "&curr=THB&hl=th")}" target="_blank" rel="noopener">ดูตั๋วบิน BKK → ${HB.airName || "Tokyo"} (Google Flights)</a>
        <a class="btn" href="${g("hotels?q=" + encodeURIComponent("Hotels near " + (HB.hotelQ || "Ueno Station Tokyo")) + "&curr=THB&hl=th")}" target="_blank" rel="noopener">ดูโรงแรมย่าน ${HB.short} (Google)</a></div>${affRow("เปรียบเทียบราคา", PXLINKS())}${affNote()}`;
    if (PXSUM && PXSUM[HB.id]) return pxStatic(links);
    return sec(`${ic("coin", "sm")} ${tx("ราคาตั๋วบิน + โรงแรม · ฐาน ", "Flights + hotels · base ")}${HB.name}`, tx("ค่าประมาณ ตรวจราคาจริงก่อนจอง", "Estimates; check real prices before booking"),
      `<p class="sub" style="margin:8px 0 10px;font-size:13.5px;color:var(--ink-2)">ตัวเลขในเว็บนี้เป็นค่าประมาณคร่าวๆ สำหรับวางงบ (ตั๋วบิน ~${thb(PX_BASE.flight)} · โรงแรม ~${thb(PX_BASE.hotelNight)}/ห้อง/คืน) ไม่ใช่ราคาจริง ตรวจราคาก่อนจองทุกครั้ง</p>${links}`, 0);
  }
  function hotelsOther() {
    S.hsel = S.hsel || {}; if (!HOTELS.cities.some(c => c.id === S.hcity)) S.hcity = HOTELS.cities[0].id;
    const c = HOTELS.cities.find(x => x.id === S.hcity), sel = S.hsel[c.id];
    const rows = c.items.map((h, i) => `<div class="hx ${sel === h.n ? "on" : ""}"><div class="hx-main"><b>${i + 1}. ${E(h.n)}</b><div class="hx-s">${typeof h.s === "number" ? "คะแนน " + h.s + "/10" : h.c ? "ระดับ " + E(h.c) + (/\//.test(h.c) ? "" : " (Booking)") : "ไม่มีคะแนนในผลที่ค้น"}${h.r ? " · " + h.r.toLocaleString("en-US") + " รีวิว" : ""}${h.r && h.r < 100 ? " · รีวิวน้อย" : ""} · ข้อมูลจาก ${E(h.w)}</div></div>
        <div class="hx-p"><div class="price">${h.p ? "~" + thb(h.p) : "—"}<small>/ห้อง/คืน</small></div><div class="sub">${h.p ? S.rooms + " ห้อง × 1 คืน ≈ " + thb(h.p * S.rooms) : "ไม่พบราคาในผลที่ค้น"}</div></div>
        <div class="hx-a"><button class="btn sm ${sel === h.n ? "" : "pri"}" data-act="hsel" data-v="${esc(c.id + "|" + i)}" aria-pressed="${sel === h.n}">${sel === h.n ? "✓ เลือกแล้ว" : "เลือกที่นี่"}</button> <a class="btn sm" href="${esc(hotelBook(c, h))}" target="_blank" rel="noopener">Booking</a> <a class="btn sm" href="${esc("https://www.google.com/travel/search?q=" + encodeURIComponent(h.n.replace(/\(.*?\)/g, "").trim() + " " + c.th) + "&hl=th&curr=THB")}" target="_blank" rel="noopener">Google</a></div></div>`).join("");
    return sec(`${ic("bed", "sm")} ${tx("ที่พักเมืองอื่น · 5 อันดับตามคะแนน", "Hotels in other cities · top 5 by score")}`, tx(`${HOTELS.cities.length} เมือง · ข้อมูล ${E(HOTELS.asOf)}`, `${HOTELS.cities.length} cities · data from ${E(HOTELS.asOf)}`),
      `<div class="chips" style="margin-top:6px">${HOTELS.cities.map(x => `<button class="chip" aria-pressed="${x.id === c.id}" data-act="hcity" data-v="${esc(x.id)}">${E(x.th)}${S.hsel[x.id] ? " ✓" : ""}</button>`).join("")}</div>
       <div class="hxs" style="margin-top:10px">${rows}</div>
       <p class="mp-note">${E(HOTELS.note)} เรียงตามคะแนนแล้วจำนวนรีวิว (ที่รีวิวน้อยกว่า 100 คะแนนอาจไม่นิ่ง) เมืองที่ได้ไม่ครบ 5 แห่งคือมีข้อมูลในผลค้นน้อย ที่พักที่เลือกจะแสดงในแผนรายวันของเมืองนั้น</p>`, 5);
  }

  // ---------- per-person budget summary + far-city suggestions
  S.rate = +S.rate || 0; S.food = S.food || 3500; S.act = S.act != null ? S.act : 6000;
  const farHours = m => { const x = cmin(m) * 2; return x ? Math.round(x / 6) / 10 : 0; };
  const farSuggest = (d, m) => {
    if (d && d.suggest) return d.suggest;
    const mm = m || (d && d.mod && MOD[d.mod]); if (!mm || mm.overnight || mm.kind === "city" || mm.kind === "arrival" || mm.kind === "departure") return "";
    if (cmin(mm) * 2 < 300) return "";
    const nm = shortT(mm);
    return "ไป-กลับจาก " + HB.short + " ราว " + farHours(mm) + " ชม. ในวันเดียว ถ้าเหนื่อยเกินไป แนะนำพักค้าง " + nm + " 1 คืน (ฝากกระเป๋าใหญ่ไว้ที่โรงแรม " + HB.short + ") หรือย้ายฐานนอนไป " + nm + " 2 วันแล้วเที่ยวเมืองรอบๆ แทน";
  };
  const PASSWIN = PlanEngine.TABLES.PASSWIN;
  const passCovers = (pid, id) => { const m = MOD[id]; if (!m || m.kind === "arrival" || m.kind === "departure") return false; const ps = m.passes || {};
    if (pid === "jre_eastpass_new" && ps.jrEast === true) return true; if (pid === "jre_tokyo_wide" && ps.tokyoWide === true) return true; if ((ps.ok || []).includes(pid)) return true;
    const cv = ((HUBDATA[HB.id] || {}).cover || {})[pid]; if (cv && (cv.full || []).includes(id)) return true;
    const xp = (typeof XPASS !== "undefined" ? XPASS : []).find(x => x.id === pid); return !!(xp && (xp.cover || []).includes(id)); };
  // ---------- which ticket is cheapest: one calculation and one card for generated, auto-built and swapped plans, for the sakura plans (p.cmp, from their builder) and for "My trip".
  // The hand-written plans keep the comparison their authors wrote in the plan's own notes.
  const dSpan = (a, b) => a === b ? "D" + a : "D" + a + "–D" + b;
  const ckOld = d => Date.now() - new Date(d) > 90 * 864e5; // a price check older than 90 days
  const passCk = id => { const c = PASSCAT.find(x => x.id === id) || {}, iso = /^\d{4}-\d{2}-\d{2}$/; return iso.test(String(c.ck || "")) ? c.ck : iso.test(String(c.pd || "")) ? c.pd : ""; };
  const dIso = s => { const t = String(s).split("-"); return +t[2] + " " + (LANG === "en" ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+t[1] - 1] : MTHX[+t[1] - 1]) + " " + t[0]; };
  const PASS_SIGHTS = { osaka_amazing_pass: 1, kobe_tourism_smart_passport: 1, r2_tokyo_combination_ticket: 0 };
  const PCALC = new Map();
  const passCalc = (ids, own) => { const k = HB.id + "|" + ids.join(",") + "|" + (own || []).map(o => o.id + o.price + "@" + o.start + "-" + o.end).join(",") + "|" + Object.keys(MEDITS).length; if (PCALC.has(k)) return PCALC.get(k); if (PCALC.size > 60) PCALC.clear(); let r = null; try { r = PlanEngine.passTable(ids.map(x => x || ""), apData(), own); } catch (e) { console.warn("passTable", e && e.message); } PCALC.set(k, r); return r; };
  // the passes a generated plan uses, as day windows
  const planOwn = p => { const ids = p.xpass || [], a = (p.passes || []).filter(q => q.adult); if (a.length !== ids.length) return []; return a.map((q, i) => { const w = /D(\d+)(?:\s*[–-]\s*D(\d+))?/.exec(String(q.days)); return w ? { id: ids[i], name: q.name, price: q.adult, start: +w[1], end: +(w[2] || w[1]) } : null; }).filter(Boolean); };
  const planCalc = (p, days) => p.car ? null : p.cmp ? p.cmp : (p.gen || p.auto) ? passCalc(days.map(d => modOfDay(d)), planOwn(p)) : null;
  // "My trip": days taken from one ready-made plan that brings its own comparison keep using it; anything else is computed from the trip's cities
  const tripCalc = () => { const ms = TRIP.days.map(d => pickOf(d)), src = [...new Set(ms.map(m => m.fromPlan || ""))], p = src.length === 1 && src[0] ? PLANS.find(x => x.id === src[0]) : null;
    if (p && p.cmp && ms.length === p.days.length) return Object.assign({ from: p, unknown: 0 }, p.cmp);
    const r = passCalc(ms.map(m => m.id)); return r ? Object.assign({ from: null, unknown: ms.filter(m => !cfare(m) && m.kind !== "arrival" && m.kind !== "departure" && m.kind !== "city").length }, r) : null; };
  const calcName = w => E(w.name.replace(/\s*\(\d+ days?\)$/, "")) + (w.L > 1 ? tx(" " + w.L + " วัน", " " + w.L + " days") : "");
  function passCompareCard(r, o = {}) {
    if (!r || !(r.base > 0)) return "";
    const N = o.n || 99, bset = r.cheap ? r.cheap.set : r.best, own = r.own && r.own.list && r.own.list.length ? r.own : null, items = [], key = L => L.map(x => x.id + "@" + (x.s != null ? x.s + 1 : x.start)).join("+");
    const span = w => dSpan(w.s + 1, Math.min(N, w.e)), used = w => { const n = Math.min(N, w.e) - w.s; return w.days.length >= n ? "" : tx("ได้ใช้จริง " + w.days.length + " วัน (" + w.days.map(d => "D" + d).join(", ") + ")", "useful on " + w.days.length + (w.days.length === 1 ? " day (" : " days (") + w.days.map(d => "D" + d).join(", ") + ")"); };
    items.push({ k: "none", label: tx("ตั๋วเดี่ยวทั้งหมด ไม่ซื้อพาส", "Single tickets only, no pass"), sub: tx("จ่ายตามเที่ยวด้วยบัตร IC", "Pay per ride with an IC card"), total: r.base, sure: true });
    [bset].concat(r.best !== bset && r.best.length > 1 ? [r.best] : []).forEach(L => { if (L.length < 2) return; const dup = new Set(L.map(w => w.id)).size < L.length;
      items.push({ k: key(L), label: L.map(calcName).join(" + "), sub: L.map(w => span(w)).join(" + ") + " · " + yen(L.reduce((a, w) => a + w.price, 0)) + (dup ? "<br>" + tx("ซื้อพาสเดิมซ้ำในทริปเดียว ต้องถามผู้ขายก่อนว่าทำได้", "Buys the same pass twice in one trip: ask the seller first") : ""), total: r.base - L.reduce((a, w) => a + w.gain, 0), sure: !dup, ids: L.map(w => w.id) }); });
    const seen = {}; r.rows.forEach(w => { const nm = w.name + "|" + w.price; if (seen[nm]) return; seen[nm] = 1; const one = bset.length === 1 && bset[0].id === w.id ? bset[0] : w;
      const why = [w.note ? E(w.note) : "", w.some ? tx("ขายเฉพาะเสาร์ อาทิตย์ และวันหยุด", "sold for weekends and holidays only") : !w.sure ? tx("ยังไม่ยืนยันว่าใช้ได้กับทุกเส้นทางของวันเหล่านี้", "not confirmed for every route on these days") : "", w.part ? tx("บางช่วงต้องจ่ายเพิ่ม (รวมในยอดแล้ว)", "covers part of the way; the rest is in this total") : "", PASS_SIGHTS[w.id] ? tx("ราคานี้รวมค่าเข้าสถานที่หลายแห่งด้วย", "the price also includes entry to many sights") : ""].filter(Boolean);
      items.push({ k: key([one]), label: calcName(one), sub: [span(one), yen(one.price), used(one)].filter(Boolean).join(" · ") + (why.length ? "<br>" + why.join(" · ") : ""), total: one.total, sure: one.sure, ids: [w.id] }); });
    if (own) { const k = key(own.list), hit = items.find(x => x.k === k) || (own.list.length === 1 && items.find(x => x.ids && x.ids.length === 1 && x.ids[0] === own.list[0].id && Math.abs(x.total - own.total) < 2)); if (hit) { hit.own = 1; hit.total = own.total; } else items.push({ k, own: 1, label: own.list.map(x => E(x.name)).join(" + "), sub: own.list.map(x => dSpan(x.start, Math.min(N, x.end)) + " · " + yen(x.price)).join(" + "), total: own.total, sure: true, ids: own.list.map(x => x.id) }); }
    else if (o.plan) items[0].own = 1;
    const top = items.find(x => x.k === (bset.length ? key(bset) : "none")) || items[0];
    items.sort((a, b) => ((b === top) - (a === top)) || (b.sure - a.sure) || a.total - b.total || (b.own || 0) - (a.own || 0));
    const mine = items.find(x => x.own), diff = x => { const d = Math.round(r.base - x.total); return x.k === "none" ? tx("ราคาเทียบ", "reference") : Math.abs(d) < 300 ? tx("พอ ๆ กับตั๋วเดี่ยว", "about the same as single tickets") : d > 0 ? tx("ถูกกว่าตั๋วเดี่ยว " + yen(d), yen(d) + " less than singles") : tx("แพงกว่าตั๋วเดี่ยว " + yen(-d), yen(-d) + " more than singles"); };
    const row = x => `<div class="pcr ${x === top ? "on" : ""}" data-nofx><div class="pcr-h"><b>${x.label}</b><span class="price">${yen(Math.round(x.total))}</span></div><div class="pcr-t">${x === top ? ` <span class="tag ok">${tx("ถูกสุด", "Cheapest")}</span>` : ""}${x.own ? ` <span class="tag shu">${tx("แพลนนี้ใช้", "This plan")}</span>` : ""}${x.sure ? "" : ` <span class="tag warn">${tx("ยังไม่ยืนยัน", "Unconfirmed")}</span>`}<span class="${x.k !== "none" && r.base - x.total >= 300 ? "gain" : "sub"}">${diff(x)}</span></div><div class="hx-s">${x.sub}</div></div>`;
    const near = items.filter(x => x === top || x.own || x.k === "none" || (x.sure && x.total <= r.base)), show = items.filter(x => near.slice(0, 5).includes(x) || x === mine || x.k === "none"), rest = items.filter(x => !show.includes(x));
    const head = top.k === "none" ? tx("ตั๋วเดี่ยวถูกที่สุดสำหรับวันเหล่านี้ ไม่ต้องซื้อพาส", "Single tickets are the cheapest for these days: no pass needed") : tx("ถูกที่สุดคือ ", "The cheapest is ") + top.label + tx(" ค่าเดินทางรวม ", ", ") + yen(Math.round(top.total)) + tx(" ต่อคน ถูกกว่าตั๋วเดี่ยว ", " per person in total, ") + yen(Math.round(r.base - top.total)) + tx("", " less than single tickets");
    const gap = mine && mine !== top && mine.total - top.total >= 300 ? Math.round(mine.total - top.total) : 0, cks = [...new Set(show.concat(rest).flatMap(x => x.ids || []))], dates = cks.map(passCk).filter(Boolean).sort(), nock = cks.length - cks.filter(passCk).length;
    return sec(`${ic("ticket", "sm")} ${tx("ตั๋วแบบไหนถูกสุด", "Which ticket is cheapest")}`, tx("ค่าเดินทางรวมต่อผู้ใหญ่ 1 คน", "Total transport per adult"),
      `<p style="margin:6px 0 0"><b>${head}</b>${gap > 0 ? "<br>" + tx("แพลนนี้ใช้ " + mine.label + " ซึ่งแพงกว่า " + yen(gap), "This plan uses " + mine.label + ", " + yen(gap) + " more") : ""}</p>${o.people > 1 ? `<p class="sub" style="margin:4px 0 0">${tx("ทั้งกลุ่ม " + o.people + " คน ราว ", "Group of " + o.people + ": about ")}${yen(Math.round(top.total * o.people))}</p>` : ""}
      <div class="hxs">${show.map(row).join("")}</div>${rest.length ? `<details class="hlm" style="margin-top:10px"><summary>${tx("ดูพาสอื่นที่ใช้ได้อีก " + rest.length + " แบบ", "See " + rest.length + (rest.length === 1 ? " more option" : " more options"))}</summary><div class="hxs">${rest.map(row).join("")}</div></details>` : ""}
      ${o.foot || ""}<p class="mp-note">${tx("รวมรถไป-กลับสนามบินแล้ว ไม่รวมรถบัสในพื้นที่และค่าเข้า ค่าโดยสารเป็นค่าประมาณ", "Airport trips are included; local buses and entry fees are not. Fares are estimates")}${r.unknown ? " · " + tx("ยังไม่มีค่าโดยสารของ " + r.unknown + " วัน จึงไม่ได้นับรวม", r.unknown + (r.unknown === 1 ? " day has" : " days have") + " no fare data and is not counted") : ""}${dates.length ? " · " + tx("เช็กราคาพาสเมื่อ " + dIso(dates[0]) + (nock ? " (บางใบไม่มีวันที่เช็ก)" : ""), "Pass prices checked " + dIso(dates[0]) + (nock ? " (some passes have no check date)" : "")) + (ckOld(dates[0]) ? tx(" เกิน 90 วันแล้ว เช็กอีกครั้งก่อนซื้อ", ", over 90 days ago: check again before buying") : "") : cks.length ? " · " + tx("ราคาพาสยังไม่มีวันที่เช็ก ดูเว็บทางการก่อนซื้อ", "Pass prices have no check date: see the official site before buying") : ""}</p>`, 2);
  }
  const planPassCmp = (p, days) => passCompareCard(planCalc(p, days), { plan: 1, n: days.length });
  const tripPassCmp = () => { const r = tripCalc(); return r ? passCompareCard(r.from ? Object.assign({}, r, { own: null }) : r, { people: S.people, n: TRIP.days.length, foot: (r.from ? `<p class="sub" style="margin:10px 0 0">${tx("ตารางนี้มาจากแพลน “" + E(planTitle(r.from)) + "” ถ้าสลับหรือเปลี่ยนวัน ให้ดูวันที่ใช้พาสใหม่อีกครั้ง", "This table comes from the plan “" + E(planTitle(r.from)) + "”. If you reorder or change days, check the pass days again")}</p>` : "") + `<div class="step" style="margin-top:12px"><span class="label">${tx("จำนวนคนในกลุ่ม", "People in the group")}</span><div class="chips"><button class="btn sm" data-act="people" data-v="-1" aria-label="${tx("ลดหนึ่งคน", "One fewer")}">−</button><b class="mono" style="min-width:28px;text-align:center">${S.people}</b><button class="btn sm" data-act="people" data-v="1" aria-label="${tx("เพิ่มหนึ่งคน", "One more")}">+</button></div></div>` }) : ""; };
  // the pass that covers each day of "My trip" (cheapest set), for the day badges and the "Pass" line of a day
  const passKind = id => id === "jre_tokyo_wide" ? "wide" : id === "jre_eastpass_new" ? "east" : "other";
  const tripDayPass = i => { const r = tripCalc(), w = r && !r.from && r.cheap.set.find(x => i >= x.s && i < x.e); return !r || r.from ? null : w ? { _pk: passKind(w.id), _pn: w.name, passUsed: w.name + " (" + dSpan(w.s + 1, Math.min(w.e, TRIP.days.length)) + ")" + (w.days.includes(i + 1) ? "" : tx(" วันนี้ไม่ได้ใช้พาส", ": not used today")) } : { _pk: "none", _pn: null, passUsed: tx("ไม่ใช้พาส จ่ายตามเที่ยวด้วยบัตร IC", "No pass: pay per ride with an IC card") }; };
  const POPULARITY = {"aizu-wakamatsu-ouchijuku":{"p":3},"akita-city":{"p":2},"aomori-city":{"p":2},"ashikaga-sano-utsunomiya":{"p":3},"atami-izu":{"p":3},"boso-kamogawa":{"p":2},"chichibu":{"p":3},"fukushima-iizaka":{"p":1},"fussa-ome-sake":{"p":1},"gala-yuzawa":{"p":4},"goshogawara-stove-train":{"p":2},"hachimantai-appi":{"p":2},"hachinohe":{"p":1},"hakkoda-juhyo":{"p":3},"hakone":{"p":5},"hirosaki":{"p":3},"ichinoseki-geibikei":{"p":2},"izu-shuzenji-ito":{"p":3},"kakunodate-tazawako":{"p":3},"kamakura-enoshima":{"p":4},"karuizawa":{"p":4},"kawagoe":{"p":4},"kawaguchiko":{"p":5},"kinugawa-ikaho":{"p":3},"kitakata":{"p":1},"kusatsu":{"p":3},"matsumoto-castle":{"p":3},"minakami-tanigawa":{"p":2},"mitaka-ghibli-inokashira":{"p":4},"mito-kairakuen":{"p":2},"morioka-hiraizumi":{"p":3},"nagano-zenkoji-obuse":{"p":3},"nagatoro-hodosan":{"p":2},"narita-san":{"p":3},"naruko-onsen":{"p":2},"nasu":{"p":2},"niigata-city":{"p":2},"nikko":{"p":4},"nyuto-onsen":{"p":3},"odawara-yugawara":{"p":2},"oga-peninsula":{"p":1},"oku-nikko-yumoto":{"p":3},"sendai-matsushima":{"p":3},"shiroishi-zao-fox":{"p":3},"tachikawa-showa-kinen":{"p":2},"takao-okutama":{"p":3},"tono":{"p":1},"tsuruoka-haguro":{"p":2},"yamagata-yamadera-ginzan":{"p":4},"yokohama":{"p":4},"yonezawa":{"p":1},"zao-juhyo":{"p":4},"akihabara-nihonbashi":{"p":4},"bunkyo-suidobashi":{"p":2},"ginza-tsukiji-toyosu":{"p":4},"kiyosumi-monzen-nakacho":{"p":2},"marunouchi-yurakucho":{"p":3},"nakano-ogikubo":{"p":2},"shibuya-harajuku":{"p":5},"shinjuku-night":{"p":5},"shopping-ikebukuro-kichijoji":{"p":3},"ueno-asakusa":{"p":5},"yanaka-nezu":{"p":3},"fuji-q-highland":{"p":4},"ghibli-park-nagoya":{"p":3},"sanrio-puroland":{"p":3},"tokyo-city-rides":{"p":2},"tokyo-disneyland":{"p":5},"tokyo-disneysea":{"p":5},"yomiuriland":{"p":2},"chichibu-shibazakura":{"p":3},"fuji-5th-station-summer":{"p":4},"hitachi-seaside-park":{"p":4},"kamakura-hydrangea-june":{"p":3},"oze-national-park":{"p":2},"tokyo-autumn-ginkgo-gardens":{"p":4},"tokyo-summer-fireworks":{"p":3},"tokyo-yokohama-winter-illumination":{"p":3},"hikone-biwako":{"p":2},"himeji-castle":{"p":4},"kobe-arima-onsen":{"p":4},"koyasan":{"p":3},"kyoto-arashiyama-kinkakuji":{"p":5},"kyoto-fushimi-uji":{"p":5},"kyoto-higashiyama-gion":{"p":5},"nara-todaiji-deer":{"p":5},"osaka-castle-umeda":{"p":5},"osaka-namba-shinsekai":{"p":5},"usj-universal-studios":{"p":5},"awaji-island-flower-fields":{"p":2},"kishiwada-danjiri-castle":{"p":2},"kyoto-autumn-tofukuji-eikando":{"p":4},"kyoto-kamogawa-gion-matsuri":{"p":4},"kyoto-kibune-kurama-kawadoko":{"p":3},"kyoto-mimuroto-ji-uji-hydrangea":{"p":3},"osaka-tenjin-nakanoshima-hikari":{"p":2},"otsu-biwako-fireworks-ishiyama":{"p":2},"amanohashidate":{"p":3},"hiroshima-miyajima":{"p":5},"ise-jingu-ise-shima":{"p":3},"kanazawa":{"p":4},"kinosaki-onsen":{"p":3},"okayama-kurashiki":{"p":3},"shirahama-wakayama":{"p":2},"away-tottori":{"p":2},"away-toyama":{"p":3},"away-matsue":{"p":2},"away-izumo":{"p":2},"away-fukui":{"p":2},"away-tsuruga":{"p":1},"away-nagoya":{"p":3},"away-takayama":{"p":4},"away-shirakawa-go":{"p":4},"away-gifu":{"p":2},"away-kumano":{"p":2},"away-nagano":{"p":3},"away-joetsu-myoko":{"p":1},"away-wakayama":{"p":2},"away-takamatsu":{"p":2},"away-hiroshima":{"p":4},"away-kansai-airport":{"p":2},"away-yoshino":{"p":2},"away-kashihara":{"p":1},"away-okayama":{"p":2},"away-kurashiki":{"p":3},"away-kinosaki":{"p":3},"away-amanohashidate":{"p":3},"away-shirahama":{"p":2},"away-kanazawa":{"p":4},"away-ise-shima":{"p":3},"away-hagi":{"p":1},"away-miyajima":{"p":4},"away-yamaguchi":{"p":1},"away-hakata":{"p":4},"away-tokyo":{"p":5},"hiraizumi-geibikei":{"p":3},"kakunodate":{"p":3},"matsushima-shiogama":{"p":3},"sendai-aoba-zuihoden":{"p":3},"sendai-food-night":{"p":3},"yamadera-yamagata":{"p":3},"hirosaki-sakura":{"p":4},"kanto-akita":{"p":3},"nebuta-aomori":{"p":3},"sendai-aoba-matsuri":{"p":2},"sendai-tanabata":{"p":3},"towada-oirase":{"p":3},"yamagata-hanagasa":{"p":2},"zao-okama-autumn":{"p":2},"away-morioka":{"p":2},"away-niigata":{"p":2},"away-nikko":{"p":4},"away-hakodate":{"p":4},"away-nyuto":{"p":3},"away-mitaka":{"p":4},"away-showa-kinen":{"p":2},"away-hachimantai":{"p":2},"away-fukushima":{"p":1},"away-tsuruoka":{"p":2},"away-tono":{"p":1},"away-oga":{"p":1},"away-hachinohe":{"p":1},"away-goshogawara":{"p":2},"away-karuizawa":{"p":4},"away-gala-yuzawa":{"p":4},"away-kusatsu":{"p":3},"away-nasu":{"p":2},"away-ashikaga-sano":{"p":3},"away-mito":{"p":2},"away-narita":{"p":3},"away-kawagoe":{"p":4},"away-kamakura":{"p":4},"away-yokohama":{"p":4},"away-takao":{"p":3},"away-kinugawa":{"p":3},"away-minakami":{"p":2},"away-odawara":{"p":2},"away-matsumoto":{"p":3},"away-akita":{"p":2},"away-aomori":{"p":2},"away-hirosaki":{"p":3},"away-kitakami":{"p":2},"away-oku-nikko":{"p":3},"away-utsunomiya":{"p":2},"away-takasaki":{"p":1},"away-ginzan-onsen":{"p":4},"away-tazawa":{"p":3},"away-aizu-wakamatsu":{"p":3},"away-shiogama":{"p":1},"away-zao":{"p":4},"away-yamagata":{"p":2},"away-ichinoseki":{"p":2},"away-hiraizumi":{"p":3},"away-boso":{"p":2},"away-atami":{"p":3},"away-ito":{"p":3},"ghibli-park":{"p":3},"gifu-nagaragawa":{"p":2},"inuyama-castle":{"p":3},"ise-jingu-toba":{"p":3},"legoland-japan":{"p":2},"magome-tsumago":{"p":3},"nagoya-castle-atsuta":{"p":3},"nagoya-sakae-osu":{"p":3},"shirakawago":{"p":4},"takayama":{"p":4},"gifu-ukai":{"p":2},"gujo-hachiman":{"p":2},"kamikochi":{"p":3},"korankei-toyota":{"p":2},"nabana-no-sato":{"p":3},"tateyama-kurobe":{"p":4},"away-kyoto":{"p":5},"away-osaka":{"p":5},"away-nara":{"p":5},"away-takaoka":{"p":1},"away-koyasan":{"p":3},"away-fushimi-uji":{"p":5},"away-hikone-biwako":{"p":2},"away-castle-umeda":{"p":4},"away-gokayama":{"p":2},"away-himeji":{"p":4},"arita-saga":{"p":2},"beppu-yufuin":{"p":4},"dazaifu":{"p":5},"huis-ten-bosch":{"p":4},"karatsu-yobuko":{"p":2},"kitakyushu-mojiko-kokura":{"p":3},"kumamoto-castle-aso":{"p":3},"momochi-nokonoshima":{"p":3},"nagasaki":{"p":4},"tenjin-ohori-castle":{"p":4},"yanagawa":{"p":3},"aso-kusasenri-summer":{"p":3},"hakata-gion-yamakasa":{"p":3},"hita-ukai-gion":{"p":1},"itoshima-beach-summer":{"p":3},"karatsu-kunchi":{"p":2},"kuju-hana-park":{"p":2},"saga-balloon-fiesta":{"p":3},"takeo-ureshino-autumn":{"p":2},"away-kagoshima":{"p":3},"away-miyazaki":{"p":2},"away-takachiho":{"p":3},"away-hitoyoshi":{"p":1},"away-yatsushiro":{"p":1},"away-kirishima":{"p":2},"away-ibusuki":{"p":2},"away-nagato":{"p":2},"away-oita":{"p":1},"away-hiroshima-miyajima":{"p":5},"away-aso":{"p":3},"away-hita":{"p":2},"away-shimonoseki":{"p":2},"away-kurume":{"p":1},"away-sakurajima":{"p":3},"away-itoshima":{"p":3},"away-uminonakamichi":{"p":2},"away-kumamoto":{"p":3},"away-beppu":{"p":3},"asahikawa-zoo-ramen":{"p":4},"furano-biei-winter":{"p":4},"hakodate":{"p":4},"jozankei-onsen":{"p":3},"lake-shikotsu-ice":{"p":3},"lake-toya":{"p":3},"noboribetsu-jigokudani":{"p":4},"otaru":{"p":5},"sapporo-food-beer-moerenuma":{"p":4},"sapporo-odori-snowfest":{"p":5},"yoichi-nikka":{"p":3},"daisetsuzan-asahidake-foliage":{"p":3},"furano-biei-summer":{"p":5},"niseko-summer-rafting":{"p":2},"sapporo-autumn-fest-hokudai":{"p":3},"sapporo-christmas-illumination":{"p":3},"sapporo-sakura-hokkaido-shrine":{"p":3},"sapporo-summer-beer-moiwa":{"p":3},"toya-fireworks-summer":{"p":3},"away-kushiro":{"p":2},"away-abashiri":{"p":3},"away-wakkanai":{"p":1},"away-obihiro":{"p":2},"away-tomamu":{"p":3},"away-shiretoko":{"p":3},"away-shiraoi":{"p":2},"away-sendai":{"p":3},"gyoda-lotus-sakitama":{"p":2},"izu-oshima":{"p":2},"kamikochi-highland":{"p":3},"misaki-jogashima":{"p":2},"mt-mitake-gorge":{"p":2},"odaiba-bay-night":{"p":4},"satte-gongendo-seasonal":{"p":2},"shimoda-hydrangea-beach":{"p":2},"shiobara-onsen-gorge":{"p":2},"tateyama-kurobe-alpine":{"p":4},"tokyo-sakura-spring":{"p":5},"tokyo-summer-matsuri":{"p":3},"fukuroda-falls-daigo-okukuji":{"p":2},"hakuba-happo-summer-highland":{"p":3},"kiyosato-yatsugatake-highland":{"p":2},"kofu-shosenkyo-fuefuki-peach-grape":{"p":2},"niijima-habushiura-beach":{"p":1},"shizuoka-kunozan-nihondaira-strawberry":{"p":3},"akame-48-falls":{"p":2},"awaji-naruto-uzushio":{"p":3},"ine-funaya-tango":{"p":3},"kobe-harborland-luminarie":{"p":4},"kyoto-kitano-tenmangu-plum":{"p":3},"kyoto-nishiki-pontocho-kawayuka":{"p":5},"kyoto-shimogamo-mitarashi":{"p":3},"miyama-kayabuki-no-sato":{"p":3},"nara-naramachi-kasuga-mantoro":{"p":4},"sasayama-botan-nabe":{"p":2},"shodoshima-olive-kankakei":{"p":3},"takashima-biwako-makino":{"p":2},"tomogashima-kada":{"p":2},"yunoyama-gozaisho-ropeway":{"p":2},"biwako-valley-hira":{"p":2},"kamikochi-matsumoto":{"p":4},"kasumi-hamasaka-crab-coast":{"p":2},"kobe-nada-sake-breweries":{"p":3},"kobe-suma-beach-sumaura":{"p":2},"kotohira-konpira-marugame":{"p":3},"kyoto-toji-aquarium-umekoji":{"p":4},"suita-expo-park-asahi-brewery":{"p":3},"takarazuka-nakayama-kiyoshikojin":{"p":2},"takeda-castle-ikuno-mine":{"p":3},"tango-kotohikihama-kumihama":{"p":1},"yamazaki-suntory-oyamazaki":{"p":3},"dorogawa-tenkawa-onsen-gorge":{"p":2},"gujo-hachiman-odori":{"p":3},"hirakata-park-pool-illumination":{"p":2},"ikuno-tsuruhashi-korea-town":{"p":3},"iya-valley-kazurabashi":{"p":3},"kaga-yamanaka-onsen-kakusenkei":{"p":2},"maizuru-red-brick-fish-market":{"p":2},"matsuyama-dogo-onsen":{"p":3},"ogoto-onsen-biwako-sakamoto":{"p":2},"onomichi-senkoji-hillside":{"p":3},"rinku-premium-outlets-izumisano":{"p":3},"toei-kyoto-studio-park":{"p":3},"gero-onsen-gassho-mura":{"p":3},"gifu-nagara-ukai-castle":{"p":2},"hiruzen-yubara-highland-onsen":{"p":2},"nachi-katsuura-onsen-falls":{"p":3},"obama-wakasa-mikata":{"p":1},"okuhida-shinhotaka-ropeway-onsen":{"p":3},"tateyama-kurobe-alpine-osaka":{"p":4},"toba-aquarium-ama-hut":{"p":2},"hagi-v8":{"p":2},"izumo-v8":{"p":3},"joetsu-myoko-v8":{"p":2},"kashihara-v8":{"p":2},"kumano-v8":{"p":3},"matsue-v8":{"p":3},"nagano-v8":{"p":3},"shirakawa-go-v8":{"p":4},"takayama-v8":{"p":4},"ako-misaki-beach-v10":{"p":2},"kushimoto-shionomisaki-v10":{"p":2},"tokushima-awa-odori-v10":{"p":2},"tomonoura-sensuijima-v10":{"p":2},"tottori-uradome-coast-v10":{"p":3},"toyooka-takeno-izushi-v10":{"p":2},"hakkoda-aomori":{"p":3},"izunuma-uchinuma":{"p":1},"jodogahama-miyako":{"p":2},"kaminoyama-onsen":{"p":1},"kesennuma-oshima":{"p":1},"minami-sanriku":{"p":1},"natori-yuriage":{"p":1},"oku-matsushima-nobiru":{"p":1},"sendai-izumi-outlet":{"p":2},"sendai-osaki-hachimangu":{"p":2},"sendai-umino-mori-aquarium":{"p":2},"takayu-onsen":{"p":2},"yokote-masuda":{"p":3},"hanamaki-onsen-rose":{"p":1},"higashine-fruit-onsen":{"p":2},"hirosaki-neputa":{"p":3},"iizaka-onsen":{"p":2},"inawashiro-tenjinhama":{"p":2},"koiwai-farm":{"p":2},"obanazawa-onsen":{"p":1},"osorezan-shimokita":{"p":2},"sendai-rakuten-park":{"p":2},"shirakami-juniko":{"p":2},"tendo-onsen-shogi":{"p":2},"togatta-onsen":{"p":2},"akayu-nanyo-ramen-onsen":{"p":2},"appi-kogen-snow":{"p":3},"hijiori-snow-onsen":{"p":2},"iwaki-hawaiians-aquamarine":{"p":3},"kamo-aquarium-yunohama":{"p":2},"onagawa-oyster-seapal":{"p":2},"tsuchiyu-onsen-snow":{"p":2},"tsunagi-onsen-yukidoro":{"p":2},"akita-v8":{"p":3},"aomori-v8":{"p":3},"atami-v8":{"p":3},"boso-v8":{"p":2},"goshogawara-v8":{"p":2},"hachinohe-v8":{"p":2},"hirosaki-v8":{"p":3},"ito-v8":{"p":2},"matsumoto-v8":{"p":4},"minakami-v8":{"p":2},"mito-v8":{"p":2},"narita-v8":{"p":3},"nasu-v8":{"p":2},"niigata-v8":{"p":3},"odawara-v8":{"p":3},"oga-v8":{"p":2},"showa-kinen-v8":{"p":3},"takao-v8":{"p":3},"takasaki-v8":{"p":2},"tono-v8":{"p":2},"gozaisho-yunoyama":{"p":2},"higashiyama-zoo":{"p":2},"himakajima":{"p":2},"horaiji-shinshiro":{"p":2},"kibune-kurama":{"p":3},"kiso-fukushima":{"p":2},"nagano-togakushi":{"p":3},"nagashima-resort":{"p":3},"nagoya-port":{"p":3},"okuhida-onsen":{"p":3},"shima-kashikojima":{"p":3},"toyokawa-inari":{"p":2},"yokkaichi-night":{"p":1},"biwako-valley":{"p":2},"hieizan-enryakuji":{"p":3},"hirayu-onsen-falls":{"p":2},"kakegawa-kachoen":{"p":2},"komagatake-ropeway":{"p":3},"kurobe-gorge":{"p":3},"kyoto-aquarium-toji":{"p":4},"kyoto-ohara":{"p":3},"matsusaka-beef":{"p":3},"osaka-kaiyukan":{"p":4},"suwa-kamisuwa":{"p":2},"usj-osaka":{"p":5},"azumino-wasabi-cool":{"p":3},"ena-gorge-cruise":{"p":1},"hirugami-starry-night":{"p":2},"kaga-yamanaka-crab-onsen":{"p":2},"kuwana-hamaguri-ishidori":{"p":2},"norikura-kogen-cool":{"p":2},"nozawa-onsen-fire":{"p":3},"yoro-falls-park":{"p":2},"gokayama-v8":{"p":3},"shirahama-v8":{"p":3},"takaoka-v8":{"p":2},"wakayama-v8":{"p":3},"atami-v9":{"p":3},"eiheiji-maruoka-v9":{"p":3},"fujinomiya-shiraito-v9":{"p":3},"handa-v9":{"p":2},"ishiyama-otsu-v9":{"p":3},"mishima-v9":{"p":2},"seki-kameyama-v9":{"p":2},"sekigahara-v9":{"p":3},"tajimi-v9":{"p":2},"yoshino-v9":{"p":3},"amanohashidate-v10":{"p":3},"irago-tahara-v10":{"p":2},"karuizawa-v10":{"p":3},"nagahama-chikubushima-v10":{"p":3},"omi-maiko-takashima-v10":{"p":2},"wakasa-takahama-v10":{"p":1},"akiyoshido":{"p":3},"amagi-asakura":{"p":2},"amakusa":{"p":3},"hakozaki-kashii":{"p":2},"hikosan":{"p":2},"hirado":{"p":2},"hiraodai":{"p":2},"kikuchi-gorge":{"p":3},"kokura-gion-daiko":{"p":2},"kurokawa-onsen":{"p":4},"raizan-sennyoji":{"p":2},"saga-castle-lotus":{"p":2},"unzen-shimabara":{"p":3},"yabakei-nakatsu":{"p":2},"futsukaichi-onsen":{"p":2},"goto-fukue":{"p":2},"gunkanjima-cruise":{"p":4},"hakata-night-lights":{"p":3},"iki-island":{"p":2},"itoshima-kaki-goya":{"p":2},"kunisaki-usa":{"p":3},"minamiaso-shirakawa":{"p":2},"nagasaki-lantern-festival":{"p":4},"nanatsugama-takashima":{"p":2},"omuta-miike-mine":{"p":2},"tsunoshima-yamaguchi":{"p":3},"chikugogawa-onsen":{"p":2},"himeji-castle-koko-en":{"p":5},"hizen-hamashuku-sake":{"p":2},"iwakuni-kintaikyo-ukai":{"p":3},"kobe-luminarie-arima":{"p":4},"kurashiki-bikan":{"p":4},"munakata-oshima":{"p":2},"saga-light-fantasy":{"p":2},"ukiha-fruit-shirakabe":{"p":2},"usuki-fugu-sekibutsu":{"p":2},"yakushima-shiratani":{"p":3},"yamaguchi-rurikoji-yuda":{"p":3},"aoshima-nichinan-overnight":{"p":2},"dogo-onsen-matsuyama-overnight":{"p":4},"himeshima-kunisaki-overnight":{"p":1},"kokonoe-yume-bridge-kuju":{"p":3},"lalaport-gundam-hakata-bay":{"p":3},"nagahama-fish-market-ramen":{"p":3},"nagayu-onsen-taketa-overnight":{"p":2},"hitoyoshi-v8":{"p":2},"ibusuki-v8":{"p":3},"miyazaki-v8":{"p":2},"nagato-v8":{"p":3},"oita-v8":{"p":2},"takachiho-v8":{"p":3},"chiran-v9":{"p":2},"hagi-v9":{"p":3},"hasami-sonogi-v9":{"p":2},"izumi-cranes-v9":{"p":2},"kitsuki-v9":{"p":2},"miyajidake-fukutsu-v9":{"p":2},"okawa-shokobashi-v9":{"p":1},"omura-isahaya-v9":{"p":1},"tagawa-iizuka-v9":{"p":1},"tsujun-yamato-v9":{"p":2},"bungo-ono-harajiri-v10":{"p":2},"genkai-jima-v10":{"p":1},"kirishima-ebino-v10":{"p":2},"suo-oshima-v10":{"p":1},"tsushima-v10":{"p":2},"akan-mashu-kussharo-teshikaga-overnight":{"p":3},"asahikawa-winter-festival-sake":{"p":3},"chitose-outlet-airport-onsen":{"p":3},"kuriyama-sake-onsen":{"p":1},"mashike-kunimare-rumoi-coast":{"p":1},"matsumae-sakura-overnight":{"p":2},"nopporo-historic-village":{"p":2},"onuma-komagatake-park":{"p":2},"otaru-asarigawa-tenguyama":{"p":4},"sapporo-nijo-susukino-night":{"p":4},"shizunai-nikappu-sakura-horses":{"p":2},"tokachidake-fukiage-onsen":{"p":2},"tsurui-cranes-kushiro-marsh-overnight":{"p":3},"utonai-lake-tomakomai":{"p":1},"chitose-salmon-aquarium-kirin":{"p":2},"erimo-misaki-seals-overnight":{"p":1},"hokuryu-sunflower-takikawa":{"p":2},"ikeda-wine-castle-tokachigawa-onsen":{"p":2},"niseko-onsen-kutchan-offseason":{"p":3},"rishiri-rebun-overnight":{"p":2},"sapporo-ekimae-indoor-day":{"p":3},"sapporo-hiraoka-plum-kiyota":{"p":1},"sapporo-jogai-ichiba-seafood":{"p":4},"sapporo-nakajima-park-hoheikan":{"p":2},"shikaribetsu-nukabira-taushubetsu-overnight":{"p":2},"yubari-shuparo-melon-lake":{"p":2},"abashiri-drift-ice-overnight":{"p":3},"eniwa-beer-factory-outlet":{"p":2},"furano-wine-cheese-ningle-winter":{"p":3},"kushiro-sl-washo-overnight":{"p":2},"makomanai-hill-of-buddha":{"p":3},"marukoma-onsen-shikotsu-nov":{"p":2},"obihiro-banei-horse-racing":{"p":2},"rausu-utoro-drift-ice-overnight":{"p":3},"sapporo-kokusai-ski-day":{"p":3},"shikabe-geyser-mori-overnight":{"p":1},"sunagawa-sorachi-sweets":{"p":1},"toyohira-hoheikyo-onsen-curry":{"p":2},"akkeshi-oyster-distillery-overnight":{"p":2},"kitami-onneyu-onsen-overnight":{"p":1},"mombetsu-garinko-icebreaker-overnight":{"p":2},"nemuro-nosappu-furen-overnight":{"p":1},"abashiri-v8":{"p":3},"hachimantai-v8":{"p":2},"kushiro-v8":{"p":2},"morioka-v8":{"p":2},"shiretoko-v8":{"p":3},"wakkanai-v8":{"p":2},"biratori-nibutani-ainu-v9":{"p":2},"haboro-teuri-puffins-v9":{"p":1},"hakodate-esan-jomon-v9":{"p":2},"iwanai-kamoenai-v9":{"p":1},"mikasa-bibai-railway-v9":{"p":1},"oshamambe-yakumo-v9":{"p":1},"sapporo-art-park-v9":{"p":2},"takinoue-shibazakura-v9":{"p":2},"tenninkyo-higashikawa-v9":{"p":2},"tokachi-millennium-forest-v9":{"p":2},"naha-kokusai-makishi":{"p":5},"shuri-castle-area":{"p":5},"naha-naminoue-senaga":{"p":3},"naha-night-izakaya":{"p":4},"churaumi-motobu":{"p":5},"kouri-yagaji-sesoko":{"p":4},"nakijin-nago-sakura":{"p":3},"cape-manzamo-onna":{"p":4},"yanbaru-hedo-kunigami":{"p":2},"american-village-chatan":{"p":3},"nakagusuku-katsuren-gusuku":{"p":3},"yomitan-zanpa-pottery":{"p":3},"okinawa-zoo-koza-music":{"p":2},"nago-pineapple-orion":{"p":3},"southern-peace-himeyuri":{"p":4},"chinen-seifa-utaki":{"p":4},"okinawa-world-gyokusendo":{"p":3},"kudaka-island":{"p":3},"kerama-zamami-tokashiki":{"p":5},"miyako-island":{"p":4},"ishigaki-taketomi":{"p":4},"kume-island":{"p":2}};
  const AP = { drive: false, apt: "", apt2: "", strat: "auto", passes: [], maxP: 2, pace: "normal", maxMin: 0, over: false, variant: "bal", key: "", built: null, opts: null, optsHub: "", more: false };
  const apAnyPass = id => { const k = HB.id + "|" + id; AP.anyc = AP.anyc || {}; if (k in AP.anyc) return AP.anyc[k]; return AP.anyc[k] = PASSCAT.some(p => p.st === "active" && PASSWIN[p.id] && (p.h || []).includes(HB.id) && passCovers(p.id, id)); };
  // long auto plans must contain the most popular reachable highlights (kept to a count that grows with trip length)
  const mustSees = (L, mo) => { if (L < 8) return []; const sc = m => (m.months && m.months[mo] && +m.months[mo].score) || 0, mins = m => (m.fromHub && m.fromHub.minutes) || (m.fromUeno && m.fromUeno.minutes) || 999, pp = m => ((POPULARITY[m.id] || {}).p) || 0;
    return Object.values(MOD).filter(m => m && m.kind === "daytrip" && !m.overnight && !(m.away && HB.id !== "tokyo") && String(m.id).indexOf("+") < 0 && pp(m) >= 4 && sc(m) >= 3 && mins(m) <= 120).sort((a, b) => pp(b) - pp(a) || sc(b) - sc(a) || mins(a) - mins(b)).slice(0, Math.round((L - 3) * 0.5)).map(m => m.id); };
  const apData = () => PlanEngine.fromPageGlobals({ MOD, PASSCAT, PASSWIN, XPASS, HUBDATA, HB, pairMin, NORTH_ORDER, EVENTS, PLANS, POPULARITY, ONLY: window.__NT_ONLY || {}, AITHEMES: window.__NT_THEMES || null });
  const apPassOpts = () => { if (!AP.opts || AP.optsHub !== HB.id) { try { AP.opts = PlanEngine.listPassOptions(HB.id, apData()).filter(p => p.coveredCount > 0); } catch (e) { AP.opts = []; } AP.optsHub = HB.id; } return AP.opts; };
  const AP_VARS = [["bal", "สมดุล", {}], ["cheap", "ประหยัดกว่า", { yenPerPoint: 2000 }], ["pop", "ยอดนิยมกว่า", { popExp: 2 }]];
  const apMust = () => S.sel.filter(id => MOD[id] && !String(id).includes("+") && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure");
  const apDays = () => Math.max(S.len || 6, Math.min(15, apMust().length + 2));
  // ---------- self-drive auto plan: client-side twin of scripts/build_car_plans.py. Legs between stops are straight-line estimates (x1.35 road factor, 50 km/h);
  // airport <-> stop legs come from data/car_geo.json (OSRM, precomputed). All money is an estimate.
  const CAR_APT = { OKA: [[26.1958, 127.6459], "Naha Airport (OKA)", "สนามบินนาฮะ (OKA)"], HND: [[35.5494, 139.7798], "Haneda Airport (HND)", "สนามบินฮาเนดะ (HND)"], NRT: [[35.7720, 140.3929], "Narita Airport (NRT)", "สนามบินนาริตะ (NRT)"], CTS: [[42.7752, 141.6923], "New Chitose Airport (CTS)", "สนามบินชิโตเสะใหม่ (CTS)"], FUK: [[33.5859, 130.4507], "Fukuoka Airport (FUK)", "สนามบินฟุกุโอกะ (FUK)"], KIX: [[34.4320, 135.2304], "Kansai Airport (KIX)", "สนามบินคันไซ (KIX)"], ITM: [[34.7855, 135.4382], "Osaka Itami Airport (ITM)", "สนามบินอิตามิ โอซาก้า (ITM)"], NGO: [[34.8584, 136.8054], "Chubu Centrair Airport (NGO)", "สนามบินชูบุ เซ็นแทรร์ (NGO)"], SDJ: [[38.1397, 140.9170], "Sendai Airport (SDJ)", "สนามบินเซนได (SDJ)"] };
  const CAR_HUBS = { okinawa: ["OKA"], tokyo: ["HND", "NRT"], sapporo: ["CTS"], fukuoka: ["FUK"], osaka: ["KIX", "ITM"], nagoya: ["NGO"], sendai: ["SDJ"] };
  const CAR_RENT = { OKA: 8580, HND: 10010, NRT: 10010, CTS: 8580, FUK: 8580, KIX: 8580, ITM: 8580, NGO: 8580, SDJ: 8580 };
  const CAR_RADIUS = { okinawa: 90, tokyo: 150, sapporo: 170, fukuoka: 150, osaka: 150, nagoya: 150, sendai: 150 };
  const CAR_SNOW = { sapporo: ["nov", "dec", "jan", "feb", "mar", "apr"], sendai: ["dec", "jan", "feb", "mar"] };
  // exclusion / seasonal / soft-restriction lists come from data/car_rules.json (shared with scripts/build_car_plans.py); tokens match whole id segments
  let CARGEO = null, CARRULES = null, CARGEO_LOADING = false;
  const carRx = l => { const t = (l || []).map(x => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")); return t.length ? new RegExp("(^|-)(" + t.join("|") + ")(-|$)") : /$^/; };
  const carGeoLoad = () => { if ((CARGEO && CARRULES) || CARGEO_LOADING) return; CARGEO_LOADING = true; Promise.all([fetch("data/car_geo.json").then(r => r.json()), fetch("data/car_rules.json").then(r => r.json())]).then(([j, ru]) => { CARGEO = j; CARRULES = { excl: carRx(ru.exclude), seasonal: carRx(ru.seasonal), snow: carRx((ru.snowOnlySapporo || []).concat(ru.sapporoAlsoExclude || [])), soft: new Set(ru.softRestrict || []) }; render(); }).catch(() => { CARGEO_LOADING = false; AP.err = tx("โหลดข้อมูลขับรถไม่ได้ ลองใหม่อีกครั้ง", "Could not load the driving data, please try again"); render(); }); };
  const carHav = (a, b) => { const p1 = a[0] * Math.PI / 180, p2 = b[0] * Math.PI / 180, dl = (b[1] - a[1]) * Math.PI / 180, dp = p2 - p1, h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
  const carEst = (a, b) => carHav(a, b) * 1.35 / 50 * 60;
  const carBuild = () => {
    if (!CARGEO || !CARRULES) { carGeoLoad(); return { err: tx("กำลังโหลดข้อมูลขับรถ รอสักครู่แล้วกดอีกครั้ง", "Loading the driving data, wait a moment and press again") }; }
    const hub = HB.id, G = CARGEO[hub] || {}, codes = CAR_HUBS[hub] || [];
    if (!codes.length || !Object.keys(G).length) return { err: tx("ฐานนี้ยังไม่มีข้อมูลแผนขับรถ", "No driving data for this base yet") };
    const code = codes.includes(AP.apt) ? AP.apt : codes[0], code2 = codes.includes(AP.apt2) && AP.apt2 !== code ? AP.apt2 : code, oneWay = code2 !== code, apt = CAR_APT[code], apt2 = CAR_APT[code2], mo = S.month, N = Math.max(4, Math.min(15, S.len || 6));
    const snow = (CAR_SNOW[hub] || []).includes(mo), maxLeg = (hub === "sapporo" ? 190 : 150) * (snow ? 0.75 : 1), lastMax = hub === "sapporo" ? 260 : 220, firstMax = hub === "tokyo" ? 150 : 120;
    const msc = (m, k) => { const v = m.months && m.months[k]; return v && typeof v === "object" ? (v.score == null ? 3 : v.score) : 3; };
    const sel = S.sel.filter(id => MOD[id] && !String(id).includes("+") && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure");
    const cand = {};
    Object.keys(G).forEach(id => { const m = MOD[id], gx = G[id]; if (!m || !gx.a[code] || !gx.a[code2]) return; const c = m.car || {};
      if (!c.ok || (c.rate !== "good" && c.rate !== "long") || m.kind !== "daytrip" || m.overnight || (c.carRestriction && !CARRULES.soft.has(id))) return;
      if (hub === "sapporo" ? CARRULES.snow.test(id) : CARRULES.excl.test(id)) return;
      if (CARRULES.seasonal.test(id) && msc(m, mo) < 4) return;
      if (hub !== "okinawa" && (c.min || 99) <= 25) return;
      cand[id] = { m, g: gx.g, air: gx.a[code][0], akm: gx.a[code][1], atoll: gx.a[code][2] || 0, air2: gx.a[code2][0], akm2: gx.a[code2][1], atoll2: gx.a[code2][2] || 0, p: ((POPULARITY[id] || {}).p) || 3, th: m.themes || [] }; });
    const must = sel.filter(id => cand[id]), skipped = sel.filter(id => !cand[id]).map(id => shortT(MOD[id]));
    if (must.length > N) return { err: tx("เลือกไว้ " + must.length + " จุด แต่แผนมีแค่ " + N + " วัน เพิ่มจำนวนวันหรือเอาบางจุดออก", "You picked " + must.length + " places but the plan has only " + N + " days: add days or remove some places") };
    const sc = k => { const c = cand[k]; return c.p * 2 + (S.themes.length ? (c.th.some(t => S.themes.includes(t)) ? 3 : -2.5) : 0) + (msc(c.m, mo) - 3); };
    const fill = thr => { const chain = must.slice(); while (chain.length < N) { let best = null;
        for (const k in cand) { if (chain.includes(k) || msc(cand[k].m, mo) < thr) continue; let v;
          if (chain.length) { const near = Math.min(...chain.map(j => carHav(cand[j].g, cand[k].g))), leg = Math.min(...chain.map(j => carEst(cand[j].g, cand[k].g))); if (near > 90 || leg > maxLeg) continue; v = sc(k) - 0.04 * leg - 0.01 * cand[k].air; }
          else { if (cand[k].air > CAR_RADIUS[hub]) continue; v = sc(k) - 0.01 * cand[k].air; }
          if (!best || v > best[0]) best = [v, k]; }
        if (!best) return null; chain.push(best[1]); } return chain; };
    let relaxed = false, chain = fill(3);
    if (!chain) { chain = fill(2); relaxed = !!chain; }
    if (!chain) return { err: tx("จุดที่ขับถึงได้ในเดือนนี้มีไม่พอสำหรับ " + N + " วัน ลองลดจำนวนวัน เปลี่ยนเดือน หรือเอาจุดที่เลือกไว้ออก", "Not enough drivable places this month for " + N + " days: reduce the days, change the month or remove some picked places") };
    const lm = (a, b) => carEst(cand[a].g, cand[b].g), okOrder = o => cand[o[0]].air <= firstMax && (o.length > 1 ? lm(o[o.length - 2], o[o.length - 1]) : 0) + cand[o[o.length - 1]].air2 <= lastMax && o.every((x, i) => i === 0 || lm(o[i - 1], x) <= maxLeg + 5);
    const tot = o => cand[o[0]].air + cand[o[o.length - 1]].air2 + o.reduce((a, x, i) => a + (i ? lm(o[i - 1], x) : 0), 0);
    let order = null;
    if (chain.length <= 8) { const perm = (a, p = []) => a.length ? a.flatMap((x, i) => perm(a.slice(0, i).concat(a.slice(i + 1)), p.concat(x))) : [p]; let b = null; perm(chain).forEach(o => { if (okOrder(o)) { const t = tot(o); if (!b || t < b[0]) b = [t, o]; } }); order = b && b[1]; }
    else { let o = [], rest = chain.slice(), cur = apt[0]; while (rest.length) { rest.sort((x, y) => carEst(cur, cand[x].g) - carEst(cur, cand[y].g)); const k = rest.shift(); o.push(k); cur = cand[k].g; }
      for (let imp = true; imp;) { imp = false; for (let i = 0; i < o.length - 1; i++) for (let j = i + 1; j < o.length; j++) { const o2 = o.slice(0, i).concat(o.slice(i, j + 1).reverse(), o.slice(j + 1)); if (tot(o2) < tot(o) - 1e-9) { o = o2; imp = true; } } } order = okOrder(o) ? o : null; }
    if (!order) return { err: tx("เรียงจุดที่เลือกให้ขับได้ในแต่ละวันไม่ได้ (บางจุดไกลกันเกินไป) ลองเอาบางจุดออก หรือเปลี่ยนสนามบิน", "Cannot order the picked places into drivable days (some are too far apart): remove a few or change the airport") };
    const legs = order.map((id, i) => { if (i === 0) return { min: cand[id].air, km: cand[id].akm, toll: cand[id].atoll }; const mm = Math.round(lm(order[i - 1], id)), km = Math.round(carHav(cand[order[i - 1]].g, cand[id].g) * 1.35); return { min: mm, km, toll: km > 30 ? Math.round(km * 0.6 * 25 / 100) * 100 : 0 }; });
    const last = order[order.length - 1], back = { min: cand[last].air2, km: cand[last].akm2, toll: cand[last].atoll2 };
    const totKm = legs.reduce((a, l) => a + l.km, 0) + back.km + 25 * N, totToll = legs.reduce((a, l) => a + l.toll, 0) + back.toll;
    const owKm = oneWay ? carHav(apt[0], apt2[0]) * 1.35 : 0, owFee = !oneWay ? 0 : owKm <= 20 ? 3300 : owKm <= 50 ? 5720 : owKm <= 100 ? 11440 : 59400, rentalPerDay = CAR_RENT[code], rentalDays = N - 1, rental = rentalPerDay * rentalDays, fuel = Math.round(totKm * 12 / 100) * 100, park = 700 * N, toll = Math.round(totToll / 100) * 100, total = rental + fuel + park + toll + owFee, pp = Math.round(total / 2 / 100) * 100, f = n => Math.round(n).toLocaleString("en-US");
    const CM = ((HUBDATA[hub] || {}).cmap) || {}; const days = [], base = [], enDays = [];
    order.forEach((id, i) => { const tx = (th, en) => [th, en]; const m = cand[id].m, l = legs[i], c = m.car || {}, prevName = i === 0 ? apt[2] : shortT(cand[order[i - 1]].m), parts = { th: [], en: [], push(x) { this.th.push(x[0]); this.en.push(x[1]); } }, tEn = x => i18nOne(x) || x;
      const nEn = x => i18nOne(shortT(x)) || shortT(x); if (i === 0) parts.push(tx("ลงเครื่องและรับรถเช่าที่ " + apt[2] + " (เผื่อเวลารับรถ ~60–90 นาที)", "Land and pick up the rental car at " + apt[1] + " (allow ~60–90 min for pickup)"));
      parts.push(tx("ขับจาก " + prevName + " ไป " + shortT(m) + " ~" + l.min + " นาที (" + l.km + " กม.)" + (l.toll ? " · ทางด่วนประมาณ ¥" + f(l.toll) + " (ถ้าใช้)" : ""), "Drive from " + (i === 0 ? apt[1] : nEn(cand[order[i - 1]].m)) + " to " + nEn(m) + " ~" + l.min + " min (" + l.km + " km)" + (l.toll ? " · toll about ¥" + f(l.toll) + " (if used)" : "")));
      if (c.parking) parts.push(tx("จอดรถ: " + c.parking, "Parking: " + tEn(c.parking))); if (c.roadNotes) parts.push(tx("ถนน: " + c.roadNotes, "Road: " + tEn(c.roadNotes))); if (c.carRestriction && CARRULES.soft.has(id)) parts.push(tx("ข้อควรระวังการขับรถ: " + c.carRestriction, "Driving caution: " + tEn(c.carRestriction)));
      if (i === order.length - 1) parts.push(tx("ขากลับ: ขับจาก " + shortT(m) + " ไปคืนรถที่ " + apt2[2] + " ~" + back.min + " นาที (" + back.km + " กม.) เติมน้ำมันให้เต็มถังก่อนคืน และคืนรถให้ทันก่อนเช็คอินอย่างน้อย 3 ชม.", "Return: drive from " + nEn(m) + " to return the car at " + apt2[1] + " ~" + back.min + " min (" + back.km + " km), refuel to full before returning and return the car at least 3 h before check-in"));
      const d = fillDay({ n: i + 1, optional: false, mod: id, passUsed: "ขับรถเช่า (ไม่ใช้ตั๋ว/Pass) — ค่ารถรวมอยู่ในงบรถเช่าของแพลน", transit: (LANG === "en" ? parts.en : parts.th).join(" · "), driveMin: l.min + (i === order.length - 1 ? back.min : 0) }, MOD);
      d._carFixed = 1; d.stops = (d.stops || []).filter(s => !CAR_TRANSIT_RX.test(thOf(s, "name") || "")).map(s => Object.assign({}, s, { time: "" })); days.push(d); enDays.push({ transit: parts.en.join(" · ") });
      const area = (CM[id] && CM[id][2]) || m.region || ""; if (!base.length || base[base.length - 1].area !== area) { if (i < order.length - 1) base.push({ area, nights: "1 คืน", why: "ใกล้จุดเที่ยววันถัดไป หาโรงแรมที่มีที่จอดรถ (ถามค่าจอดก่อนจอง)", _n: 1 }); } else if (base.length) { base[base.length - 1]._n++; base[base.length - 1].nights = base[base.length - 1]._n + " คืน"; } });
    base.forEach(b => delete b._n);
    const names = order.map(id => shortT(cand[id].m)), mn = (MONTHS.find(x => x[0] === mo) || [0, mo])[1], cnt = {}; order.forEach(id => cand[id].th.forEach(t => { cnt[t] = (cnt[t] || 0) + 1; }));
    const themes = (S.themes.length ? S.themes.slice() : Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])).filter(t => TH[t]).slice(0, 4); if (!themes.length) themes.push("nature");
    const warn = [], warnE = [], W = (th, en, front) => { if (front) { warn.unshift(th); warnE.unshift(en); } else { warn.push(th); warnE.push(en); } }, mnE = mo.charAt(0).toUpperCase() + mo.slice(1), eNm = id => i18nOne(shortT(cand[id].m)) || shortT(cand[id].m);
    W("ขับชิดซ้าย พวงมาลัยขวา ทางด่วนเก็บเงิน (เช่า ETC card ที่เคาน์เตอร์)", "Drive on the left; the steering wheel is on the right. Expressways charge tolls (rent an ETC card at the counter).");
    W("เวลาขับเป็นค่าประมาณจากแผนที่ ไม่รวมรถติด/หิมะ/ฝน เผื่อเวลาเพิ่ม 20–30%", "Drive times are map-based estimates without traffic, snow or rain: add 20–30% extra time.");
    W("ต้องมีใบขับขี่สากล (IDP แบบอนุสัญญาเจนีวา 1949) พร้อมใบขับขี่ไทยฉบับจริงและพาสปอร์ต IDP ใช้ได้ไม่เกิน 1 ปีนับจากวันออกและไม่เกิน 1 ปีนับจากวันเข้าญี่ปุ่น ขอ IDP ที่กรมการขนส่งทางบกก่อนเดินทาง", "You need an International Driving Permit (IDP, 1949 Geneva Convention format) together with your original Thai driving licence and passport. The IDP is valid for driving for at most 1 year from its issue date and at most 1 year from the day you enter Japan. Apply for it at the Department of Land Transport in Thailand before you travel.");
    W("ระยะและเวลาระหว่างจุดเที่ยวในแผนนี้คำนวณจากระยะเส้นตรงโดยประมาณ ส่วนจากสนามบินไปจุดแรกและจากจุดสุดท้ายกลับสนามบินใช้ข้อมูลเส้นทางจริง ตรวจแผนที่อีกครั้งก่อนออกเดินทาง", "Distances and times between the sights in this plan are rough straight-line estimates; the airport to the first stop and the last stop back to the airport use real route data. Check a map again before you go.");
    if (oneWay) W("รับรถและคืนรถคนละสนามบิน: ค่าคืนต่างสถานที่โดยประมาณ ¥" + f(owFee) + " รวมในงบแล้ว (ตามตารางระยะทางของ Times Car Rental) ราคาจริงขึ้นกับบริษัทและสาขา ถามก่อนจอง", "Different pick-up and return airports: an estimated one-way fee of ¥" + f(owFee) + " is included in the budget (from Times Car Rental's distance table); the real fee depends on the company and branch, ask before booking", 1);
    if (snow) W("แผนหน้าหนาว: ถนนมีหิมะและน้ำแข็ง ต้องใช้ยางสำหรับหิมะ (รถเช่าส่วนใหญ่ติดตั้งให้ ถามตอนจอง) ขับช้าลง เผื่อเวลาเพิ่ม 30–50% และเช็คสภาพถนนก่อนออกทุกวัน บางเส้นทางปิดหน้าหนาว (ควรเช็คอีกครั้ง) ถ้าไม่เคยขับบนหิมะ แนะนำใช้รถไฟหรือรถบัสแทน", "Winter plan: roads have snow and ice. Use snow tyres (most rental cars have them, ask when booking), drive slower, allow 30–50% extra time and check the road conditions every morning before leaving. Some routes close in winter (re-check). If you have never driven on snow, use trains or buses instead.", 1);
    if (relaxed || order.some(id => msc(cand[id].m, mo) < 3)) W("บางจุดในแผนนี้เหมาะกับเดือน " + mn + " ในระดับพอใช้เท่านั้น (อากาศหรือฤดูไม่เอื้อ) ดูหมายเหตุเดือนของแต่ละจุดก่อนตัดสินใจ", "Some places in this plan are only fair for " + mnE + " (weather or season is not ideal): check each place's month notes before you decide.", 1);
    if (skipped.length) W("ข้ามจุดที่เลือกไว้เพราะไม่เหมาะกับการขับเอง: " + skipped.join(", "), "Skipped picked places that are not suitable for self-drive: " + sel.filter(id => !cand[id]).map(id => i18nOne(shortT(MOD[id])) || shortT(MOD[id])).join(", "), 1);
    if ((S.len || 6) < 4) W("แผนขับรถเริ่มที่ 4 วัน จึงจัดให้เป็น 4 วัน", "Self-drive plans start at 4 days, so this plan uses 4 days", 1);
    const mkTag = tx => tx((oneWay ? "แผนขับรถ " + N + " วัน รับรถที่ " + apt[2] + " คืนรถที่ " + apt2[2] + " (คืนต่างสนามบิน รวมค่าธรรมเนียมโดยประมาณแล้ว)" : "แผนขับรถ " + N + " วัน รับรถและคืนรถที่ " + apt[2]) + " · ขับรวมราว " + totKm + " กม. · ค่ารถทั้งหมดประมาณ ¥" + f(total) + " (แบ่ง 2 คน ~¥" + f(pp) + " ต่อคน ค่าประมาณ ควรเช็คอีกครั้ง)",
        (oneWay ? N + "-day driving plan: pick up at " + apt[1] + ", return at " + apt2[1] + " (different airports, estimated fee included)" : N + "-day driving plan: pick up and return the car at " + apt[1]) + " · about " + totKm + " km · total car cost about ¥" + f(total) + " (split by 2 ~¥" + f(pp) + " each, estimate: please re-check)");
    const planEn = { title: "Self-drive " + N + " days · built from your picks: " + order.slice(0, 3).map(eNm).join(" · ") + (order.length > 3 ? " · etc." : ""), tagline: mkTag((th, en) => en), bestSeason: "Month: " + mnE, who: "For people who can drive and want to see places outside the big city over several days; pick up the car at the airport and return it at the same place, with no downtown driving.", warnings: warnE, days: enDays };
    const plan = { id: "auto-plan", mode: "car", hub, car: true, gen: false, carAuto: true, nDays: N, title: "ขับรถ " + N + " วัน · จัดให้ตามที่เลือก: " + names.slice(0, 3).join(" · ") + (names.length > 3 ? " · ฯลฯ" : ""),
      tagline: mkTag(tx),
      who: "เหมาะกับผู้ที่ขับรถเป็นและอยากเที่ยวนอกเมืองใหญ่ต่อเนื่องหลายวัน รับรถที่สนามบินและคืนที่เดิม ไม่ต้องขับในใจกลางเมือง", base, passes: [], xpass: [],
      transportBudget: { adultJPY: pp, note: "ค่ารถเช่า " + rentalDays + " วัน (24 ชม.) ~¥" + f(rental) + " + น้ำมัน ~¥" + f(fuel) + " + ทางด่วน ~¥" + f(toll) + " (ถ้าใช้ทุกช่วง) + ที่จอด ~¥" + f(park) + " รวม ~¥" + f(total) + " แบ่งจ่าย 2 คน ต่อคน ~¥" + f(pp) + " ค่าประมาณ ไม่รวมประกัน NOC/ที่พัก (ควรเช็คอีกครั้ง)" },
      bestSeason: "เดือน " + mn, warnings: warn, sources: [], themes, months: [mo],
      carPlan: { airport: code, airportName: apt[1], airportTh: apt[2], airportBack: code2, airportBackTh: apt2[2], airportBackName: apt2[1], oneWay, oneWayFee: owFee, pickupDay: 1, returnDay: N, rentalDays, km: totKm, rental, rentalPerDay, rentalVerified: true, rentalNational: code !== "HND" && code !== "NRT", fuel, toll, parking: park, total, perPerson2: pp, style: "auto", days: order.map((id, i) => ({ mod: id, min: legs[i].min, km: legs[i].km, toll: legs[i].toll })), back: { min: back.min, km: back.km } }, days, en: planEn };
    return { plan, err: "" };
  };
  const apStore = plan => { const i = PLANS.findIndex(x => x.id === "auto-plan"); if (i >= 0) PLANS[i] = plan; else PLANS.push(plan); };
  const apBuild = () => {
    if (AP.drive) { const r = carBuild(); AP.built = r; AP.key = ""; if (r.plan) apStore(r.plan); return r; }
    const v = AP_VARS.find(x => x[0] === (AP.variant || "bal")) || AP_VARS[0];
    const o = Object.assign({ hub: HB.id, month: S.month, days: apDays(), themes: S.themes.slice(), mustInclude: S.sel.filter(id => MOD[id] && !String(id).includes("+") && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure"), passStrategy: AP.strat, passes: AP.passes.slice(), maxPasses: AP.strat === "none" ? 0 : AP.maxP, pace: AP.pace, maxOneWayMin: AP.maxMin || undefined, allowOvernight: AP.over }, v[2]);
    const key = JSON.stringify([o, PLANS.length]);
    if (AP.key === key) return AP.built;
    let built = { err: "" };
    if (AP.strat === "select" && !AP.passes.length) built.err = "เลือก Pass อย่างน้อย 1 ใบ หรือเปลี่ยนเป็น “ให้ระบบเลือก”";
    else { try { const r = PlanEngine.generate(o, apData()); if (r && r.ok) { if (apDays() > (S.len || 6)) r.warnings = [`เลือกไว้ ${apMust().length} เมือง ต้องใช้อย่างน้อย ${apDays()} วัน (รวมวันมาถึงและวันกลับ) ระบบจึงขยายจาก ${S.len || 6} วันเป็น ${apDays()} วัน`].concat(r.warnings || []); built = { r, plan: apToPlan(r) }; } else built.err = (r && (r.error || (r.errors || []).join(" / "))) || "จัดแพลนไม่ได้ ลองเปลี่ยนเงื่อนไข"; } catch (e) { built.err = "จัดแพลนไม่ได้: " + (e && e.message || e); } }
    AP.key = key; AP.built = built;
    if (built.plan) { apStore(built.plan); }
    return built;
  };
  const apToPlan = r => {
    const mn = MONTHS.find(m => m[0] === r.month)[1], y = n => "¥" + Math.round(n).toLocaleString(), ref = PLANS.find(x => x.id !== "auto-plan" && x.base && x.base.length) || {};
    const days = r.days.map(d => { const o = { n: d.n, optional: false, mod: d.mod }; fillDay(o, MOD); o.passUsed = d.passId ? ((r.passes.find(p => p.id === d.passId) || {}).name || "Pass") + (d.covered ? " (ใช้คุ้ม)" : " (อยู่ในช่วงพาส)") : "ไม่ใช้พาส: ตั๋วเดี่ยว / IC card"; if ((d.why || []).length) { o.whyFull = d.why.join(" · "); o.season = seasonShort(d.why, d.mod, r.month); } return o; });
    const cnt = {}; r.days.forEach(d => ((MOD[d.mod] || {}).themes || []).forEach(t => { cnt[t] = (cnt[t] || 0) + 1; }));
    const themes = (S.themes.length ? S.themes.slice() : Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])).filter(t => TH[t]).slice(0, 4); if (!themes.length) themes.push("culture");
    return { id: "auto-plan", mode: "auto", hub: HB.id, auto: true, title: `${(() => { const ids = [...new Set(r.days.map(d => d.mod).filter(m => m && MOD[m] && MOD[m].kind !== "arrival" && MOD[m].kind !== "departure"))], pp = id => ((POPULARITY[id] || {}).p) || 0, top = ids.slice().sort((x, y) => pp(y) - pp(x)).slice(0, 3).map(id => shortT(MOD[id]).split(/[:：(（]/)[0].trim()); const lab = S.themes.filter(t => TH[t]).slice(0, 2).map(t => TH[t]).join(" + ") + (S.themes.filter(t => TH[t]).length > 2 ? " +" + (S.themes.filter(t => TH[t]).length - 2) : "") || "เที่ยวครบรส"; return lab + " " + r.totalDays + " วัน (" + mn + "): " + top.join(" · "); })()}${r.passes.length ? " · " + r.passes.map(p => p.name).join(" + ") : ""}`, tagline: r.summary || "", who: "ระบบจัดจากเดือน แนวที่ชอบ และจำนวนวันที่เลือก โดยเลือกเมืองที่เหมาะกับเดือนนั้นและช่วงวันที่ใช้ Pass ให้คุ้ม ปรับเงื่อนไขเพิ่มได้ในกล่องแผนอัตโนมัติ",
      base: ref.base || [{ area: HB.name, nights: "ทุกคืน", why: "ฐานที่เลือก", hotelTip: "ห้องกลุ่ม: แยกจองหลายห้องใกล้กัน ขอยกเลิกฟรี" }],
      passes: r.passes.map(p => ({ name: p.name + " " + p.days + tx(" วัน", " days"), days: "D" + p.startDay + "–D" + p.endDay, adult: p.price, child: 0, note: (p.arithmetic || "") + "" })).concat([{ name: "Suica / PASMO / ICOCA", days: "ทุกวัน", adult: 0, child: 0, note: "ใช้กับรถไฟ/รถเมล์ส่วนที่นอกพาส" }]),
      xpass: r.passes.map(p => p.id), transportBudget: { adultJPY: Math.round(r.cost.withPasses), note: r.passes.length ? `ตั๋วเดี่ยวทั้งหมด ${y(r.cost.payPerRide)} → ใช้พาสแล้ว ${y(r.cost.withPasses)} (${r.cost.saving >= 0 ? "ประหยัด " + y(r.cost.saving) : "แพงกว่าตั๋วเดี่ยว " + y(-r.cost.saving)}) ราคาเดินทางต่อวันเป็นค่าประมาณ (ควรเช็คอีกครั้ง)` : `ตั๋วเดี่ยวทั้งหมด ${y(r.cost.payPerRide)} ราคาเดินทางต่อวันเป็นค่าประมาณ (ควรเช็คอีกครั้ง)` },
      bestSeason: `${mn}: คะแนนเดือนเฉลี่ย ${r.stats && r.stats.meanMonthScore ? r.stats.meanMonthScore.toFixed(2) : "-"}/5`, warnings: (r.warnings || []).slice(), sources: [], themes, months: [r.month], nDays: r.totalDays, days };
  };
  const apSteps = adv => { // adv: only the advanced settings (passes, pace, distance / car pick-up), shown folded on the build-your-own page
    const chip = (act, v, label, on) => `<button class="chip" aria-pressed="${on}" data-act="${act}" data-v="${esc(v)}">${label}</button>`;
    const strat = [["auto", "ให้ระบบเลือก Pass ที่คุ้มสุด"], ["select", "เลือก Pass เอง"], ["none", "ไม่ใช้ Pass (ตั๋วเดี่ยว)"]].map(([v, l]) => chip("apset", "strat:" + v, l, AP.strat === v)).join("");
    let selHtml = "";
    if (AP.strat === "select") { const all = apPassOpts(), show = AP.more ? all : all.slice(0, 12);
      selHtml = `<div class="chips" style="margin-top:8px">${show.map(p => chip("appass", p.id, E(p.name) + " · " + p.variants.map(x => x.days + " วัน ¥" + x.price.toLocaleString()).join(" / ") + " · " + p.coveredCount + " เมือง", AP.passes.includes(p.id))).join("")}${all.length > 12 ? `<button class="chip" data-act="apset" data-v="more:${AP.more ? 0 : 1}">${AP.more ? "ย่อรายการ" : "ดูเพิ่มอีก " + (all.length - 12)}</button>` : ""}</div>`; }
    const maxP = AP.strat === "none" ? "" : `<div class="chips" style="margin-top:8px"><span class="sub" style="margin:0 6px 0 2px;align-self:center">ใช้ได้ไม่เกิน</span>${[1, 2, 3].map(n => chip("apset", "maxP:" + n, n + " ใบ", AP.maxP === n)).join("")}</div>`;
    const passNote = AP.strat === "select" ? (AP.passes.length ? "รายการเมืองด้านล่างแสดงเฉพาะเมืองที่ Pass ที่เลือกครอบคลุม และแผนอัตโนมัติจะใช้ Pass เหล่านี้" : "เลือก Pass อย่างน้อย 1 ใบ รายการเมืองจะกรองตามที่ Pass ครอบคลุม") : AP.strat === "none" ? "รายการเมืองด้านล่างแสดงเฉพาะเมืองที่ไม่ต้องใช้ Pass และแผนอัตโนมัติจะไม่ใช้ Pass" : "ให้ระบบเลือก Pass ที่คุ้มที่สุดตามเมืองที่แผนเลือก (รายการเมืองแสดงทั้งหมด)";
    const pace = [["relaxed", "ผ่อนคลาย (มีวันพักเมือง)"], ["normal", "ปกติ"], ["packed", "แน่น (ไล่เมืองให้มากสุด)"]].map(([v, l]) => chip("apset", "pace:" + v, l, AP.pace === v)).join("");
    const mm = [[0, "ให้ระบบเลือก"], [90, "ไม่เกิน 90 นาที"], [120, "ไม่เกิน 2 ชม."], [180, "ไม่เกิน 3 ชม."], [240, "ไม่เกิน 4 ชม."]].map(([v, l]) => chip("apset", "maxMin:" + v, l, AP.maxMin === v)).join("");
    const nsel = S.sel.filter(id => MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure").length;
    const modeStep = `<div class="step"><span class="label"><i>3</i>${tx("วิธีเดินทาง", "How you travel")}</span><div class="chips">${chip("apset", "mode:pt", tx("ขนส่งสาธารณะ / Pass", "Public transport / passes"), !AP.drive)}${(CAR_HUBS[HB.id] || []).length ? chip("apset", "mode:car", "🚗 " + tx("ขับรถเช่า", "Rental car"), AP.drive) : ""}</div></div>`;
    if (AP.drive) { const cs = CAR_HUBS[HB.id] || [], cura = cs.includes(AP.apt) ? AP.apt : cs[0], ns = S.sel.filter(id => MOD[id] && MOD[id].kind !== "arrival" && MOD[id].kind !== "departure").length;
      if (adv) return cs.length > 1 ? `<div class="step"><span class="label">${tx("รับ-คืนรถที่", "Pick up / return at")}</span><div class="chips">${cs.map(c => chip("apset", "apt:" + c, E(tx(CAR_APT[c][2], CAR_APT[c][1])), cura === c)).join("")}</div></div><div class="step"><span class="label">${tx("คืนรถที่", "Return the car at")}</span><div class="chips">${chip("apset", "apt2:", tx("สนามบินเดิม (ไม่มีค่าคืนต่างสาขา)", "Same airport (no one-way fee)"), !(AP.apt2 && AP.apt2 !== cura))}${cs.filter(c => c !== cura).map(c => chip("apset", "apt2:" + c, E(tx(CAR_APT[c][2], CAR_APT[c][1])) + " · " + tx("มีค่าคืนต่างสถานที่", "one-way fee"), AP.apt2 === c)).join("")}</div></div>` : `<p class="sub" style="margin:0">${tx("แผนขับรถไม่มีตั้งค่าเพิ่มเติม", "No extra settings for self-drive plans")}</p>`;
      return modeStep + `<div class="step"><span class="label"><i>4</i>${tx("จำนวนวันทั้งทริป (วันที่ 1 รับรถ วันสุดท้ายคืนรถ)", "Trip length (pick up the car on day 1, return it on the last day)")}</span><div class="chips">${lenCtl()}</div>${(S.len || 6) < 4 ? `<p class="sub" style="margin:6px 0 0">${tx("แผนขับรถเริ่มที่ 4 วัน ระบบจะจัดเป็น 4 วัน", "Self-drive plans start at 4 days: the builder will use 4 days")}</p>` : ""}</div>${cs.length > 1 ? `<div class="step"><span class="label"><i>5</i>${tx("รับ-คืนรถที่", "Pick up / return at")}</span><div class="chips">${cs.map(c => chip("apset", "apt:" + c, E(tx(CAR_APT[c][2], CAR_APT[c][1])), cura === c)).join("")}</div></div><div class="step"><span class="label"><i>6</i>${tx("คืนรถที่", "Return the car at")}</span><div class="chips">${chip("apset", "apt2:", tx("สนามบินเดิม (ไม่มีค่าคืนต่างสาขา)", "Same airport (no one-way fee)"), !(AP.apt2 && AP.apt2 !== cura))}${cs.filter(c => c !== cura).map(c => chip("apset", "apt2:" + c, E(tx(CAR_APT[c][2], CAR_APT[c][1])) + " · " + tx("มีค่าคืนต่างสถานที่", "one-way fee"), AP.apt2 === c)).join("")}</div></div>` : ""}
        <div class="actions"><button class="btn pri" data-act="apgo">${tx("จัดแพลนขับรถอัตโนมัติ", "Build a self-drive plan")}</button></div>
        <p class="sub" style="margin:8px 0 0">${tx("ระบบเลือกจุดที่ขับถึงได้ตามเดือน แนวที่ชอบ และจำนวนวัน" + (ns ? " และใส่ " + ns + " จุดที่เลือกไว้ให้ (จุดที่ไม่เหมาะกับการขับเองจะถูกข้าม)" : " ถ้าเลือกจุดไว้ด้านล่างจะถูกใส่ในแผนให้"), "Picks drivable places for the month, your interests and the trip length" + (ns ? ", and includes your " + ns + " picked places (places unsuitable for driving are skipped)" : "; places you pick below are included")) + " · " + tx("เวลาขับระหว่างจุดเป็นค่าประมาณ", "drive times between stops are estimates")}</p>${AP.err ? `<p class="ap-warn">${E(AP.err)}</p>` : ""}`; }
    if (adv) return `<div class="step"><span class="label">Pass</span><div class="chips">${strat}</div>${selHtml}${maxP}<p class="sub" style="margin:8px 0 0">${passNote}</p></div>
        <div class="step"><span class="label">${tx("จังหวะการเที่ยว และเดินทางไกลสุดต่อเที่ยว", "Pace and longest one-way trip")}</span><div class="chips">${pace}</div><div class="chips" style="margin-top:8px">${mm}${chip("apset", "over:" + (AP.over ? 0 : 1), "รวมเมืองไกลที่ต้องค้างคืน", AP.over)}</div></div>`;
    return modeStep + `<div class="step"><span class="label"><i>4</i>จำนวนวันทั้งทริป (รวมวันมาถึงและวันกลับ)</span><div class="chips">${lenCtl()}</div></div>
        <div class="step"><span class="label"><i>5</i>Pass</span><div class="chips">${strat}</div>${selHtml}${maxP}<p class="sub" style="margin:8px 0 0">${passNote}</p></div>
        <div class="step"><span class="label"><i>6</i>จังหวะการเที่ยว และเดินทางไกลสุดต่อเที่ยว</span><div class="chips">${pace}</div><div class="chips" style="margin-top:8px">${mm}${chip("apset", "over:" + (AP.over ? 0 : 1), "รวมเมืองไกลที่ต้องค้างคืน", AP.over)}</div></div>
        <div class="actions"><button class="btn pri" data-act="apgo">จัดแพลนอัตโนมัติ</button></div>
        <p class="sub" style="margin:8px 0 0">แผนอัตโนมัติใช้ทุกตัวเลือกด้านบน (เดือน แนวที่ชอบ จำนวนวัน Pass จังหวะ)${nsel ? ` และใส่ ${nsel} เมืองที่เลือกไว้ในแผนให้` : " และถ้าเลือกเมืองไว้ด้านล่างจะถูกใส่ในแผนให้"} แล้วเปิดเป็นหน้าแผนแบบเดียวกับแผนสำเร็จรูป</p>${AP.err ? `<p class="ap-warn">${E(AP.err)}</p>` : ""}`;
  };
  const apBanner = () => sec(`${ic("route", "sm")} แผนอัตโนมัติ`, "จัดจากเงื่อนไขที่คุณเลือก", `<p class="sub" style="margin:0">ระบบเลือกเมืองและช่วงวันที่ใช้ Pass จากเดือน แนวที่ชอบ และจำนวนวัน ปรับเงื่อนไขแล้วจัดใหม่ได้</p><div class="actions" style="margin-top:10px"><button class="btn" data-act="tab" data-tab="lib">แก้เงื่อนไขแผนอัตโนมัติ</button></div>`, 1, "ap");
  function planBudgetCard(p, days) {
    const { base, air, extra, inc, trans } = planTrans(p, days);
    const passes = p.car ? tx("ค่ารถเช่า+น้ำมัน+ทางด่วน+ที่จอด (แบ่ง 2 คน)", "Rental car + fuel + tolls + parking (split by 2)") : p.mode === "city" || !(p.passes || []).length ? tx("ค่ารถตามแพลน (ตั๋วเดี่ยว/", "Transport per plan (single tickets / ") + HB.ic + ")" : (p.passes[0].name || "").replace(/\s*\(.*$/, "") + tx(" + ตั๋วเดี่ยวส่วนที่เหลือ", " + single tickets for the rest");
    const fa = planFoodAct(days);
    return budgetCard({ n: days.length, trans, food: fa.food, act: fa.act, foodNote: `เฉลี่ย ~${yen(Math.round(fa.food / days.length))}/วัน จากราคาร้านและเมนูที่แนะนำในแพลน (${fa.foodDays} จาก ${days.length} วันมีข้อมูลร้าน ที่เหลือใช้ ¥3,500)`, actNote: fa.paid ? `รวมค่าเข้า/ตั๋วลิฟต์ที่ระบุใน ${fa.paid} จุดของแพลน ไม่รวมค่ารถและของกิน` : "แพลนนี้เข้าฟรีเป็นส่วนใหญ่", sub: `${passes} ${yen(base)}${extra ? tx(" + วันเสริม ~", " + extra days ~") + yen(extra) : ""} ${p.car ? "" : inc ? tx(" (รวมรถสนามบินแล้ว)", " (airport trains included)") : air ? tx(` + รถสนามบินไป-กลับ ~${yen(air)}`, ` + airport train both ways ~${yen(air)}`) : ""}${tx(" — ค่าประมาณ", " (estimate)")}${p.sakura ? "" : tx(" ไม่รวมรถบัสท้องถิ่น/ค่าเข้า", ", local buses and entry fees not included")}` });
  }
  function budgetCard(o) {
    const n = o ? o.n : TRIP.days.length, nights = Math.max(0, n - 1), r = o ? null : tripCalc(), rate = rateNow();
    const cs = r ? r.cheap || { set: r.best, total: r.total } : { set: [], total: 0 }, transJPY = o ? o.trans : r ? cs.total : 0;
    const foodJ = o && o.food != null ? o.food : S.food * n, actJ = o && o.act != null ? o.act : S.act;
    const other = (transJPY + foodJ + actJ) * rate;
    const av = pxAvg(), fl = av.flight, ho = av.hotelNight / 2 * nights, tot = fl + ho + other;
    const chipRow = (key, vals, fmt, label) => `<div class="step" style="margin-top:8px"><span class="label">${label}</span><div class="chips">${vals.map(v => `<button class="chip" aria-pressed="${S[key] === v}" data-act="bset" data-k="${key}" data-v="${v}">${fmt(v)}</button>`).join("")}</div></div>`;
    return sec(`${ic("coin", "sm")} ${tx("สรุปงบต่อคน", "Budget per person")}`, tx(`${n} วัน · ${nights} คืน`, `${n} days · ${nights} nights`),
      `<ul class="xl"><li><b>${tx("ตั๋วเครื่องบิน BKK ⇄ ", "Flights BKK ⇄ ")}${HB.id === "tokyo" ? "Tokyo" : HB.airName}</b><span class="price">${thb(fl)}</span><p class="sub">${av.ym ? tx(`ไป-กลับ ถูกสุดของ ${ymLab(av.ym)} (ข้อมูล ${esc(av.asOf)}) ไม่ใช่ราคาตอนจอง`, `Cheapest return fare in ${ymLab(av.ym)} (data ${esc(av.asOf)}), not the booking price`) : tx(`ค่าประมาณ (${esc(av.asOf)}) ตรวจราคาจริงก่อนจอง`, `Estimate (${esc(av.asOf)}); check the real price before booking`)}</p></li>
        <li><b>${HB.id === "tokyo" ? tx("โรงแรมใกล้ Ueno", "Hotel near Ueno") : tx("โรงแรมย่าน ", "Hotel in ") + HB.short}${tx(" (2 คนต่อห้อง)", " (2 people per room)")}</b><span class="price">${thb(ho)}</span><p class="sub">${tx(`${nights} คืน × ${thb(av.hotelNight)}/ห้อง/คืน`, `${nights} ${nights === 1 ? "night" : "nights"} × ${thb(av.hotelNight)}/room/night`)} ${av.hym ? tx(`(ราคากลางของ ${ymLab(av.hym)} · ข้อมูล ${esc(av.hAsOf)})`, `(median for ${ymLab(av.hym)} · data ${esc(av.hAsOf)})`) : tx(`(ค่าประมาณ ${esc(av.hAsOf)})`, `(estimate, ${esc(av.hAsOf)})`)}</p></li>
        <li><b>${tx("เดินทางในญี่ปุ่น", "Getting around Japan")}</b><span class="price" data-nofx>${yen(Math.round(transJPY))} ≈ ${thb(transJPY * rate)}</span><p class="sub">${o ? E(o.sub) : cs.set.length ? tx("ใช้ตั๋วที่ถูกสุด: ", "Cheapest tickets: ") + cs.set.map(calcName).join(" + ") : tx("ตั๋วเดี่ยวทั้งทริป", "Single tickets for the whole trip")}</p></li>
        <li><b>${tx("อาหาร", "Food")}</b><span class="price" data-nofx>${yen(Math.round(foodJ))} ≈ ${thb(foodJ * rate)}</span><p class="sub">${o && o.foodNote ? E(o.foodNote) : tx(yen(S.food) + " ต่อวัน × " + n + " วัน", yen(S.food) + " per day × " + n + " days")}</p></li>
        <li><b>${tx("ค่าเข้า/กิจกรรมอื่นๆ", "Entry fees / other activities")}</b><span class="price" data-nofx>${yen(Math.round(actJ))} ≈ ${thb(actJ * rate)}</span>${o && o.actNote ? `<p class="sub">${E(o.actNote)}</p>` : ""}</li>
        <li><b>${tx("รวมต่อคน (ประมาณ)", "Total per person (estimate)")}</b><span class="price" style="font-size:16px">${thb(tot)}</span><p class="sub">${tx("ทั้งกลุ่ม " + S.people + " คน ≈ ", "Whole group of " + S.people + " ≈ ") + thb(tot * S.people)}</p></li></ul>
       ${chipRow("rate", [0, 0.2, 0.22, 0.24], v => v ? "¥1 = ฿" + v : (FX ? tx("เรทล่าสุด ฿" + FX.r.toFixed(3) + (FX.d ? " (" + FX.d + ")" : ""), "latest rate ฿" + FX.r.toFixed(3) + (FX.d ? " (" + FX.d + ")" : "")) : "¥1 = ฿0.21"), tx("อัตราแลกเปลี่ยน (ใช้ทั้งหน้าเว็บ)", "Exchange rate (used on every page)"))}${o ? "" : chipRow("food", [2500, 3500, 5000], v => yen(v) + "/วัน", "อาหารต่อวัน") + chipRow("act", [0, 6000, 12000], v => v ? yen(v) : "ไม่มี", "ค่าเข้า/กิจกรรม")}
       ${affRow("เช็กราคาจริงก่อนจอง", [affA("flights", HB.short, "ตั๋วเครื่องบิน"), affA("booking", HB.short + " hotel", "โรงแรม Booking.com")])}${affNote()}
       <p class="mp-note">ตัวเลขทั้งหมดเป็นค่าประมาณเพื่อวางงบ ราคาตั๋วบิน/โรงแรมเปลี่ยนทุกวัน ไม่รวมของฝาก ช้อปปิ้ง และประกัน อัตราแลกเปลี่ยนปรับเองได้</p>`, 3);
  }

  // ---------- festivals and events (static list, data/events.json and each hub's events)
  const EVENTS = (HB.id === "tokyo" ? JSON.parse(document.getElementById("events").textContent) : []).concat(((HUBDATA[HB.id] || {}).events) || []).filter(e => MOD[e.city]);
  const evOk = e => !!((e.confirmed2027 || e.yr) && e.dates2027); // yr: the official page says the event keeps the same dates (or the same rule) every year
  const evLabel = e => { if (evOk(e)) return (/20\d\d/.test(e.dates2027) ? "" : tx("ปี 2027: ", "2027: ")) + e.dates2027 + (e.confirmed2027 ? "" : tx(" · จัดตามกำหนดเดิมทุกปี", " · same dates or rule every year")); return (e.datesTypical || "ยังไม่ทราบวัน") + " · รอประกาศปี 2027"; };
  const evFor = (ids, mo) => { const L = [].concat(ids).filter(Boolean).flatMap(x => String(x).split("+")); return EVENTS.filter(e => L.includes(e.city) && (!mo || (e.months || []).includes(mo))); };
  const evItem = e => `<li><b>${E(e.th || e.name)}</b><span class="sub">${E(e.name)}${e.jp ? " · " + esc(e.jp) : ""}</span><p>${E(evLabel(e))}${e.time ? " · " + E(e.time) : ""}${e.cost ? " · " + E(e.cost) : ""}</p>${e.tip ? `<p class="sub">${E(e.tip)}</p>` : ""}</li>`;
  const eventsSec = id => { const L = id ? evFor(id, S.month) : []; return L.length ? sec(`${ic("check", "sm")} งานและเทศกาลช่วง ${MTH[S.month]}`, "ตรวจวันที่ก่อนไปทุกครั้ง", `<ul class="xl">${L.map(evItem).join("")}</ul>`, 6) : ""; };
  const evRanges = e => e.r || []; // calendar days as numbers, written by scripts/event_days.mjs (the texts are translated, so they cannot be read here)
  const DOW = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"], MD = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  function calIndex() {
    const idx = MONTHS.map(() => ({})), loose = MONTHS.map(() => []);
    EVENTS.filter(e => MOD[e.city]).forEach(e => { const R = evRanges(e), placed = MONTHS.map(() => false);
      R.forEach(([m1, d1, m2, d2]) => { for (let m = m1; m <= m2; m++) { const f = m === m1 ? d1 : 1, l = m === m2 ? d2 : MD[m]; for (let d = f; d <= Math.min(l, MD[m]); d++) { { const L = (idx[m][d] = idx[m][d] || []); if (!L.includes(e)) L.push(e); } placed[m] = true; } } });
      (e.months || []).forEach(mo => { const mi = MONTHS.findIndex(x => x[0] === mo); if (mi >= 0 && !placed[mi]) loose[mi].push(e); }); });
    return { idx, loose };
  }
  const eventsCalendar = () => {
    const { idx, loose } = calIndex(), mi = S.cm == null ? Math.max(0, MONTHS.findIndex(x => x[0] === S.month)) : S.cm, first = new Date(2027, mi, 1).getDay();
    const cells = []; for (let i = 0; i < first; i++) cells.push(`<span class="cd e"></span>`);
    for (let d = 1; d <= MD[mi]; d++) { const L = idx[mi][d] || [], conf = L.some(evOk);
      cells.push(`<button class="cd ${L.length ? "has" : ""} ${S.cday === d ? "sel" : ""}" data-act="cday" data-v="${d}" ${L.length ? "" : "disabled"} aria-label="${d} ${MONTHS[mi][1]} ${L.length} งาน"><b>${d}</b>${L.length ? `<i class="${conf ? "c" : ""}">${L.length}</i>` : ""}</button>`); }
    const day = S.cday && idx[mi][S.cday] ? idx[mi][S.cday] : null;
    const evl = L => `<ul class="xl">${L.map(e => evItem(e).replace("</b>", "</b> <span class=\"tag\">" + E(shortT(MOD[e.city])) + "</span>")).join("")}</ul>`;
    return sec(`${ic("check", "sm")} ปฏิทินงานและเทศกาล`, "แตะวันที่ที่มีเลขเพื่อดูงาน", `<div class="chips">${MONTHS.map(([v, l], i) => `<button class="chip" aria-pressed="${mi === i}" data-act="cmon" data-v="${i}">${l} 2027</button>`).join("")}</div>
      <div class="cal" role="grid">${DOW.map(x => `<span class="ch">${x}</span>`).join("")}${cells.join("")}</div>
      <p class="sub" style="margin:8px 0 0">${E(tx("เลขสีเข้ม = มีงานที่ประกาศวันปี 2027 แล้ว หรือหน้าทางการระบุว่าจัดตามกำหนดเดิมทุกปี เลขสีอ่อน = ใช้วันของปีก่อนหรือช่วงปกติ เช็คหน้าทางการก่อนไปทุกครั้ง", "Dark number = at least one event with 2027 dates announced, or whose official page says it keeps the same dates or rule every year; light number = last year's or usual dates. Check the official page before you go."))}</p>
      ${day ? `<div class="cal-d"><h3>${S.cday} ${MONTHS[mi][1]}</h3>${evl(day)}</div>` : `<p class="empty" style="margin:12px 0 0">แตะวันที่ที่มีเลข เพื่อดูงานของวันนั้น</p>`}
      ${loose[mi].length ? `<details class="more" style="margin-top:12px"><summary>${ic("chev", "sm")}งานที่ยังไม่ระบุวัน / ทั้งเดือน (${loose[mi].length})</summary><div class="more-body">${evl(loose[mi])}</div></details>` : ""}`, 5);
  };

  // ---------- warnings relevant to this plan and the selected month
  const TH_MON = { "ม.ค.": 1, "ก.พ.": 2, "มี.ค.": 3, "เม.ย.": 4, "พ.ค.": 5, "มิ.ย.": 6, "ก.ค.": 7, "ส.ค.": 8, "ก.ย.": 9, "ต.ค.": 10, "พ.ย.": 11, "ธ.ค.": 12 };
  const MONNUM = { jan: 1, feb: 2, mar: 3, apr: 4 };
  const MON_TH3 = { Jan: "ม.ค.", Feb: "ก.พ.", Mar: "มี.ค.", Apr: "เม.ย.", May: "พ.ค.", Jun: "มิ.ย.", Jul: "ก.ค.", Aug: "ส.ค.", Sep: "ก.ย.", Oct: "ต.ค.", Nov: "พ.ย.", Dec: "ธ.ค." };
  const monthsIn = text => {
    const re = /(ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)/g, toks = []; let m;
    text = String(text || "").replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)(?:uary|ruary|ch|il|e|y|ust|tember|ober|ember)?\b\.?(?! (?:be|not|have|need|close|change|require|differ|vary|also|run|stop|sell|include)\b)/g, (_, k) => MON_TH3[k.slice(0, 3)]);
    while ((m = re.exec(text))) toks.push({ n: TH_MON[m[1]], i: m.index, e: m.index + m[1].length });
    const set = new Set();
    for (let k = 0; k < toks.length; k++) {
      const a = toks[k], b = toks[k + 1], gap = b ? String(text).slice(a.e, b.i) : "";
      if (b && gap.length <= 14 && /[–—-]|ถึง|\bto\b|until|through/.test(gap)) { let x = a.n; for (let g = 0; g < 12; g++) { set.add(x); if (x === b.n) break; x = x % 12 + 1; } k++; }
      else if (/(ถึง|จนถึง|สิ้นสุด|until|through)\s*(ต้น|กลาง|ปลาย|early|mid|late|about|around|the end of)?[\s-]*$/i.test(String(text).slice(Math.max(0, a.i - 12), a.i))) { for (let x = 1; x <= a.n; x++) set.add(x); }
      else set.add(a.n);
    }
    return set;
  };
  // "ตามฤดู" shows only what depends on the chosen month: suitability + highlights, this month's events, and closures that apply this month
  const seasonShort = (why, id, mo) => { const out = [], ws = (why || []).map(String), first = ws.find(x => /^เดือน.{1,14}เหมาะ/.test(x)), ev = ws.find(x => x.indexOf("มีอีเวนต์เดือนนี้") === 0);
    const cut = (t, n) => { t = String(t); if (t.length <= n) return t; const k = t.lastIndexOf(" ", n); return t.slice(0, k > n * 0.6 ? k : n) + "…"; };
    if (first) out.push(cut(first, 170)); if (ev) out.push(cut(ev, 150));
    const m = id && MOD[id], cl = ((m && m.kind !== "arrival" && m.kind !== "departure" && m.closures) || []).filter(x => x && monthOk(x, mo)).slice(0, 1); if (cl.length) out.push("ข้อจำกัด/วันปิด: " + cut(cl[0], 130));
    return out.join(" · "); };
  const daySeasonLine = d => { const id = d.mod || d.mid; let t = String(d.season || "");
    if (!d.whyFull && id && MOD[id] && MOD[id].months && MOD[id].months[S.month]) { const mm = MOD[id].months[S.month], sc = +mm.score || 0; if (mm.note) { let plan = null; try { plan = cur(); } catch (e) { } if (!plan || !(plan.months || []).includes(S.month) || !t) t = "เดือน" + (MTH[S.month] || "") + (sc ? " เหมาะ " + sc + "/5" : "") + ": " + mm.note; } }
    return t; };
  const monthOk = (text, mo) => { const set = monthsIn(text); return !set.size || set.has(MONNUM[mo]); };
  const warnList = (p, days) => {
    const shown = new Set(days.map(d => d.mod).filter(Boolean)), all = new Map();
    p.days.forEach(d => { if (d.mod && MOD[d.mod]) all.set(shortT(MOD[d.mod]), d.mod); });
    let hidden = 0; const out = [];
    (p.warnings || []).forEach((w, wi) => { const pre = String(w).split(":")[0], mid = all.get(pre);
      if (mid && !shown.has(mid)) { hidden++; return; }
      if ((p.gen || p.auto) && /มีข้อจำกัดที่เกี่ยวกับ|restrictions? (?:related|relating|that|for|in|affecting|tied|linked|connected|concerning|relevant)/i.test(w)) return; // the full closure text is added below from the place itself
      if (!monthOk(w, S.month)) { hidden++; return; }
      out.push(LANG === "en" && p.en && p.en.warnings && p.en.warnings[wi] || w); });
    days.forEach(d => { const mm = d.mod && MOD[d.mod]; if (!mm || /^(arrival|departure)$/.test(mm.kind || "")) return; (mm.closures || []).forEach(x => { const set = monthsIn(x); if (set.size && set.has(MONNUM[S.month])) { const t = shortT(mm) + ": " + x; if (!out.includes(t)) out.push(t); } }); });
    return { out, hidden };
  };
  const W_RE = /ควรเช็[คก]กับ|ควรตรวจ|ควรเช็[คก]ตาราง|เป็นค่าประมาณ|ตรวจราคา|ยังไม่ยืนยัน ควร|should (?:be )?(?:re-?check|check|verif)|check (?:with|the|prices?|routes?|fares?|Jorudan)|are estimates?|is an estimate|verify (?:with|the|prices?|routes?)/i, W_CL = /มีข้อจำกัดที่เกี่ยวกับ|(?<!เ)ปิด(?!ท้าย)|หยุดให้บริการ|งดให้บริการ|\bclos(?:ed|es|ure|ures)\b|restriction|suspended/i, W_LOW = /ได้แค่ \d\/5|only \d\/5|just \d\/5/i;
  const wKey = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return "w:" + h.toString(36); };
  // real closures on top, then what to know, then everything that only says "check this again" as one list to tick off
  const warnGroups = items => { const cl = [], tip = [], ck = []; items.forEach(x => { const s = String(x); (W_LOW.test(s) ? tip : W_CL.test(s) ? cl : W_RE.test(s) ? ck : tip).push(s); });
    const li = x => `<li>${ic("warn", "sm")}<span>${E(x)}</span></li>`, c = chkMap(), n = ck.filter(x => c[wKey(x)]).length, more = (L, N) => L.length <= N + 1 ? `<ul class="warnlist">${L.map(li).join("")}</ul>` : `<ul class="warnlist">${L.slice(0, N).map(li).join("")}</ul><details class="wfold"><summary>${tx("ดูอีก " + (L.length - N) + " ข้อ", "Show " + (L.length - N) + " more")}</summary><ul class="warnlist">${L.slice(N).map(li).join("")}</ul></details>`;
    return `${cl.length ? `<h3 class="wsub">${tx("วันปิดและข้อจำกัด", "Closures and restrictions")}</h3>${more(cl, 4)}` : ""}${tip.length ? `<h3 class="wsub">${tx("เรื่องที่ควรรู้", "Good to know")}</h3>${more(tip, cl.length ? 2 : 4)}` : ""}${ck.length ? `<details class="wfold"${n && n < ck.length ? " open" : ""}><summary>${tx("เช็กอีกครั้งก่อนไป", "Check again before you go")} · ${n}/${ck.length}</summary><ul class="ck">${ck.map(x => { const k = wKey(x), on = !!c[k]; return `<li><label class="ckl${on ? " on" : ""}"><input type="checkbox" data-act="chkl" data-v="${k}" ${on ? "checked" : ""}><span>${E(x)}</span></label></li>`; }).join("")}</ul></details>` : ""}`; };
  const warnMonthChips = () => `<div class="chips" style="margin:10px 0">${MONTHS.map(([v, l]) => `<button class="chip" aria-pressed="${S.month === v}" data-act="month" data-v="${v}">${l}</button>`).join("")}</div>`;
  function tripWarnsCard() {
    const items = [];
    TRIP.days.forEach((d, i) => { const m = pickOf(d); const ids = m.combo ? m.combo : [m.id];
      ids.forEach(id => { const mm = MOD[id]; (mm.closures || []).forEach(x => { if (!monthOk(x, S.month)) return; const key = shortT(mm) + ": " + x, f = items.find(y => y.key === key); if (f) f.days.push(i + 1); else items.push({ key, days: [i + 1] }); }); }); });
    const lines = items.map(y => "วัน " + y.days.join(", ") + " · " + y.key);
    return sec(`${ic("warn", "sm")} ข้อควรรู้ก่อนจอง`, `เฉพาะเมืองในทริปนี้ · ${MTH[S.month]}`, `${warnMonthChips()}${lines.length ? warnGroups(lines) : `<p class="empty">ไม่มีข้อควรรู้เฉพาะเดือนนี้ในเมืองที่เลือก</p>`}<p class="mp-note">ซ่อนรายการที่ระบุช่วงเดือนอื่น ราคาและเวลาทั้งหมดเป็นค่าประมาณ ตรวจก่อนจองจริง</p>`, 4);
  }

  // ---------- sources limited to the cities in this plan/trip and events of the selected month
  function srcCard(ids, fallback, aside) {
    return "";
    const list = [], seen = new Set();
    const add = (t, u, g) => { if (safeUrl(u) && !seen.has(u)) { seen.add(u); list.push({ t, u, g }); } };
    [...new Set(ids.filter(id => MOD[id]))].forEach(id => (MOD[id].sources || []).forEach(x => add(x.t, x.u, shortT(MOD[id]))));
    evFor(ids.filter(id => MOD[id]), S.month).forEach(e => add("งาน: " + e.name, e.url, shortT(MOD[e.city])));
    if (!ids.filter(id => MOD[id]).length) (fallback || []).forEach(x => add(x.t, x.u, ""));
    if (!list.length) return "";
    const groups = []; list.forEach(x => { let g = groups.find(y => y.g === x.g); if (!g) groups.push(g = { g: x.g, a: [] }); g.a.push(x); });
    return sec("แหล่งข้อมูล", aside, groups.map(g => `<div class="src">${g.g ? `<b style="color:var(--ink)">${E(g.g)}</b>` : ""}${g.a.map(x => `<a href="${esc(x.u)}" target="_blank" rel="noopener">${E(x.t)}</a>`).join("")}</div>`).join(""), 8);
  }
  const planSources = (p, days) => srcCard(days.map(d => d.mod).filter(Boolean), p.sources, "เฉพาะเมืองในแพลนนี้ · งานของ" + MTH[S.month]);
  const tripSourcesCard = () => srcCard(TRIP.days.flatMap(d => { const m = pickOf(d); return m.combo ? m.combo : [m.id]; }), [], "เฉพาะเมืองในทริปนี้ · งานของ" + MTH[S.month]);

  // ---------- affiliate / partner links (config in <script id="aff">; empty "wrap" = plain link, no disclosure)
  const AFFC = (() => { try { return JSON.parse(document.getElementById("aff").textContent) || {}; } catch (e) { return {}; } })();
  const affWrapped = () => Object.values(AFFC).some(p => p && (p.wrap || p.param));
  const affHref = (k, q) => { const p = AFFC[k]; if (!p || !p.search) return ""; let dest = p.search.replace("{q}", encodeURIComponent(q || "").replace(/%2F/g, "/")); if (p.param) dest += (dest.includes("?") ? "&" : "?") + p.param; return p.wrap ? p.wrap.replace("{url}", encodeURIComponent(dest)) : dest; };
  const affA = (k, q, text) => { const h = affHref(k, q); const p = AFFC[k] || {}; return h ? `<a class="aff-a" href="${esc(h)}" target="_blank" rel="${(p.wrap || p.param) ? "sponsored " : ""}noopener noreferrer">${E(text || p.label || k)} ↗</a>` : ""; };
  const affQ = n => { const lat = (String(n).match(/[A-Za-z][A-Za-z'’.&\- ]{3,}/g) || []).sort((a, b) => b.length - a.length)[0]; return (lat || String(n).replace(EMO, "").split(/[(（]/)[0]).trim().slice(0, 60); };
  const affNote = () => affWrapped() ? `<small class="aff-note">ลิงก์ที่มีเครื่องหมาย ↗ บางส่วนเป็นลิงก์พันธมิตร ถ้าคุณซื้อผ่านลิงก์ เราอาจได้ค่าคอมมิชชันโดยที่คุณไม่ต้องจ่ายแพงขึ้น</small>` : "";
  const affRow = (label, links) => { const l = links.filter(Boolean); return l.length ? `<div class="aff-row"><span>${E(label)}</span>${l.join("")}</div>` : ""; };
  const KMAP = (() => { try { return (JSON.parse(document.getElementById("klookmap").textContent) || []).map(x => { try { return Object.assign({ _re: new RegExp(x.re, "i") }, x); } catch (e) { return null; } }).filter(Boolean); } catch (e) { return []; } })();
  const klookDirect = (name, kinds) => { const t = String(name || ""); const m = KMAP.find(x => (!kinds || kinds.includes(x.kind)) && x._re.test(t)); if (!m) return ""; const p = AFFC.klook || {}; if (!p.wrap) return m.url; return p.wrap.replace("{url}", encodeURIComponent(m.url)); };
  const klookA = (name, kinds, fallbackQ) => { const d = klookDirect(name, kinds); if (d) return `<a class="aff-a" href="${esc(d)}" target="_blank" rel="${(AFFC.klook || {}).wrap ? "sponsored " : ""}noopener noreferrer">Klook (ตรงสินค้า) ↗</a>`; return affA("klook", fallbackQ); };
  const affStop = s => { const t = String(s.cost || "") + " " + String(s.book || ""), n = String(s.name || ""); if (!/(¥\s*\d{3,}|\d{3,}\s*(¥|เยน))/.test(t) || /(station|สถานี|ฟรี)/i.test(n)) return ""; const q = affQ(n); if (!q) return ""; return affRow("ตั๋ว/กิจกรรม", [klookA(n, ["ticket", "tour"], q), affA("kkday", q)]); };
  const affHotel = area => { const q = (String(area || "").replace(EMO, "") + " " + (HB.short || "")).trim(); return affRow("ดูที่พักแถวนี้", [affA("booking", q), affA("agoda", q)]); };
  const affPass = name => { const q = affQ(name) || String(name || ""); return affRow("ซื้อ/จองตั๋ว", [klookA(name, ["pass"], q), affA("kkday", q)]); };
  const PXLINKS = () => { const L = ({ tokyo: ["tyoa", "tokyo/airfares-bkk-tyo", "tokyo"], osaka: ["osaa", "osaka/airfares-bkk-osa", "osaka"], sendai: ["sdj", "sendai/airfares-bkk-sdj", "sendai"], nagoya: ["ngo", "nagoya/airfares-bkk-ngo", "nagoya"], fukuoka: ["fuk", "fukuoka/airfares-bkk-fuk", "fukuoka"], sapporo: ["cts", "sapporo/airfares-bkk-spk", "sapporo"], okinawa: ["oka", "naha/airfares-bkk-oka", "naha"] })[HB.id] || []; return [affA("skyscanner", L[0], "ตั๋วบิน Skyscanner"), affA("tripf", L[1], "ตั๋วบิน Trip.com"), affA("agoda", L[2], "ที่พัก Agoda"), affA("booking", HB.short + " hotel", "ที่พัก Booking.com")]; };
  const affPrep = () => affRow("เตรียมก่อนไป", [affA("airalo", "", "eSIM ญี่ปุ่น"), affA("klook", "Japan SIM", "ซิม/WiFi"), affA("shopee", "ปลั๊กแบน ญี่ปุ่น", "ปลั๊กแบน (Shopee)"), affA("lazada", "ฮีทเทค", "ฮีทเทค (Lazada)"), affA("flights", HB.short, "ตั๋วเครื่องบิน")]);

  function stopItem(s, i, n, ed, seen) {
    const map = safeUrl(s.map) || (s.name ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(String(s.name).replace(EMO, "") + " Japan") : null);
    const meta = [s.dur && `<span>${ic("clock","sm")}${E(s.dur)}</span>`, s.cost && `<span>${ic("coin","sm")}${E(s.cost)}</span>`, s.book && `<span>${ic("ticket","sm")}${E(s.book)}</span>`].filter(Boolean).join("");
    const more = [s.tip && `<p><b>Pro tips</b>${E(s.tip)}</p>`].filter(Boolean).join("");
    return `<li class="st rv ${s.star ? "must" : ""}" style="--i:${i}">
      <div class="st-time">${E(s.time)}</div><div class="st-rail"><span class="node"></span></div>
      <div class="st-body">${s.star ? `<span class="must-tag">★ ห้ามพลาด</span>` : ""}${s.added ? `<span class="must-tag" style="background:var(--bg-accent);color:var(--text-accent)">${s.added === true ? "+ เพิ่มให้ช่วงเย็น" : E(s.added)}</span>` : ""}<h3>${n ? `<span class="sn">${n}</span>` : ""}${E(s.name)}${ed ? `<button type="button" class="stop-x" data-act="stoprm" data-v="${n - 1}" aria-label="เอาจุดนี้ออก" title="เอาจุดนี้ออก">× เอาออก</button>` : ""}</h3>${seen ? `<p class="seen">${tx("แวะแล้วในวันที่ " + seen + " ข้ามจุดนี้ได้", "Already visited on day " + seen + ", so you can skip this stop")}</p>` : ""}
        ${picOf(s)}${s.hi ? `<p class="hi">${E(s.hi)}</p>` : ""}${meta ? `<div class="st-meta">${meta}</div>` : ""}${affStop(s)}
        ${more ? `<details class="more"><summary>${ic("chev","sm")}Pro tips</summary><div class="more-body">${more}</div></details>` : ""}
        ${(map || s.gps) ? `<div class="nav">${map ? `<a class="btn" href="${esc(map)}" target="_blank" rel="noopener">${ic("nav","sm")}นำทาง</a>` : ""}${s.gps ? `<span class="gps mono">${esc(s.gps)}${s.gpsSrc === "approx" ? " · โดยประมาณ" : ""}</span>` : ""}</div>` : ""}${exitLine(s)}${voteRow(s)}
      </div></li>`;
  }
  const DISH = JSON.parse(document.getElementById("dishes").textContent);
  const AT_W = 1280, AT_H = 1000, AT_TW = 320, AT_TH = 200;
  const atStyle = (at, w, h) => { const sc = Math.max(w / AT_TW, h / AT_TH); return `background-image:url(img/dishatlas${at[0]}.webp);background-size:${(AT_W * sc).toFixed(1)}px ${(AT_H * sc).toFixed(1)}px;background-position:${(-(at[1] * sc) - (AT_TW * sc - w) / 2).toFixed(1)}px ${(-(at[2] * sc) - (AT_TH * sc - h) / 2).toFixed(1)}px`; };
  const DISH_RE = (DISH.r || []).map(r => { try { return { k: r.k, re: new RegExp(r.re, "i") }; } catch (x) { return null; } }).filter(Boolean);
  const dishOf = e => { const t = (e.name || "") + " " + (e.what || ""); const r = DISH_RE.find(x => x.re.test(t)); return r ? Object.assign({ _k: r.k }, DISH.d[r.k]) : null; };
  // saved trips / AI-edited days may hold an older copy of a food item without `tb`: look it up by name in the current hub
  function tbIdx() {
    const hid = (typeof HB !== "undefined" && HB && HB.id) || "";
    if (tbIdx.m && tbIdx.h === hid) return tbIdx.m;
    const m = Object.create(null), add = a => (a || []).forEach(x => { if (x && typeof x.name === "string" && typeof x.tb === "string" && x.tb && !m[x.name]) m[x.name] = x.tb; });
    try { Object.values(MOD || {}).forEach(x => add(x && x.day && x.day.eats)); (PLANS || []).forEach(p => (p.days || []).forEach(d => add(d.eats))); } catch (_) {}
    tbIdx.m = m; tbIdx.h = hid; return m;
  }
  function tbLink(e) {
    const tb = (typeof e.tb === "string" && e.tb) || (typeof e.name === "string" && tbIdx()[e.name]) || "";
    if (!tb) return "";
    const [area, kw] = tb.split("|");
    const u = "https://tabelog.com/rstLst/?vs=1&SrtT=rt&sa=" + encodeURIComponent(area || "") + "&sk=" + encodeURIComponent(kw || "");
    return ` <a href="${esc(u)}" target="_blank" rel="noopener">${tx("ดูคะแนน Tabelog", "Tabelog ratings")}</a>`;
  }
  const dietBtn = () => `<p style="margin:12px 0 0"><button class="btn sm" data-act="dietgo">${E(tx("ฮาลาล / มังสวิรัติ / แพ้อาหาร: ประโยคและวิธีหาร้าน", "Halal, vegetarian, allergies: phrases and how to find places"))}</button></p>`;
  function eatItem(e) {
    const g = typeof e.gps === "string" && /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(e.gps.trim()) ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.gps.replace(/\s/g, ""))}` : null;
    const dp = dishOf(e);
    return `<div class="eat ${dp ? "has-ph" : ""}">${dp ? `<span class="eat-ph" role="img" data-ph="dish:${esc(dp._k)}" aria-label="${E(LANG === "en" ? (dp.en || dp.th || "") : (dp.th || dp.en || ""))}" style="${esc(atStyle(dp.at, 56, 56))}"></span>` : ic("bowl")}<div><b>${E(e.name)}</b><p>${E(e.what)}</p>${dp ? `<div class="eat-cr">${tx("รูปอาหารประกอบ: ", "Food photo: ")}${E(LANG === "en" ? (dp.en || dp.th || "") : (dp.th || dp.en || ""))} · ${tx("ภาพ ", "Photo ")}${E(dp.author || "")} ${E(dp.license || "")}</div>` : ""}${g ? `<a href="${esc(g)}" target="_blank" rel="noopener">แผนที่</a>` : ""}${tbLink(e)}</div><span class="price">${E(e.price)}</span></div>`;
  }
  // ---------- extra features: share code, easy filter, route link, climate + packing card, calendar export
  const EASY_MIN = 150;
  // tagline / "good for" / season of a generated plan: written from the days on screen (the stored text described the planner, not the trip)
  const genLine = (p, days, k) => { if (!p.gen && !p.auto) return pen(p, k); if (aiOk(p) && p._ai[k]) return p._ai[k];
    if (k === "bestSeason") { const L = MONTHS.map(x => x[0]).filter(m => (p.months || []).includes(m)).map(m => MTH[m]); const bl = p.bloom && (d => { const k = MONTHS[+d.slice(0, 2) - 1][0]; return +d.slice(3) + " " + tx(MTH[k], k[0].toUpperCase() + k.slice(1)); });      // sakura plans: first day of the trip that fits the bloom at every sakura stop
      return L.length ? tx("จัดไว้สำหรับ ", "Planned for ") + L.join(" · ") + (bl ? tx(" · ควรเริ่มทริปราว ", " · best start about ") + (p.bloom[0].slice(0, 2) === p.bloom[1].slice(0, 2) ? +p.bloom[0].slice(3) : bl(p.bloom[0])) + "–" + bl(p.bloom[1]) + tx(" ให้ตรงช่วงซากุระบาน", " to match the cherry blossoms") : "") : pen(p, k); }
    const ms = days.map(d => MOD[d.mod || d.mid]).filter(m => m && !/^(arrival|departure)$/.test(m.kind || "")), out = ms.filter(m => m.kind !== "city"), city = ms.length - out.length, away = out.filter(m => m.overnight).length,
      mx = Math.max(0, ...ms.map(m => (m.fromHub && m.fromHub.minutes) || (m.fromUeno && m.fromUeno.minutes) || 0)), dur = mx < 60 ? tx(mx + " นาที", mx + " min") : tx("ราว " + (Math.round(mx / 30) / 2) + " ชม.", "about " + (Math.round(mx / 30) / 2) + " h");
    if (k === "tagline") return [tx(days.length + " วัน นอนที่ " + HB.short, days.length + " days based in " + HB.short), out.length ? tx("ออกนอกเมือง " + out.length + " วัน", out.length + (out.length === 1 ? " day trip" : " day trips")) : "", city ? tx("เที่ยวในเมือง " + city + " วัน", city + (city === 1 ? " day in the city" : " days in the city")) : "", away ? tx("ควรค้างนอกฐาน " + away + " คืน", away + (away === 1 ? " night away from base" : " nights away from base")) : ""].filter(Boolean).join(" · ");
    const th = (p.themes || []).slice(0, 2).map(t => TH[t]).filter(Boolean).join(tx(" และ ", " and "));
    return (mx > 140 ? tx("คนที่ไหวกับวันเดินทางยาว", "Travellers who are fine with long travel days") : mx > 75 ? tx("คนที่ชอบเดย์ทริปและนั่งรถได้พอสมควร", "Day-trip fans who don't mind some train time") : tx("คนที่อยากเที่ยวสบาย ๆ ไม่นั่งรถนาน", "Travellers who want an easy pace and short rides")) + (th ? tx(" ชอบแนว", ", into ") + th : "") + (mx ? tx(" · เที่ยวที่ไกลสุดนั่งรถ " + dur + " ต่อเที่ยว", " · longest ride " + dur + " one way") : ""); };
  const planMaxMin = p => { if (p._mx != null) return p._mx; let mx = 0; (p.days || []).forEach(d => { const m = d.mod && MOD[d.mod]; if (!m || /^(arrival|departure)$/.test(m.kind || "")) return; const v = (m.fromHub && m.fromHub.minutes) || 0; if (v > mx) mx = v; if (m.overnight) mx = Math.max(mx, 999); }); return p._mx = mx; };
  const b64e = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const b64d = s => decodeURIComponent(escape(atob(String(s).replace(/-/g, "+").replace(/_/g, "/"))));
  const tripCode = days => "JPT1." + b64e(JSON.stringify({ b: HB.id, m: S.month, p: S.people || 1, d: (days || TRIP.days).map(d => ({ o: d.opts, k: d.pick || 0 })) }));
  // link to the plan on screen: length and month are part of it, so it opens the same way on a phone with other settings; a plan built on this device has no id elsewhere, so its days travel in the link
  const planLink = p => { const o = location.origin + "/?hub=" + HB.id; if (p.auto) { const ds = p.days.map(d => d.mod).filter(id => id && hasMod(id)).map(id => ({ opts: [id], pick: 0 })); if (ds.length) return o + "&trip=" + tripCode(ds).slice(5); }
    return o + "&plan=" + encodeURIComponent(p.id) + (p.car ? "" : "&n=" + planDays(p).length) + (p.gen ? "&m=" + S.month : ""); };
  const importTrip = raw => {
    try {
      const m = String(raw || "").match(/JPT1\.([A-Za-z0-9_-]+)/); if (!m) return { ok: false, msg: "ไม่พบรหัสทริป (ต้องขึ้นต้นด้วย JPT1.)" };
      const o = JSON.parse(b64d(m[1]));
      if (!o || !Array.isArray(o.d)) return { ok: false, msg: "รหัสไม่ถูกต้อง" };
      if (o.b && o.b !== HB.id) return { ok: false, msg: "รหัสนี้สร้างจากฐาน " + (HUBDATA[o.b] && HUBDATA[o.b].short || o.b) + " ให้สลับฐานที่พักก่อน แล้วนำเข้าอีกครั้ง" };
      const days = o.d.map(d => ({ opts: (Array.isArray(d.o) ? d.o : []).filter(id => ensureMod(id)), pick: Number.isInteger(d.k) ? d.k : 0 })).filter(d => d.opts.length);
      if (!days.length) return { ok: false, msg: "ไม่พบสถานที่ที่ตรงกับข้อมูลในแอปนี้" };
      days.forEach(d => { if (!(d.pick >= 0 && d.pick < d.opts.length)) d.pick = 0; });
      if (TRIPMINE && TRIP && TRIP.days && TRIP.days.length) { store.set("tripPrev", TRIP); S.tripUndo = 1; } TRIP = { days }; S.importNote = "นำเข้าทริปแล้ว " + days.length + " วัน (แทนทริปเดิม)"; if (MONTHS.some(x => x[0] === o.m)) S.month = o.m; { const pp = Math.round(Number(o.p)); if (pp >= 1) S.people = Math.min(60, pp); } S.tday = 0; saveTrip();
      return { ok: true, msg: "นำเข้าแล้ว " + days.length + " วัน" };
    } catch (e) { return { ok: false, msg: "อ่านรหัสไม่ได้ ตรวจว่าคัดลอกครบ" }; }
  };
  const sharePanel = () => (S.shr ? `<div class="glass" style="padding:12px;margin:10px 0"><p class="sub" style="margin:0 0 6px">คัดลอกรหัสนี้ส่งให้เพื่อน แล้วให้เพื่อนกด "นำเข้าทริป" และวางรหัส (ใช้ได้กับฐานที่พักเดียวกัน)</p><textarea readonly rows="3" style="width:100%;font:12px monospace" data-selall>${esc(tripCode())}</textarea><div class="actions" style="margin-top:8px"><button class="btn pri" data-act="sharecopy">คัดลอกรหัส</button></div></div>` : "")
    + (S.imp ? `<div class="glass" style="padding:12px;margin:10px 0"><p class="sub" style="margin:0 0 6px">วางรหัสทริป (ขึ้นต้น JPT1.) ที่เพื่อนส่งมา การนำเข้าจะแทนที่ทริปปัจจุบัน</p><textarea id="impTxt" rows="3" style="width:100%;font:12px monospace" placeholder="JPT1...."></textarea><div class="actions" style="margin-top:8px"><button class="btn pri" data-act="impgo">นำเข้า</button></div></div>` : "")
    + (S.impMsg ? `<p class="sub" style="margin:6px 0">${esc(S.impMsg)}</p>` : "");
  const dayRouteBtn = d => {
    const pts = []; (d.stops || []).forEach(s => { const g = String(s.gps || "").split(",").map(x => parseFloat(x)); if (g.length === 2 && g.every(isFinite) && g[0] > 24 && g[0] < 46 && g[1] > 122 && g[1] < 146) { const k = g[0].toFixed(4) + "," + g[1].toFixed(4); if (!pts.length || pts[pts.length - 1] !== k) pts.push(k); } });
    if (pts.length < 2) return "";
    const use = pts.length > 10 ? pts.filter((_, i) => i === 0 || i === pts.length - 1 || i % Math.ceil(pts.length / 9) === 0).slice(0, 10) : pts;
    const url = "https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=" + use[0] + "&destination=" + use[use.length - 1] + (use.length > 2 ? "&waypoints=" + use.slice(1, -1).join("%7C") : "");
    return `<p style="margin:8px 2px"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">เปิดเส้นทางทั้งวันใน Google Maps${pts.length > 10 ? " (ย่อเหลือ 10 จุด)" : ""}</a></p>`;
  };
  const CLIM = { // [hi, lo, rainy days] per month Jan..Dec, rough long-term averages (check JMA before you go)
    tokyo: [[10, 2, 5], [11, 3, 6], [14, 6, 10], [19, 11, 10], [24, 16, 10], [26, 20, 12], [30, 24, 10], [32, 26, 9], [28, 23, 11], [22, 17, 10], [17, 11, 7], [12, 5, 5]],
    osaka: [[9, 3, 6], [10, 3, 7], [14, 6, 10], [20, 11, 10], [25, 16, 10], [28, 21, 11], [32, 25, 10], [34, 26, 8], [29, 22, 10], [23, 16, 9], [17, 10, 7], [12, 5, 6]],
    sendai: [[6, -2, 7], [7, -2, 6], [10, 0, 8], [16, 5, 9], [21, 11, 10], [23, 16, 12], [26, 20, 13], [28, 21, 10], [24, 17, 12], [19, 10, 10], [13, 4, 8], [8, 0, 7]],
    nagoya: [[9, 1, 5], [10, 1, 6], [14, 4, 9], [20, 9, 10], [25, 15, 10], [28, 19, 11], [32, 24, 10], [34, 25, 8], [30, 21, 10], [24, 14, 9], [17, 8, 6], [11, 3, 5]],
    fukuoka: [[10, 3, 10], [11, 4, 9], [14, 7, 11], [19, 11, 10], [24, 16, 10], [27, 21, 12], [31, 25, 10], [33, 26, 9], [29, 22, 10], [24, 16, 6], [18, 10, 8], [12, 5, 9]],
    okinawa: [[20, 15, 12], [20, 15, 11], [22, 17, 13], [24, 19, 12], [27, 22, 13], [30, 25, 12], [32, 27, 11], [32, 27, 14], [31, 26, 13], [28, 24, 11], [25, 20, 10], [22, 17, 11]],
    sapporo: [[-1, -7, 17], [0, -7, 14], [4, -3, 13], [11, 2, 10], [17, 8, 10], [21, 13, 9], [25, 18, 10], [26, 19, 10], [22, 14, 12], [15, 7, 12], [8, 1, 14], [1, -4, 17]]
  };

  const mapsCard = () => { const rows = TRIP.days.map((d, i) => { const m = pickOf(d); if (!m || m.kind === "arrival" || m.kind === "departure") return ""; const md = modDay(m), pts = ((md && md.stops) || []).map(x => pg(x.gps)).filter(Boolean).slice(0, 9); if (pts.length < 2) return ""; return `<a class="btn sm" href="${esc("https://www.google.com/maps/dir/" + pts.map(q => q.join(",")).join("/"))}" target="_blank" rel="noopener">วัน ${i + 1} · ${E(String(m.title || "").split(/[:：(（]/)[0].trim().slice(0, 28))}</a>`; }).filter(Boolean);
    return rows.length ? sec("เปิดเส้นทางแต่ละวันใน Google Maps", "ส่งไปมือถือไว้นำทาง", `<div class="actions">${rows.join("")}</div><p class="mp-note">เปิดเส้นทางตามจุดแวะของแต่ละวัน (สูงสุด 9 จุด) ปรับลำดับและวิธีเดินทางใน Google Maps ได้</p>`, 5) : ""; };
  const packCard = () => {
    const mi = MONTHS.findIndex(x => x[0] === S.month), c = (CLIM[HB.id] || CLIM.tokyo)[mi < 0 ? 0 : mi]; if (!c) return "";
    const [hi, lo, rain] = c, cold = hi < 10, cool = hi >= 10 && hi < 18, mild = hi >= 18 && hi < 26, snowy = lo <= 1 && ["sapporo", "sendai"].includes(HB.id) || (lo <= 0);
    const cl = cold ? "โค้ทกันหนาวหนา, ฮีทเทค/เสื้อเก็บความร้อน, ถุงมือ หมวก ผ้าพันคอ, ถุงเท้าหนา" : cool ? "แจ็กเก็ตหรือโค้ทบาง + เสื้อหลายชั้น, ผ้าพันคอบาง" : mild ? "เสื้อบางหลายชั้น แจ็กเก็ตบางไว้ตอนเช้า-ค่ำ" : "เสื้อผ้าบางระบายอากาศ หมวก ครีมกันแดด ขวดน้ำ ผ้าเช็ดเหงื่อ";
    const ex = []; if (snowy) ex.push("รองเท้าบูตกันลื่น/กันหนาว, ที่ครอบรองเท้ากันลื่น"); if (rain >= 10) ex.push("ร่มพับ/เสื้อกันฝน, ถุงกันน้ำสำหรับมือถือ"); if (hi >= 30) ex.push("ผ้าเย็น พัดมือถือ เกลือแร่"); if (cold) ex.push("แผ่นแปะความร้อน, ลิปบาล์ม/ครีมบำรุงผิวแห้ง");
    const base = "พาสปอร์ต (เหลืออายุ 6 เดือน), ตั๋วเครื่องบิน/Pass, บัตร IC (Suica/ICOCA ฯลฯ) หรือแอปบนมือถือ, eSIM/ซิม, ปลั๊กแบนสองขา (ญี่ปุ่นไฟ 100V), พาวเวอร์แบงก์, เงินสดเยน, ยาประจำตัว, รองเท้าเดินสบาย, ถุงใส่ขยะเล็ก";
    return sec("เตรียมของ + อากาศ", `${esc(MTH[S.month])} · ${esc(HB.short)}`, `<p class="sub" style="margin:0 0 8px">อากาศโดยประมาณ (ค่าเฉลี่ยระยะยาว ตรวจพยากรณ์ก่อนเดินทาง): สูง ~${hi}°C · ต่ำ ~${lo}°C · ฝนตก ~${rain} วัน/เดือน</p><ul class="xl"><li><b>เสื้อผ้า</b><p>${esc(cl)}</p></li>${ex.length ? `<li><b>เพิ่มตามฤดู</b><p>${esc(ex.join(" · "))}</p></li>` : ""}<li><b>ของที่ต้องมีเสมอ</b><p>${esc(base)}</p></li></ul>${affPrep()}${affNote()}`, 6);
  };
  const icsEsc = s => String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); window.__ntInstall = e; });
  const icsCard = (act) => `<section class="glass" style="padding:12px;margin:12px 0"><div class="label">${tx("ส่งออกและใช้ออฟไลน์","Export & use offline")}</div><div class="actions" style="margin-top:8px;align-items:center"><label class="sub">วันเริ่มทริป <input type="date" id="icsDate" data-tstart value="${esc(S.tstart || "")}" style="margin-left:6px"></label><button class="btn" data-act="${act || "icsplan"}">ดาวน์โหลดปฏิทิน (.ics)</button></div><div class="actions" style="margin-top:8px"><button class="btn" data-act="offline">${tx("บันทึกรูปแพลนนี้ไว้ใช้ออฟไลน์","Save this plan's photos for offline")}</button><button class="btn" data-act="installapp">${tx("ติดตั้งเป็นแอป","Install as an app")}</button></div><p class="sub" style="margin:6px 0 0" id="icsMsg"></p></section>`;
  const buildIcs = (days, id, iv) => {
    const ymd = d0 => d0.toISOString().slice(0, 10).replace(/-/g, ""), base = new Date(iv + "T00:00:00Z"), stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const ev = days.map((d, i) => { const s0 = new Date(base.getTime() + i * 86400000), e0 = new Date(base.getTime() + (i + 1) * 86400000), desc = (d.stops || []).map(x => (x.time ? x.time + " " : "") + x.name).join("\n") + (d.transit ? "\nการเดินทาง: " + d.transit : "");
      return ["BEGIN:VEVENT", "UID:jpt-" + id + "-" + i + "-" + iv + "@japan-trip-planner", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + ymd(s0), "DTEND;VALUE=DATE:" + ymd(e0), "SUMMARY:" + icsEsc("ญี่ปุ่น D" + (i + 1) + ": " + d.title), "DESCRIPTION:" + icsEsc(desc), "END:VEVENT"].join("\r\n"); });
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Japan Trip Planner//TH", "CALSCALE:GREGORIAN"].concat(ev, ["END:VCALENDAR"]).join("\r\n");
  };
  const saveIcs = async (ics, fname) => { const msg = document.getElementById("icsMsg"); try { const dl = await window.claude.use("downloads"); if (!dl) { if (msg) msg.textContent = "บันทึกไฟล์ไม่ได้ในหน้านี้"; return; } await dl.save({ filename: fname, data: ics }); if (msg) msg.textContent = "บันทึกแล้ว ✓ เปิดไฟล์ .ics เพื่อเพิ่มลงปฏิทิน"; } catch (e) { if (msg) msg.textContent = "บันทึกไฟล์ไม่ได้ในหน้านี้"; } };
  const verifiedRow = m => { if (!m || !(m.v7 || m.v8)) return ""; const ok = JSON.stringify(m).includes("ตรวจแล้ว:"); return `<div class="wide"><dt>ความน่าเชื่อถือของข้อมูล</dt><dd>${ok ? "ตรวจกับแหล่งข้อมูลบางส่วนแล้ว (17 พ.ย. 2026) · ดูข้อความ \"ตรวจแล้ว:\" ที่แต่ละจุด ส่วนที่เหลือยังเป็นค่าประมาณ" : "ค่าตั๋ว เวลาเปิดปิด และราคาเป็นค่าประมาณ ยังไม่ได้ตรวจกับแหล่งทางการ ควรเช็คอีกครั้งก่อนจอง"}</dd></div>`; };

  // plans whose title names pass-day windows (e.g. "JR Tokyo Wide Pass D2–D4 + JR East Pass D6–D10"): show those windows in the pass box
  const titleWins = p => { const out = [], t = String((p && p.title) || ""), re = /D(\d+)\s*[–-]\s*D(\d+)/g; let m, last = 0;
    while ((m = re.exec(t))) { let pre = t.slice(last, m.index).replace(/[\s(]+$/, ""); const cut = Math.max(pre.lastIndexOf(":"), pre.lastIndexOf("+"), pre.lastIndexOf("("), pre.lastIndexOf("แล้ว") >= 0 ? pre.lastIndexOf("แล้ว") + 3 : -1);
      let nm = pre.slice(cut + 1).replace(/พาส|^\s*\d+\s*/g, "").replace(/\d+\s*วัน/g, "").replace(/[()]/g, "").trim(); last = m.index + m[0].length;
      if (!nm) continue; const k = /tokyo\s*wide|^\s*(jr\s*)?wide(\s*pass)?\s*$/i.test(nm) ? "wide" : /east\s*pass/i.test(nm) ? "east" : "other"; out.push({ k, nm: /pass|ticket/i.test(nm) ? nm : nm + " Pass", a: +m[1] - 1, b: +m[2] - 1 }); }
    return out; };
  const applyTitlePass = (p, days) => { if (!p || p.gen || p.sakura) return days; const w = titleWins(p); if (!w.length || w.some(x => x.b >= days.length || x.a > x.b)) return days;
    return days.map((d, i) => { const x = w.find(y => i >= y.a && i <= y.b), k = x ? x.k : "none"; return (passInfo(d) === k && (k !== "other" || d._pn === x.nm)) ? d : Object.assign({}, d, { _pk: k, _pn: x ? x.nm : null }); }); };
  // self-drive plan: pickup / return airport, cost breakdown, day-by-day legs and a checklist
  function carPlanCard(p) { const c = p.carPlan; if (!c) return "";
    const row = (a, b, note) => `<tr><td>${a}${note ? `<div class="sub">${note}</div>` : ""}</td><td class="num">${b}</td></tr>`;
    const legs = c.days.map((d, i) => { const m = MOD[d.mod]; return `<li><b>D${i + 1}</b> ${i === 0 ? E(tx(c.airportTh, c.airportName)) : E(shortT(MOD[c.days[i - 1].mod]))} → ${E(m ? shortT(m) : d.mod)} · ${tx("ขับ ~", "drive ~")}${d.min} ${tx("นาที", "min")} / ${d.km} ${tx("กม.", "km")}${d.toll ? " · " + tx("ทางด่วน ~", "toll ~") + yen(d.toll) : ""}</li>`; }).join("") + `<li><b>↩ D${c.returnDay}</b> ${E(shortT(MOD[c.days[c.days.length - 1].mod]))} → ${E(tx(c.airportBackTh || c.airportTh, c.airportBackName || c.airportName))} · ${tx("ขับ ~", "drive ~")}${c.back.min} ${tx("นาที", "min")} / ${c.back.km} ${tx("กม.", "km")} · ${tx("คืนรถ", "return the car")}</li>`;
    const body = `<p style="margin:0 0 8px">${tx("รับรถที่", "Pick up at")} <b>${E(tx(c.airportTh, c.airportName))}</b> ${c.oneWay ? tx("วันที่ 1 และคืนที่", "on day 1 and return it at") + " <b>" + E(tx(c.airportBackTh, c.airportBackName)) + "</b> " + tx("(คืนต่างสนามบิน) วันที่", "(different airport) on day") : tx("วันที่ 1 และคืนที่เดิมวันที่", "on day 1 and return it there on day")} ${c.returnDay} · ${tx("ขับรวมราว", "about")} ${c.km} ${tx("กม.", "km")}</p>
      <div class="tblwrap"><table class="cmp fit"><tbody>
      ${row(tx("ค่าเช่ารถ ", "Car rental ") + c.rentalDays + tx(" วัน (24 ชม.)", " days (24 h)"), yen(c.rental), c.rentalNational ? tx("รุ่นเล็ก ~", "compact ~") + yen(c.rentalPerDay) + tx("/วัน (ตารางมาตรฐาน Toyota Rent a Car ทั่วประเทศ ไม่ใช่ราคาเฉพาะสนามบิน/ฤดูกาล ไม่รวมค่าชดเชยความเสียหาย/ประกัน NOC) เว็บเปรียบเทียบเช่ารถ (Discover Cars) แสดงรุ่นเล็กราว ¥4,500–11,000 ต่อวัน ขึ้นกับบริษัท วันที่ และฤดูกาล (ช่วงไฮซีซั่นสูงกว่า) ควรเช็คอีกครั้ง", "/day (Toyota Rent a Car nationwide standard table, not airport/season specific, without damage waiver / NOC cover). A rental comparison site (Discover Cars) shows compact cars at about ¥4,500–11,000 per day depending on company, date and season (higher in high season). Please re-check.") : c.rentalVerified ? tx("รุ่นเล็ก ~", "compact ~") + yen(c.rentalPerDay) + tx("/วัน (ตาราง Tokyo ของ Toyota Rent a Car หน้าภาษาญี่ปุ่นปัจจุบัน ใช้กับ 23 เขต เกาะโอชิมะ และสนามบินนาริตะ ฮาเนดะอยู่เขตโอตะซึ่งเป็นหนึ่งใน 23 เขต น่าจะใช้ตารางนี้แต่หน้าเว็บไม่ได้ระบุ หน้าภาษาอังกฤษเก่าแสดง ¥11,990) เว็บเปรียบเทียบเช่ารถแสดงช่วงราคากว้างกว่านี้ ควรเช็คราคาจริง", "/day (Toyota Rent a Car Tokyo-area table from the current Japanese page, valid for the 23 wards, Oshima and Narita Airport; Haneda is in Ota ward, one of the 23 wards, so this table probably applies but the page does not say so; the older English page shows ¥11,990). Comparison sites show a wider range: please check real prices.") : tx("สมมติ ~", "assumed ~") + yen(c.rentalPerDay) + tx("/วัน ยังไม่ยืนยัน ควรเช็คราคาจริง", "/day, not verified: check real prices"))}
      ${row(tx("น้ำมัน", "Fuel"), yen(c.fuel), tx("ประมาณ ¥12 ต่อ กม. (รถเล็ก)", "about ¥12 per km (compact car)"))}
      ${row(tx("ทางด่วน", "Expressway tolls"), yen(c.toll), tx("ถ้าใช้ทางด่วนทุกช่วง (ประมาณ)", "if you use expressways on every leg (estimate)"))}
      ${row(tx("ที่จอดรถ", "Parking"), yen(c.parking), tx("เฉลี่ย ~¥700 ต่อวัน (ประมาณ)", "average ~¥700 per day (estimate)"))}
      ${c.oneWayFee ? row(tx("ค่าคืนต่างสถานที่ (ประมาณ)", "One-way drop-off fee (estimate)"), yen(c.oneWayFee), tx("ตามตารางระยะทางของ Times Car Rental ราคาจริงขึ้นกับบริษัทและสาขา", "Based on Times Car Rental's distance table; the real fee depends on the company and branch")) : ""}
      ${row("<b>" + tx("รวมค่ารถ", "Total car cost") + "</b>", "<b>" + yen(c.total) + "</b>", tx("แบ่ง 2 คน ~", "split by 2: ~") + yen(c.perPerson2) + tx(" ต่อคน", " each"))}
      </tbody></table></div>
      ${c.mix ? `<div class="tblwrap"><table class="cmp fit"><tbody>${row(tx("เที่ยวในเมืองด้วยรถไฟ ", "City days by train ") + c.cityDays.length + tx(" วัน + รถไฟไปสนามบิน", " days + train to the airport"), yen(c.trainFare), tx("ตั๋วตามเที่ยว ประมาณการ ไม่รวมในค่ารถด้านบน", "single tickets estimated from the module data, not included in the car cost above"))}</tbody></table></div>` : ""}
      <h4 style="margin:12px 0 4px">${tx("เส้นทางรายวัน", "Daily legs")}</h4><ul class="plain">${legs}${c.mix ? c.cityDays.map((x, i) => `<li><b>D${c.returnDay + 1 + i}</b> ${MOD[x.mod] ? E(shortT(MOD[x.mod])) : x.mod} · ${tx("รถไฟ/เดิน (ไม่ใช้รถ)", "train / walk (no car)")}</li>`).join("") : ""}</ul>
      <h4 style="margin:12px 0 4px">${tx("เช็คลิสต์รับ-คืนรถ", "Pickup / return checklist")}</h4><ul class="plain">
        <li>${c.oneWay && c.oneWayFee ? tx("รับและคืนคนละสนามบิน: รวมค่าคืนต่างสถานที่โดยประมาณในงบแล้ว ถามบริษัทเช่ารถก่อนจอง", "Different pickup and return airports: an estimated one-way fee is in the budget, ask the rental company before booking") : c.oneWay ? tx("รับและคืนคนละสนามบิน มีค่าคืนต่างสาขา ไม่รวมในงบ ถามบริษัทเช่ารถก่อนจอง", "Different pickup and return airports: a one-way drop-off fee applies and is not in the budget, ask the rental company before booking") : tx("จองรถล่วงหน้า เลือกรับ-คืนสาขาสนามบินเดียวกัน (ไม่มีค่าคืนต่างสาขา)", "Book ahead and pick the same airport branch for return (no one-way fee)")}</li>
        <li>${tx("เช่า ETC card ที่เคาน์เตอร์ ถ้าจะใช้ทางด่วน", "Rent an ETC card at the counter if you will use expressways")}</li>
        <li>${c.mix ? tx("คืนรถที่สนามบินแล้วเที่ยวต่อด้วยรถไฟ: เติมน้ำมันให้เต็มถังก่อนคืนรถ", "Return the car at the airport and carry on by train: refuel to full before returning") : tx("เติมน้ำมันให้เต็มถังก่อนคืนรถ และคืนก่อนเวลาเช็คอินอย่างน้อย 3 ชม.", "Refuel to full before returning, and return at least 3 h before check-in")}</li>
        <li>${tx("ต้องมีใบขับขี่สากล (IDP แบบอนุสัญญาเจนีวา 1949) พร้อมใบขับขี่ไทยฉบับจริงและพาสปอร์ต IDP ใช้ได้ไม่เกิน 1 ปีนับจากวันออกและไม่เกิน 1 ปีนับจากวันเข้าญี่ปุ่น ขอ IDP ที่กรมการขนส่งทางบกก่อนเดินทาง", "You need an International Driving Permit (IDP, 1949 Geneva Convention format) together with your original Thai driving licence and passport. The IDP is valid for driving for at most 1 year from its issue date and at most 1 year from the day you enter Japan. Apply for it at the Department of Land Transport in Thailand before you travel.")}</li></ul>
      <p class="sub" style="margin:8px 0 0">${tx("เวลาขับเป็นค่าประมาณจากแผนที่ ไม่รวมรถติด/ฝน/หิมะ เผื่อเวลาเพิ่ม 20–30% ราคาทั้งหมดเป็นค่าประมาณ ควรเช็คอีกครั้ง", "Drive times are map-based estimates without traffic, rain or snow: add 20–30%. All prices are estimates, please re-check.")}</p>`;
    return sec(`🚗 ${tx("แผนขับรถ · รับ-คืนรถที่สนามบิน", "Self-drive plan · pick up and return at the airport")}`, "", body, 3); }
  function vPlan() {
    const p = cur();
    if (!p) return sec("ยังไม่ได้เลือกแพลน", "", `<p class="empty">ไปที่แท็บเลือกแพลน แล้วแตะการ์ดแพลนที่สนใจ</p><div class="actions"><button class="btn pri" data-act="tab" data-tab="pick">เลือกแพลน</button></div>`);
    let days = applyPassOpt(p, planDays(p)); if (p.mode !== "east" || curOpt(p) === "cur") days = applyTitlePass(p, days); if (S.day >= days.length) S.day = 0;
    const d = days[S.day];
    const passes = (p.passes || []).map(x => `<li><b>${E(x.name)}</b><span class="sub">${E(x.days)} · ผู้ใหญ่ <span class="price">${yen(x.adult)}</span></span><p>${E(x.note)}</p>${affPass(x.name)}</li>`).join("");
    const bases = (p.base || []).map(b => `<li><b>${E(b.area)}</b><span class="sub">${E(b.nights)}</span><p>${E(b.why)}</p>${b.hotelTip ? `<p class="sub">${E(b.hotelTip)}</p>` : ""}${affHotel(b.area)}</li>`).join("");
    const wl = warnList(p, days);
    const dayChips = days.map((x, i) => `<button class="dchip" aria-current="${i === S.day}" data-act="day" data-v="${i}"><b>D${i + 1}</b><span>${E(x.title)}</span>${passBadge2(x)}${x.optional && S.len === 6 ? `<em class="opt">ตัดได้ถ้า 5 วัน</em>` : ""}</button>`).join("");
    const pt = S.ptab || "days", ptabs = [["days", tx("แผนรายวัน", "Daily plan")], ["money", tx("งบและ Pass", "Budget & passes")], ["prep", tx("เตรียมตัว", "Prepare")], ["stay", tx("ที่พัก", "Stay")]];
    const ptabBar = `<div class="chips ptabs" role="tablist" aria-label="${esc(tx("หมวดของแผน", "Plan sections"))}">${ptabs.map(([k, l]) => `<button class="chip" role="tab" aria-selected="${pt === k}" aria-pressed="${pt === k}" data-act="ptab" data-v="${k}">${l}</button>`).join("")}</div>`;
    return `<header class="ph glass rv" style="--i:0" data-mode="${esc(p.mode)}">
        <div class="cover"><span class="kj" aria-hidden="true">${MODE_KJ[p.mode] || "旅"}</span><div class="label">${esc(MODE_NAME[p.mode])} · ${p.themes.map(t => esc(TH[t] || t)).join(" · ")}</div>
        <h1>${E(planTitle(p))}</h1></div><div class="ph-body"><p class="tl">${E(genLine(p, days, "tagline"))}</p>${!p.gen && !p.car && days.length !== (S.len || 6) ? `<p class="ap-warn" style="margin:6px 0">แพลนนี้ออกแบบไว้ ${days.length} วัน (คุณเลือก ${S.len || 6} วัน) จึงแสดงเป็น ${days.length} วัน ถ้าต้องการวันอื่น ดูแพลนที่ตรงจำนวนวันในรายการ หรือคัดลอกไปปรับในแท็บ "ทริปของฉัน"</p>` : ""}
        <dl class="facts">
          <div><dt>จำนวนวัน</dt><dd class="big">${days.length} วัน</dd></div>
          <div><dt>ค่าเดินทาง / ผู้ใหญ่</dt><dd class="big">${yen(planTrans(p, days).base || p.transportBudget?.adultJPY)}${p.nDays && days.length !== p.nDays && !p.car ? ` <small style="font-weight:400;font-size:11px">${esc(tx("ประมาณจากแพลน " + p.nDays + " วัน", "estimated for the " + p.nDays + "-day plan"))}</small>` : ""}</dd></div>
          ${(() => { const c = planCostNums(p), k = v => thb(Math.round(v / 100) * 100); return `<div class="wide"><dt>${tx("งบรวมต่อคน (ประมาณ)", "Total per person (estimate)")}</dt><dd class="big">~${k(c.avg)}</dd><dd class="sub">${tx(`ตั๋วบิน ${k(c.flight)} · โรงแรม ${k(c.hotel)} (2 คน/ห้อง) · เดินทาง อาหาร ค่าเข้า ${k(c.other)}`, `flights ${k(c.flight)} · hotel ${k(c.hotel)} (2 per room) · transport, food, entry fees ${k(c.other)}`)}</dd></div>`; })()}
          ${genLine(p, days, "who") ? `<div class="wide"><dt>${tx("เหมาะกับ", "Good for")}</dt><dd>${E(genLine(p, days, "who"))}</dd></div>` : ""}
          <div class="wide"><dt>${tx("วันไหนใช้ Pass", "Pass days")}</dt><dd>${p.car ? tx("ไม่ใช้ Pass — ขับรถเช่าทุกวัน", "No pass: self-drive every day") : passSummary(days)}</dd></div>
          <div class="wide"><dt>ฤดูที่ดีที่สุด</dt><dd>${E(genLine(p, days, "bestSeason"))}</dd></div>
          ${p.april ? `<div class="wide"><dt>${esc("เดือนเมษายน " + starStr(p.april.stars))}</dt><dd><b>${E(p.april.verdict)}</b><br>${E(p.april.bloom)}<br><span class="sub">${E(p.april.tips)}</span></dd></div>` : ""}
        </dl>
        <div class="actions">${p.car ? "" : lenCtl()}<button class="btn" data-act="tab" data-tab="pick">${ic("left","sm")}เปลี่ยนแพลน</button><button class="btn pri" data-act="useplan" data-id="${esc(p.id)}">ใช้แพลนนี้เป็นทริปของฉัน</button><button class="btn" data-act="shareplan">แชร์ลิงก์แพลนนี้</button><button class="btn" data-act="copyplan">คัดลอกสรุป (วางใน LINE)</button><button class="btn" data-act="shareimg">${tx("แชร์เป็นรูป", "Share as image")}</button><button class="btn" data-act="fav" data-id="${esc(p.id)}" aria-pressed="${isFav(p.id)}">${isFav(p.id) ? "♥ " + tx("บันทึกไว้แล้ว", "Saved") : "♡ " + tx("บันทึกแผนนี้", "Save this plan")}</button><button class="btn" data-act="printpage" data-v="short" title="ข้อความย่อ ประหยัดหน้ากระดาษ">พิมพ์/PDF แบบย่อ</button><button class="btn" data-act="printpage" data-v="full" title="มีรูปประกอบแต่ละจุดและรายละเอียดครบ">พิมพ์/PDF แบบเต็ม (มีรูป)</button></div>
      </div></header>
      ${ptabBar}
      ${pt === "days" ? `
      ${hubCard(days, "")}
      ${infoTrip(days)}
      <div class="stripw"><button type="button" class="sn l" data-act="stripgo" data-v="-1" aria-label="ก่อนหน้า">‹</button><button type="button" class="sn r" data-act="stripgo" data-v="1" aria-label="ถัดไป">›</button><div class="strip rv" style="--i:1" role="tablist" aria-label="เลือกวัน">${dayChips}</div></div>
      ${dayView(d, { p, i: S.day, days, act: "day", after: dayEditPanel(p, d), tag: (d.optional ? ` · <span class="tag warn">ตัดได้ถ้าไป 5 วัน</span>` : "") + (d.aiEdited ? ` · <span class="tag shu">ปรับเอง</span> <button class="btn sm" data-act="resetday" data-v="${esc(d.n)}">คืนค่าเดิม</button>` : "") })}
` : ""}
      ${pt === "money" ? `
      ${p.car ? carPlanCard(p) : planPassCmp(p, days) || passPlanCard(p, days)}
      ${passes ? sec(`${ic("train","sm")} Pass และตั๋ว`, "", `<ul class="xl">${passes}</ul>${p.transportBudget?.note ? `<p class="sub" style="margin:10px 0 0;font-size:13px;color:var(--ink-2);white-space:pre-line">${E(p.transportBudget.note)}</p>` : ""}`, 5) : ""}
      ${p.auto && !p.car ? apBanner() : ""}
      ${planBudgetCard(p, days)}
` : ""}
      ${pt === "prep" ? `
      ${packCard()}${p.car ? "" : walkCard(days) + lugCard(days)}${foodCard()}${icsCard()}
      ${sec(tx("ข้อควรรู้ก่อนจอง", "Know before you book"), `เฉพาะแพลนนี้ · ${MTH[S.month]}`, `${warnMonthChips()}${wl.out.length ? warnGroups(wl.out) : `<p class="empty">ไม่มีข้อควรรู้เฉพาะเดือนนี้</p>`}${wl.hidden ? `<p class="mp-note">ซ่อน ${wl.hidden} รายการที่ไม่เกี่ยวกับเดือนนี้หรือวันที่ตัดออก</p>` : ""}`, 7)}
      ${planSources(p, days)}
` : ""}
      ${pt === "stay" ? `
      ${p.car ? "" : myHotelCard() + areaCard(days)}
      ${bases ? sec(`${ic("bed","sm")} ที่พัก`, "", `<ul class="xl">${bases}</ul>${affNote()}`, 6) : ""}
` : ""}`;
  }

  function vCmp() {
    const max = Math.max(...PLANS.map(p => p.transportBudget?.adultJPY || 0), 1);
    const rows = PLANS.map(p => `<tr class="${p.id === S.planId ? "sel" : ""}">
      <td><button data-act="open" data-id="${esc(p.id)}"><i class="dot" data-mode="${esc(p.mode)}"></i>${E(planTitle(p))}</button><div style="font-size:12px;color:var(--muted)">${esc(MODE_NAME[p.mode])}</div></td>
      <td>${p.themes.map(t => esc(TH[t] || t)).join(", ")}</td>
      <td>${E((p.passes || []).map(x => x.name).join(" + ") || HB.ic)}</td>
      <td class="num">${yen(p.transportBudget?.adultJPY)}<div class="bar"><i style="width:${Math.round((p.transportBudget?.adultJPY || 0) / max * 100)}%"></i></div></td>
      <td>${E((p.base || []).map(b => b.area).join(" → "))}</td>
      <td>${E(pen(p, "bestSeason"))}</td></tr>`).join("");
    return sec("เทียบทุกแพลน", "ค่าเดินทางต่อผู้ใหญ่ 1 คน ตลอดทริป", `<div class="tblwrap"><table class="cmp"><thead><tr><th>แพลน</th><th>แนว</th><th>Pass</th><th style="text-align:right">ค่าเดินทาง</th><th>ที่พัก</th><th>ฤดูที่เหมาะ</th></tr></thead><tbody>${rows}</tbody></table></div>`, 0)
      + sec("เลือกแบบไหนดี", "", `<dl class="pairs">${((HB.id === "tokyo" ? GUIDE.decide : HUBDATA[HB.id].decide) || []).map(x => `<div><dt>${E(x.q)}</dt><dd>${E(x.a)}</dd></div>`).join("")}</dl>`, 1);
  }

  const XPASS = JSON.parse(document.getElementById("xpass").textContent);
  const XG = [
    ["main", "Pass หลักของทริป", "ตัวเลือกที่ควรตัดสินใจก่อน", ["jr-tokyo-wide-pass", "jr-east-pass", "greater-tokyo-pass"]],
    ["zone", "Pass เฉพาะโซน", "ถ้าเที่ยวโซนเดียวหลายวัน", ["tobu-nikko-pass-all-area", "tobu-nikko-pass-world-heritage", "tobu-kawagoe-discount-premium", "seibu-kawagoe-pass", "seibu-kawagoe-access-ticket", "seibu-1day-pass", "seibu-chichibu-free-ticket", "hakone-freepass", "fuji-hakone-pass", "enoshima-kamakura-freepass", "fujikyu-limited-express-free-pass", "fuji-five-lakes-passport"]],
    ["city", "ตั๋วเที่ยวในเมือง", "วันเที่ยวในโตเกียว", ["tokyo-subway-ticket", "metro-toei-common-1day", "tokyo-metro-24h", "toei-one-day", "tokyo-free-kippu", "keisei-skyliner-tst"]]];
  function xpassRow(p) {
    const conf = p.conf ? `<span class="tag ${p.conf === "high" ? "ok" : "warn"}">${E(p.conf === "high" ? "มั่นใจสูง" : p.conf === "medium" ? "กลาง" : "ต่ำ")}</span>` : "";
    const body = [p.sum && `<p>${E(p.sum)}</p>`, p.covT && `<p><b>ครอบคลุม</b> ${E(p.covT)}</p>`,
      (p.cover || []).filter(id => MOD[id]).length && `<p><b>เมืองในเพจที่ใช้ได้</b> ${p.cover.filter(id => MOD[id]).map(id => E(shortT(MOD[id]))).join(" · ")}</p>`,
      p.worth && `<p><b>คุ้มไหม</b> ${E(p.worth)}</p>`, p.pnote && `<p class="sub">${E(p.pnote)}</p>`, p.buy && `<p class="sub"><b>ซื้อที่</b> ${E(p.buy)}</p>`,
      p.fo && `<p class="sub">⚠ ขายเฉพาะนักท่องเที่ยวต่างชาติ (ต้องแสดงพาสปอร์ต)</p>`, p.cav && `<p class="sub">${E(p.cav)}</p>`,
      p.date && `<p class="sub">ตรวจข้อมูลเมื่อ ${E(p.date)}</p>`].filter(Boolean).join("");
    return `<details class="xpd"><summary><span class="xpn">${E(p.name.replace(/\s*\(.*$/, ""))}</span><span class="price">${E(p.price)}</span>${conf}<span class="sub xpv">${E(p.valid)}</span></summary><div class="xpb">${body}</div></details>`;
  }
  function xpassSec() {
    if (!XPASS.length) return "";
    const guide = `<ul class="plain xps">
      <li><b>ไปเมืองไกลติดกัน 3 วัน</b> (Nikko, Karuizawa, Gala Yuzawa, Mito, Atami, Kawaguchiko) → <b>Tokyo Wide Pass ¥16,000</b></li>
      <li><b>ไป Tohoku / Niigata / Nagano ไกล ≥ 2 วัน ภายใน 5 วัน</b> → <b>JR East Pass ¥35,000</b> (เปิดใช้ตั้งแต่สนามบินได้)</li>
      <li><b>ไปรถเอกชนใกล้ๆ 3–4 ที่ใน 5 วัน</b> (Nikko, Chichibu, Kawagoe, Takao) → <b>Greater Tokyo Pass ¥6,500</b> (1 ใบใช้ได้ไม่เกิน 8 คน — หลายคนซื้อ 2 กลุ่ม)</li>
      <li><b>เที่ยวในเมือง</b> → <b>Tokyo Subway Ticket ¥1,000/24 ชม.</b> หรือ Suica จ่ายตามเที่ยว</li>
      <li><b>ไปเมืองเดียว 1 วัน</b> → ซื้อตั๋วเดี่ยว หรือ Pass เฉพาะเมือง (Kawagoe, Chichibu ฯลฯ) มักถูกกว่า</li></ul>`;
    const groups = XG.map(([k, t, aside, ids], gi) => { const L = ids.map(id => XPASS.find(p => p.id === id)).filter(Boolean); return L.length ? sec(E(t), E(aside), L.map(xpassRow).join(""), gi + 1) : ""; }).join("");
    return sec("สรุป: เลือก Pass ยังไงดี", "เรียงตามความสำคัญ — แตะแต่ละ Pass เพื่อดูรายละเอียด", guide, 0) + groups;
  }
  function hubPassSec() {
    const yr = n => "¥" + n.toLocaleString("en-US"), cp = {}, cm = {};
    PLANS.forEach(p => (p.xpass || []).forEach(x => { cp[x] = (cp[x] || 0) + 1; }));
    Object.values(MOD).forEach(m => ((m.passes && m.passes.ok) || []).forEach(x => { cm[x] = (cm[x] || 0) + 1; }));
    const act = PASSCAT.filter(p => p.st === "active" && p.h.includes(HB.id)), sc = p => (cp[p.id] || 0) * 2 + (cm[p.id] || 0);
    const rec = act.filter(p => pType(p) !== 1 && ((cp[p.id] || 0) >= 2 || (cm[p.id] || 0) >= 3)).sort((a, b) => sc(b) - sc(a)).slice(0, 6);
    const city = act.filter(p => pType(p) === 1).sort((a, b) => sc(b) - sc(a) || (b.ck ? 1 : 0) - (a.ck ? 1 : 0)).slice(0, 2);
    const main = rec.slice(0, 3), zone = rec.slice(3);
    const lo = p => { const v = (p.p || []).map(r => r[1]).filter(x => typeof x === "number"); return v.length ? Math.min(...v) : null; };
    const dests = p => Object.values(MOD).filter(m => ((m.passes && m.passes.ok) || []).includes(p.id) && m.kind !== "arrival" && m.kind !== "departure").map(m => shortT(m).split(/[:：(（]/)[0].trim()).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 4);
    const dur = p => ((PASSTH[p.id] || {}).v || "").replace(/\s*[(（].*?[)）]/g, "").trim();
    const nm = p => p.n.replace(/\s*\(.*$/, "");
    const row = p => { const T = PASSTH[p.id] || {}, l = lo(p), d = dests(p), more = (p.p || []).length > 1 ? (p.p || []).slice(0, 4).map((r, i) => E(cutT((T.rows && T.rows[i]) || thT(r[0]), 30)) + " " + yenF(r[1])).join(" · ") : "";
      const body = [T.o && `<p class="sub"><b>ผู้ให้บริการ</b> ${E(T.o)}</p>`, d.length && `<p><b>ใช้ไปเที่ยว</b> ${d.map(E).join(" · ")}</p>`, more && `<p><b>ราคา</b>${more}</p>`, T.ex && `<p><b>ข้อจำกัด</b>${E(cutT(T.ex, 160))}</p>`, T.buy && `<p class="sub"><b>ซื้อที่</b> ${E(cutT(T.buy, 110))}</p>`,
        `<p class="sub">${p.ck ? tx("ตรวจกับหน้าทางการ ", "Checked on the official site ") + dIso(p.ck) + (ckOld(p.ck) ? tx(" เกิน 90 วันแล้ว เช็กราคาอีกครั้งก่อนซื้อ", ". That is over 90 days ago: check the price again before buying") : "") : "ยังไม่ได้ตรวจราคากับหน้าทางการ — เช็คก่อนซื้อ"}</p>`].filter(Boolean).join("");
      return `<details class="xpd"><summary><span class="xpn">${E(nm(p))}${T.d ? `<small style="display:block;font-weight:400;color:var(--ink-2);font-size:12.5px">${E(T.d)}</small>` : ""}</span><span class="price">${l == null ? "" : "เริ่ม " + yr(l)}</span><span class="sub xpv">${E(dur(p))}</span></summary><div class="xpb">${body}</div></details>`; };
    const bullets = main.map(p => { const d = dests(p), l = lo(p); return `<li><b>${d.length ? "ไป " + d.slice(0, 3).map(E).join(" / ") : "เที่ยวไกลหลายวัน"}${dur(p) ? " (" + E(dur(p)) + ")" : ""}</b> → <b>${E(nm(p))}${l ? " " + yr(l) : ""}</b>${(PASSTH[p.id] || {}).d ? " (" + E(PASSTH[p.id].d) + ")" : ""}</li>`; });
    bullets.push(`<li><b>เที่ยวในเมือง</b> → ${city.length ? city.map(p => `<b>${E(nm(p))}${lo(p) ? " " + yr(lo(p)) : ""}</b>`).join(" หรือ ") + " หรือ IC card จ่ายตามเที่ยว" : "<b>IC card</b> จ่ายตามเที่ยว"}</li>`, `<li><b>ไปเมืองเดียว 1 วัน</b> → ซื้อตั๋วเดี่ยว มักถูกกว่า Pass หลายวัน</li>`);
    const g = (t, a, l, i) => l.length ? sec(E(t), E(a), l.map(row).join(""), i) : "";
    return sec("สรุป: เลือก Pass ยังไงดี", "เฉพาะ Pass ที่ใช้กับแพลนของฐานนี้ — แตะแต่ละ Pass เพื่อดูรายละเอียด", `<ul class="plain xps">${bullets.join("")}</ul>`, 0)
      + g("Pass หลักของทริป", "ตัวเลือกที่ควรตัดสินใจก่อน", main, 1) + g("Pass เฉพาะโซน / รถไฟเอกชน", "ถ้าเที่ยวโซนเดียวหลายวัน", zone, 2) + g("ตั๋วเที่ยวในเมือง", "วันเที่ยวในเมือง", city, 3);
  }
  // ---------- emergency card + show-the-staff phrase card (Info tab). Only verified numbers: JNTO hotline and the Thai MFA 24 h call center were read on their official pages on 2026-12-02; 110/119 are the national police / fire-ambulance numbers.
  const EMERG = [
    { k: ["ตำรวจ", "Police"], n: "110", tel: "110", note: ["โทรฟรี ใช้ได้ทุกที่ในญี่ปุ่น", "Free, nationwide"] },
    { k: ["ดับเพลิง / รถพยาบาล", "Fire / ambulance"], n: "119", tel: "119", note: ["บอกว่า「救急です」(คิวคิว) เมื่อต้องการรถพยาบาล", "Say 「救急です」 (kyūkyū desu) for an ambulance"] },
    { k: ["สายด่วนนักท่องเที่ยว JNTO (24 ชม. ทุกวัน)", "JNTO Japan Visitor Hotline (24 h, every day)"], n: "050-3816-2787", tel: "+81-50-3816-2787", note: ["ภาษาอังกฤษ จีน เกาหลี ไม่มีภาษาไทย ช่วยเรื่องป่วย ภัยพิบัติ และข้อมูลท่องเที่ยว ไม่รับจองและไม่ต่อสาย 3 ฝ่าย", "English, Chinese, Korean (no Thai). Illness, disasters and sightseeing info; no bookings and no three-way interpreting"], src: "https://www.jnto.go.jp/projects/visitor-support/safetravelinfo.html" },
    { k: ["ศูนย์บริการกงสุล กระทรวงต่างประเทศไทย (Call Center 24 ชม.)", "Thai MFA consular call center (24 h)"], n: "+66 2 572 8442", tel: "+6625728442", note: ["โทรจากญี่ปุ่นกดรหัสประเทศไทย +66 แล้วตัด 0 หน้าเลขเขต", "From Japan dial +66 and drop the leading 0 of the area code"], src: "https://consular.mfa.go.th/th/index" }
  ];
  const EMB = [{ k: ["สถานกงสุลใหญ่ไทย โอซาก้า (เวลาทำการ)", "Royal Thai Consulate-General, Osaka (office hours)"], n: "06-6262-9226", tel: "+81-6-6262-9226", note: ["Bangkok Bank Bldg, 1-9-16 Kyutaro-machi, Chuo-ku, Osaka · จันทร์–ศุกร์ ไม่มีเบอร์นอกเวลาบนเว็บ", "Bangkok Bank Bldg, 1-9-16 Kyutaro-machi, Chuo-ku, Osaka · Mon–Fri, no after-hours line on the site"], src: "https://osaka.thaiembassy.org/en/" },
    { k: ["สถานกงสุลใหญ่ไทย ฟุกุโอกะ (เวลาทำการ)", "Royal Thai Consulate-General, Fukuoka (office hours)"], n: "092-739-9090", tel: "+81-92-739-9090", note: ["งานกงสุล โทรสอบถาม 15:30–17:30 · สำนักงาน 092-739-9088 · 2F Dai Ichi Myojo, 4-1-37 Tenjin, Chuo-ku, Fukuoka", "Consular line, phone enquiries 15:30–17:30 · office 092-739-9088 · 2F Dai Ichi Myojo, 4-1-37 Tenjin, Chuo-ku, Fukuoka"], src: "https://fukuoka.thaiembassy.org/en" },
    { k: ["สถานทูตไทย โตเกียว", "Royal Thai Embassy, Tokyo"], n: "", tel: "", note: ["ยังยืนยันเบอร์จากเว็บทางการไม่ได้ (เว็บสถานทูตเข้าไม่ได้ตอนตรวจ) ตอนฉุกเฉินให้โทรศูนย์กงสุล 24 ชม. ด้านบน", "Official site was unreachable when checked, so no number is shown. In an emergency use the 24 h consular call center above"] }];
  const printSafety = () => { // uses the same #printRoot mechanism as the plan print (global print CSS shows only #printRoot)
    const root0 = document.getElementById("printRoot"); if (root0) root0.remove();
    const row = e => `<li><b>${E(tx(e.k[0], e.k[1]))}</b>: ${E(e.n || "—")} <span class="m">${E(tx(e.note[0], e.note[1]))}</span></li>`;
    const body = `<h1>${E(tx("เบอร์ฉุกเฉินและประโยคยื่นให้พนักงานดู · ญี่ปุ่น", "Emergency numbers and show-the-staff phrases · Japan"))}</h1><p class="m">${E(tx("ข้อมูลอ่านจากหน้าทางการเมื่อ 2 ธ.ค. 2026 เบอร์อาจเปลี่ยน ประโยคเขียนโดย AI ยังไม่ได้ให้เจ้าของภาษาตรวจ · nihontabi.web.app", "Read from official pages on 2 Dec 2026, numbers can change. Phrases written by AI, not yet checked by a native speaker · nihontabi.web.app"))}</p><h2>${E(tx("เบอร์ฉุกเฉิน", "Emergency numbers"))}</h2><ul>${EMERG.concat(EMB).map(row).join("")}</ul>` + PHRASES.map(g => `<section><h2>${E(tx(g.g[0], g.g[1]))}</h2><ul>${g.l.map(x => `<li><div lang="ja" style="font-size:20px;font-weight:600">${E(x[2])}</div><div class="m">${E(tx(x[0], x[1]))}</div></li>`).join("")}</ul></section>`).join("");
    const root = document.createElement("div"); root.id = "printRoot"; root.className = "pfull"; root.innerHTML = body; document.body.appendChild(root);
    const done = () => { const r = document.getElementById("printRoot"); if (r) r.remove(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); setTimeout(() => { try { window.print(); } catch (e) { done(); } }, 50);
  };
  // Natural-disaster card (static text, no network). Facts from JNTO "Safety tips" (jnto.go.jp/safety-tips/eng/) pages, read 7 Dec 2026.
  const quakeBlock = () => {
    const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener nofollow">${E(t)}</a>`;
    const L = [
      [tx("ในโรงแรม/ที่พัก ป้องกันศีรษะและหลบใต้โต๊ะที่แข็งแรง", "In a hotel: protect your head and take shelter under a durable table"), ""],
      [tx("เมื่อสั่นหยุดแล้ว อย่ารีบวิ่งออกนอกอาคาร ในอาคารบางครั้งปลอดภัยกว่า ตรวจทางออก และทำตามคำแนะนำของที่พัก", "When the shaking stops, do not rush outside (indoors may be safer). Check the exits and follow your lodging's instructions"), ""],
      [tx("ในสถานที่ท่องเที่ยว/ห้าง/สถานี ป้องกันศีรษะ อยู่ในพื้นที่โล่งหรือใกล้เสาที่ไม่ล้ม ทำตามพนักงาน และอย่าอพยพด้วยลิฟต์ที่ยังไม่ยืนยันความปลอดภัย", "In sights, shops and stations: protect your head, stay in an open hall or near a sturdy pillar, follow staff, and do not evacuate by an elevator not confirmed safe"), ""],
      [tx("ในลิฟต์ กดทุกชั้นแล้วออกที่ชั้นที่ลิฟต์จอด ถ้าติดอยู่ให้กดปุ่มฉุกเฉิน", "In an elevator: press all floor buttons and get off where it stops. If stuck, press the emergency call button"), ""],
      [tx("ริมทะเลหรือริมแม่น้ำ อาจเกิดสึนามิ (เข้ามาทางแม่น้ำได้ และมาซ้ำหลายลูก) เมื่อสั่นหยุดให้อพยพขึ้นที่สูงหรือที่หลบภัยสึนามิ ดูคนรอบข้าง และอย่ากลับไปใกล้น้ำจนกว่าจะยกเลิกคำเตือน", "At the sea or a river: a tsunami may come (also up rivers, in repeated waves). When the shaking stops, evacuate to higher ground or a tsunami shelter, watch what people around you do, and stay away from the water until the warning is lifted"), ""]
    ].map(x => `<li style="margin:4px 0">${E(x[0])}</li>`).join("");
    return `<details class="ph" style="margin:10px 0 0"><summary style="cursor:pointer;font-weight:600">${E(tx("ภัยธรรมชาติ: แผ่นดินไหว ไต้ฝุ่น", "Earthquakes & typhoons"))}</summary>`
      + `<div style="margin:8px 0 0"><b>${E(tx("เมื่อเกิดแผ่นดินไหว", "During an earthquake"))}</b><ul style="margin:6px 0 0;padding-left:20px">${L}</ul>`
      + `<p class="sub" style="margin:8px 0 0">${E(tx("เมื่อมีสัญญาณเตือนแผ่นดินไหวล่วงหน้าทางทีวี วิทยุ หรือมือถือ ให้ใจเย็นและดูแลความปลอดภัยก่อน แม้ยังไม่รู้สึกสั่น", "If an Earthquake Early Warning sounds on TV, radio or your phone, stay calm and secure your safety first, even if you feel nothing yet"))}</p>`
      + `<p style="margin:10px 0 0"><b>${E(tx("ไต้ฝุ่นและคำเตือนอากาศ", "Typhoons and weather warnings"))}</b></p><p class="sub" style="margin:4px 0 0">${E(tx("ตรวจคำเตือนจากสำนักอุตุนิยมวิทยาญี่ปุ่น (JMA) หน้าภาษาอังกฤษ และทำตามคำสั่งอพยพของท้องถิ่น (ต้องใช้อินเทอร์เน็ต)", "Check warnings on the Japan Meteorological Agency (JMA) English page and follow local evacuation instructions (needs internet)"))}: ${A("https://www.jma.go.jp/bosai/#lang=en", "jma.go.jp/bosai/#lang=en")}</p>`
      + `<p style="margin:10px 0 0"><b>${E(tx("แอป Safety tips (สำนักงานการท่องเที่ยวญี่ปุ่น)", "Safety tips app (Japan Tourism Agency)"))}</b></p><p class="sub" style="margin:4px 0 0">${E(tx("แอปส่งการแจ้งเตือนแผ่นดินไหวล่วงหน้า สึนามิ และคำเตือนอากาศ มีผังอพยพและประโยคช่วยเหลือ รองรับภาษาไทย (iOS 13+/Android 5+) · เบอร์สายด่วน JNTO อยู่ด้านบน", "Pushes earthquake early warnings, tsunami and weather warnings, with an evacuation flowchart and helpful phrases. Thai supported (iOS 13+ / Android 5+). JNTO hotline is listed above"))} ${A("https://www.jnto.go.jp/safety-tips/eng/app.html", tx("หน้าทางการ", "official page"))}</p>`
      + `<p class="sub" style="margin:10px 0 0">${E(tx("แหล่งข้อมูล", "Sources"))}: ${A("https://www.jnto.go.jp/safety-tips/eng/index.html", "jnto.go.jp/safety-tips")} · ${A("https://www.jnto.go.jp/safety-tips/eng/emergency/earthquake/e04.html", "e04")} · ${A("https://www.jnto.go.jp/safety-tips/eng/emergency/earthquake/e05.html", "e05")} · ${A("https://www.jnto.go.jp/safety-tips/eng/emergency/earthquake/e07.html", "e07")} · ${A("https://www.jnto.go.jp/safety-tips/eng/emergency/earthquake/e09.html", "e09")} · ${A("https://www.jnto.go.jp/safety-tips/eng/emergency/tsunami/t03.html", "t03")} · ${A("https://www.jma.go.jp/bosai/#lang=en", "JMA")} · ${E(tx("อ่านเมื่อ 7 ธ.ค. 2026", "read 7 Dec 2026"))}</p></div></details>`;
  };
  const safetySec = () => {
    const r = EMERG.map(e => `<div><dt>${E(tx(e.k[0], e.k[1]))}</dt><dd><a class="btn pri" style="display:inline-block;padding:6px 12px;margin-right:8px" href="tel:${e.tel}">${E(e.n)}</a><span class="sub">${E(tx(e.note[0], e.note[1]))}</span>${e.src ? ` <a href="${e.src}" target="_blank" rel="noopener nofollow" class="sub">${tx("ที่มา", "source")}</a>` : ""}</dd></div>`).join("");
    const emb = EMB.map(e => `<div><dt>${E(tx(e.k[0], e.k[1]))}</dt><dd>${e.tel ? `<a class="btn" style="display:inline-block;padding:6px 12px;margin-right:8px" href="tel:${e.tel}">${E(e.n)}</a>` : ""}<span class="sub">${E(tx(e.note[0], e.note[1]))}</span>${e.src ? ` <a href="${e.src}" target="_blank" rel="noopener nofollow" class="sub">${tx("ที่มา", "source")}</a>` : ""}</dd></div>`).join("");
    return sec(`${ic("warn", "sm")} ${tx("เบอร์ฉุกเฉินในญี่ปุ่น", "Emergency contacts in Japan")}`, tx("เปิดได้แม้ไม่มีเน็ต", "Works offline once loaded"), `<dl class="pairs">${r}${emb}</dl>${quakeBlock()}<div class="actions no-print" style="margin-top:8px"><button class="btn" data-act="printsafety">${E(tx("พิมพ์ / เซฟเป็น PDF (เบอร์ฉุกเฉิน + ประโยค)", "Print / save as PDF (emergency numbers + phrases)"))}</button></div><p class="sub" style="margin:8px 0 0">${E(tx("ข้อมูลอ่านจากหน้าทางการเมื่อ 2 ธ.ค. 2026 เบอร์อาจเปลี่ยน ควรเช็คอีกครั้งก่อนเดินทาง ถ้าไม่ได้ต่อสายภาษาไทย ให้บอกสถานที่ที่อยู่และคำว่า 「タイ人です」 (เป็นคนไทย)", "Read from the official pages on 2 Dec 2026. Numbers can change, re-check before you go. If nobody speaks Thai, say where you are and 「タイ人です」 (I am Thai)."))}</p>`, 0, "sec-safety");
  };
  const PHRASES = [
    { g: ["อาหารและร้านอาหาร", "Food and restaurants"], l: [
      ["ฉันแพ้ถั่ว/นัท", "I am allergic to nuts", "私はナッツ類にアレルギーがあります。"],
      ["ฉันแพ้กุ้งและปู", "I am allergic to shrimp and crab", "私はエビ・カニにアレルギーがあります。"],
      ["ฉันแพ้ไข่", "I am allergic to eggs", "私は卵にアレルギーがあります。"],
      ["ฉันแพ้นมและผลิตภัณฑ์จากนม", "I am allergic to milk and dairy", "私は乳製品にアレルギーがあります。"],
      ["ฉันกินหมูไม่ได้ ถ้ามีน้ำซุปหรือน้ำมันหมูผสมอยู่ ช่วยบอกด้วย", "I cannot eat pork. Please tell me if pork broth or lard is used", "豚肉は食べられません。豚のだしや豚の油が入っていたら教えてください。"],
      ["ฉันเป็นมุสลิม กินหมูและแอลกอฮอล์ไม่ได้ (รวมถึงมิรินและเหล้าปรุงอาหาร)", "I am Muslim. I cannot eat pork or alcohol (including mirin and cooking sake)", "私はムスリムです。豚肉とアルコール（みりん・料理酒を含む）は食べられません。"],
      ["ฉันกินมังสวิรัติ ไม่กินเนื้อสัตว์ทุกชนิด รวมถึงปลาและน้ำซุปปลา (ดาชิ)", "I am vegetarian. I do not eat any meat, including fish and fish stock (dashi)", "私はベジタリアンです。魚や魚のだしを含め、肉類は一切食べられません。"],
      ["ฉันกินของดิบไม่ได้", "I cannot eat raw food", "生ものは食べられません。"],
      ["ขอไม่เผ็ด", "Not spicy, please", "辛くしないでください。"],
      ["ขอน้ำเปล่า", "Water, please", "お水をください。"],
      ["เช็คบิลด้วย", "The bill, please", "お会計をお願いします。"],
      ["จ่ายด้วยบัตรเครดิตได้ไหม", "Can I pay by credit card?", "クレジットカードは使えますか？"]
    ] },
    { g: ["เดินทางและที่พัก", "Getting around and hotels"], l: [
      ["ฉันอยากไปที่นี่ (ชี้แผนที่) ไปยังไง", "I want to go here (show the map). How do I get there?", "ここへ行きたいです。行き方を教えてください。"],
      ["สถานีรถไฟอยู่ที่ไหน", "Where is the station?", "駅はどこですか？"],
      ["ห้องน้ำอยู่ที่ไหน", "Where is the toilet?", "トイレはどこですか？"],
      ["ฝากกระเป๋าไว้ก่อนเช็คอินได้ไหม", "Can you keep my luggage before check-in?", "チェックインの前に荷物を預かってもらえますか？"]
    ] },
    { g: ["รถเช่าและการขับรถ", "Rental car and driving"], l: [
      ["เติมน้ำมันธรรมดาเต็มถังด้วย", "Regular gasoline, full tank, please", "レギュラー満タンでお願いします。"],
      ["ตอนคืนรถต้องเติมน้ำมันเต็มถังไหม", "Do I have to return the car with a full tank?", "返却のとき、満タン返しが必要ですか？"],
      ["ขอเช่าบัตร ETC (ทางด่วน)", "I would like to rent an ETC card", "ETCカードを借りたいです。"],
      ["ปั๊มน้ำมันอยู่ที่ไหน", "Where is the gas station?", "ガソリンスタンドはどこですか？"],
      ["รถของฉันเสีย", "My car broke down", "車が故障しました。"],
      ["จอดรถตรงนี้ได้ไหม", "Can I park here?", "ここに駐車してもいいですか？"],
      ["ที่จอดรถนี้คิดค่าจอดเท่าไร", "How much is parking here?", "この駐車場はいくらですか？"],
      ["ฉันเกิดอุบัติเหตุ ขอติดต่อตำรวจและบริษัทรถเช่า", "I had an accident. I need to contact the police and the rental company", "事故にあいました。警察とレンタカー会社に連絡したいです。"]
    ] },
    { g: ["ช้อปปิ้ง", "Shopping"], l: [
      ["ขอคืนภาษี (Tax Free) นี่คือพาสปอร์ต", "Tax free, please. Here is my passport", "免税でお願いします。パスポートです。"],
      ["ขอใบเสร็จด้วย", "A receipt, please", "領収書をください。"]
    ] },
    { g: ["ป่วย ของหาย ฉุกเฉิน", "Illness, lost items, emergencies"], l: [
      ["ฉันไม่สบาย อยากไปโรงพยาบาล", "I feel sick. I want to go to a hospital", "具合が悪いです。病院に行きたいです。"],
      ["กรุณาเรียกรถพยาบาล", "Please call an ambulance", "救急車を呼んでください。"],
      ["ฉันทำกระเป๋าสตางค์หาย", "I lost my wallet", "財布をなくしました。"],
      ["ฉันทำพาสปอร์ตหาย", "I lost my passport", "パスポートをなくしました。"],
      ["ฉันพูดภาษาญี่ปุ่นไม่ได้ มีใครพูดภาษาอังกฤษได้ไหม", "I do not speak Japanese. Does anyone speak English?", "日本語が話せません。英語を話せる方はいますか？"]
    ] }
  ];
  // Halal / vegetarian card (static text + official links). Facts and links checked 14 Dec 2026 on JNTO (japan.travel) and the airport operators' own pages; Halal Gourmet Japan is a private site that JNTO lists.
  const dietBlock = () => {
    const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener nofollow">${E(t)}</a>`, li = (th, en) => `<li style="margin:4px 0">${E(tx(th, en))}</li>`;
    return `<details class="ph" id="dietCard" style="margin:10px 0 0"><summary style="cursor:pointer;font-weight:600">${E(tx("อาหารฮาลาล มังสวิรัติ/เจ และห้องละหมาด", "Halal, vegetarian food and prayer rooms"))}</summary><ul style="margin:8px 0 0;padding-left:20px">`
      + li("น้ำซุปดาชิทำจากปลา ซุปและซอสส่วนใหญ่มีเนื้อสัตว์หรือปลา ตอนสั่งให้บอกทุกอย่างที่ไม่กิน (ใช้ประโยคด้านบน)", "Dashi is fish stock, and most soups and sauces contain meat or fish: name everything you avoid when you order (phrases above)")
      + li("สำหรับมุสลิม: มิริน เหล้าปรุงอาหาร และซีอิ๊วใช้กันทั่วไป มิโซะบางชนิดมีแอลกอฮอล์ ขนมปังและขนมอาจมีเจลาตินหรือไขมันสัตว์ ร้านที่เขียนว่า Muslim-friendly อาจใช้ครัวร่วมและขายแอลกอฮอล์", "For Muslims: mirin, cooking sake and soy sauce are everyday seasonings, some miso contains alcohol, breads and sweets can contain gelatin or animal fat, and \"Muslim-friendly\" places may share a kitchen and serve alcohol")
      + li("ดูสัญลักษณ์รับรอง: ฮาลาล เช่น Japan Muslim Association, Halal Japan Business Association · มังสวิรัติ เช่น Japan Vegetarian Association, VegeProject Japan, Japan Vegan Society", "Look for certification marks: halal (e.g. Japan Muslim Association, Halal Japan Business Association), vegetarian (e.g. Japan Vegetarian Association, VegeProject Japan, Japan Vegan Society)")
      + li("อาหารวัด (โชจินเรียวริ) ดั้งเดิมไม่มีเนื้อสัตว์ ไม่ใส่กระเทียมและหัวหอม แต่บางวัดใช้นม ถามก่อน หากินได้ส่วนใหญ่ที่วัดและที่พักในวัด", "Temple food (shojin ryori) is traditionally meat-free without garlic or onion, but some temples use dairy: ask first. It is mostly served at temples and temple lodgings")
      + li("ห้องละหมาด: นาริตะ (อาคาร 1–3) ฮาเนดะ (อาคาร 2 และ 3 อาคาร 1 ไม่มี) ชิโตเสะ (อาคารระหว่างประเทศ ชั้น 2) นาฮะ (ชั้น 4) สนามบินอื่นดูหน้ารวมของ JNTO เวลาเปิดอาจเปลี่ยน ตรวจก่อนไป", "Prayer rooms: Narita (Terminals 1-3), Haneda (Terminals 2 and 3; none in Terminal 1), New Chitose (international terminal, 2F), Naha (4F); other airports: see the JNTO list. Hours can change, check before you go")
      + `</ul><p class="sub" style="margin:8px 0 0">${E(tx("ค้นร้าน", "Find restaurants"))}: ${A("https://www.halalgourmet.jp/", "Halal Gourmet Japan")} · ${A("https://www.japan.travel/en/gastronomy/restaurant-search/", tx("เว็บค้นร้านที่ JNTO รวมไว้ (มังสวิรัติ/ฮาลาล)", "JNTO restaurant search links (vegetarian/halal)"))}</p>`
      + `<p class="sub" style="margin:6px 0 0">${E(tx("แหล่งข้อมูล (ตรวจ ธ.ค. 2026)", "Sources (checked Dec 2026)"))}: ${A("https://www.japan.travel/en/plan/muslim-travelers/", "JNTO Muslim travelers")} · ${A("https://www.japan.travel/en/my/muslim-guide/salat-information/", "JNTO Salat information")} · ${A("https://www.japan.travel/en/guide/vegetarian-guide/", "JNTO vegetarian guide")} · ${A("https://www.narita-airport.jp/en/service/other/prayer/", "Narita")} · ${A("https://tokyo-haneda.com/en/service/facilities/prayer_room.html", "Haneda")} · ${A("https://www.hokkaido-airports.com/rd_newchitose/en/service/other/chapel/", "New Chitose")} · ${A("https://www.naha-airport.co.jp/en/service/others/prayer_room/", "Naha")}</p></details>`;
  };
  const phraseSec = () => sec(`${ic("book", "sm")} ${tx("ประโยคยื่นให้พนักงานดู (ไทย → ญี่ปุ่น)", "Show-the-staff phrases (Thai → Japanese)")}`, tx("ตัวใหญ่ ยื่นหน้าจอได้เลย", "Large text, just show the screen"),
    `<p class="sub" style="margin:0 0 8px">${E(tx("ประโยคมาตรฐานที่เขียนโดย AI ยังไม่ได้ให้เจ้าของภาษาตรวจ ถ้าเรื่องสำคัญ (แพ้อาหารรุนแรง ยา) ให้ยืนยันซ้ำกับคนญี่ปุ่นหรือล่ามอีกครั้ง", "Standard phrases written by AI and not yet checked by a native speaker. For anything serious (severe allergy, medicine) confirm again with a Japanese speaker or interpreter."))}</p>` +
    PHRASES.map(g => `<details class="ph" style="margin:6px 0"><summary style="cursor:pointer;font-weight:600">${E(tx(g.g[0], g.g[1]))} <span class="sub">(${g.l.length})</span></summary>${g.l.map(x => `<div style="margin:10px 0;padding:10px 12px;border:1px solid var(--line,rgba(128,128,128,.25));border-radius:12px"><div lang="ja" style="font-size:22px;line-height:1.5;font-weight:600">${E(x[2])}</div><div class="sub" style="margin-top:4px">${E(tx(x[0], x[1]))}</div></div>`).join("")}</details>`).join("") + dietBlock(), 1, "sec-safety");
  // ---------- "help add a photo" card (Info tab): lists sight-like stops of this hub without a photo; the contributor uploads to Wikimedia Commons (their own photo, CC BY-SA) and sends the file link through the report channel for the owner to check. Nothing is added to the site automatically.
  const NOT_SIGHT = /เรือ|สนามบิน|ขับรถ|บัส|ข้าว|ที่พัก|ค้างคืน|การแสดง|ช่วง|ขบวน|ถึง |กลับ|เช็ค|รถไฟ|แท็กซี่|airport|ferry|check|bus stop/i;
  const NOT_SIGHT_START = /^(jr|station|สถานี|ร้าน|มื้อ|lunch|dinner|breakfast|hotel|โรงแรม|check|เช็ค|กลับ|return|เดิน|walk|ออก|shinkansen|limited|ขึ้น|นั่ง|ไป|ถึง|ฝาก|ซื้อ|กิน|ชิม|พัก|ช้อป|เที่ยว)/;
  const missingStops = () => { if (!PHR) return []; const seen = new Set(), out = []; Object.values(MOD).forEach(m => ((m.day && m.day.stops) || []).forEach(st => { const n = st && st.name; if (!n || seen.has(n)) return; seen.add(n); if (n.length < 4 || phOf(n) || NOT_SIGHT.test(n) || NOT_SIGHT_START.test(n.toLowerCase())) return; out.push({ n, m: m.id, star: st.star ? 1 : 0 }); })); return out.sort((a, b) => b.star - a.star); };
  const photoHelpSec = () => {
    const L = missingStops(); if (!L.length) return "";
    const off = ((+S.phoff || 0) % Math.max(1, Math.ceil(L.length / 8))) * 8, show = L.slice(off, off + 8), pk = S.phpick && L.find(x => x.n === S.phpick);
    const chips = show.map(x => `<button class="chip" data-act="phpick" data-v="${esc(x.n)}" aria-pressed="${S.phpick === x.n}">${E(x.n.length > 48 ? x.n.slice(0, 46) + "…" : x.n)}</button>`).join("");
    const form = pk ? `<div style="margin-top:10px"><p class="sub" style="margin:0 0 6px">${E(tx("จุดที่เลือก", "Selected stop"))}: <b>${E(pk.n)}</b></p><div class="actions" style="align-items:center"><a class="btn" href="https://commons.wikimedia.org/wiki/Special:UploadWizard" target="_blank" rel="noopener">${E(tx("1) อัปโหลดรูปที่ Wikimedia Commons", "1) Upload at Wikimedia Commons"))}</a></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><input class="inp" id="phUrl" type="url" placeholder="https://commons.wikimedia.org/wiki/File:..." style="flex:1;min-width:200px"><button class="btn pri" data-act="phsend">${E(tx("2) ส่งลิงก์ให้ตรวจ", "2) Send the link for review"))}</button></div><p class="sub" id="phMsg" style="margin:6px 0 0"></p></div>` : "";
    return sec(`${ic("map", "sm")} ${tx("ช่วยเพิ่มรูปให้จุดเที่ยว", "Help add a photo")}`, tx("ยังไม่มีรูปของจุดเหล่านี้", "These stops have no photo yet"),
      `<p class="sub" style="margin:0 0 8px">${E(tx("ถ้าคุณมีรูปถ่ายเอง (ไม่ใช่รูปที่โหลดมา) ของจุดไหนด้านล่าง อัปโหลดขึ้น Wikimedia Commons ด้วยใบอนุญาต CC BY-SA แล้วส่งลิงก์ไฟล์มาให้ตรวจ เจ้าของเว็บจะดูว่าเป็นสถานที่จริงและใบอนุญาตถูกต้องก่อนใช้ ต้องเข้าสู่ระบบ Google เพื่อส่ง", "If you have your own photo (not a downloaded one) of a stop below, upload it to Wikimedia Commons under CC BY-SA and send the file link. The site owner checks the place and licence before using it. Google sign-in is needed to send."))}</p><div class="chips">${chips}</div>${L.length > 8 ? `<div class="actions" style="margin-top:6px"><button class="btn sm" data-act="phmore">${E(tx("ดูจุดอื่น", "Show others"))}</button></div>` : ""}${form}`, 2);
  };
  // Info page: on a phone one sub-tab at a time (emergency first); wide screens keep the long page
  const infoView = () => {
    if (!MOB()) return safetySec() + phraseSec() + vInfo() + photoHelpSec() + eventsCalendar();
    const T = [["emg", tx("ฉุกเฉิน", "Emergency")], ["phr", tx("ประโยค", "Phrases")], ["pass", tx("Pass", "Passes")], ["more", tx("งานและอื่นๆ", "Events and more")]];
    const k = T.some(x => x[0] === S.itab) ? S.itab : "emg";
    const bar = `<div class="itabs" role="tablist" aria-label="${esc(tx("หมวดข้อมูล", "Info sections"))}">${T.map(([v, l]) => `<button class="chip" role="tab" aria-selected="${k === v}" aria-pressed="${k === v}" data-act="itab" data-v="${v}">${E(l)}</button>`).join("")}</div>`;
    return bar + (k === "emg" ? safetySec() : k === "phr" ? phraseSec() : k === "pass" ? vInfo() : eventsCalendar() + photoHelpSec());
  };
  function vInfo() {
    if (HB.id !== "tokyo") return hubPassSec();
    return xpassSec() + (GUIDE.sections || []).map((g, i) => sec(E(g.title), E(g.aside || ""), `<dl class="pairs">${g.items.map(x => `<div><dt>${E(x.k)}</dt><dd>${E(x.v)}</dd></div>`).join("")}</dl>`, i)).join("")
;
  }

  document.addEventListener("change", e => { if (e.target && e.target.id === "lq") { S.lq = e.target.value; render(); } if (e.target && e.target.id === "impPlan" && e.target.value) importPlan(e.target.value); });
  const igSync = (e, on) => { const el = e.target.closest && e.target.closest("[data-ig]"); if (!el) return; const wrap = el.closest(".igwrap"); if (!wrap) return; if (on && innerWidth > 760) wrap.querySelectorAll(".ign.on,.igpin.on").forEach(x => { if (x !== el) x.classList.remove("on"); }); const ids = el.dataset.ig.split(","); wrap.querySelectorAll(".ign,.igpin[data-ig]").forEach(x => { if (x === el) return; const m = x.dataset.ig.split(",").some(i => ids.includes(i)); x.classList.toggle("hl", on && m); }); };
  document.addEventListener("change", e => { const el = e.target; if (!el || !el.matches) return; if (el.matches("[data-tgthr]")) S.tgthr = Math.round(+el.value) || 0; else if (el.matches("[data-tgmonth]")) S.tgm = el.value; else if (el.matches("[data-tgdirect]")) S.tgd = el.checked; });
  document.addEventListener("change", e => { const el = e.target, D = el && el.dataset; if (D && D.flt) { S.flt = Object.assign({}, S.flt, { [D.flt]: el.value }); save(); render(); } else if (D && D.fd) { S.fd = Object.assign({}, S.fd, { [D.fd]: D.fd === "a" ? el.value : +el.value }); save(); render(); } });
  document.addEventListener("change", e => { const el = e.target; if (el && el.matches && el.matches("select[data-mg]")) { const c = document.querySelector(`#app .chips[data-mg="${el.dataset.mg}"]`), b = c && c.querySelectorAll(":scope > button[data-act]")[+el.value]; if (b) b.click(); return; } if (el && el.matches && el.matches("select[data-mt]")) { const v = el.value, act = document.querySelector("#app .actions.mpx2"); if (!act || !v) return; const press = sel => { const b = act.querySelector(sel); if (b) b.click(); }; if (el.dataset.mt === "add") press(`button[data-act="addday"][data-id="${v === "arr" ? "arrival" : "departure"}"]`); else { if (v === "copy") { press('button[data-act="copytrip"]'); miniToast(tx("คัดลอกสรุปแล้ว ส่งให้เพื่อนได้เลย", "Summary copied")); } else if (v === "code") press('button[data-act="shrtoggle"]'); else if (v === "imp") press('button[data-act="imptoggle"]'); else if (v === "ps") press('button[data-act="printpage"][data-v="short"]'); else if (v === "pf") press('button[data-act="printpage"][data-v="full"]'); } el.value = ""; return; } if (el && el.matches && el.matches("select[data-mfm]")) { const b = [...document.querySelectorAll('#app [data-act="fmon"]')].find(x => x.dataset.v === el.value); if (b) b.click(); return; } if (el && el.matches && el.matches("select[data-mpc]")) { const v = el.value, i = v.indexOf("|"), a2 = v.slice(0, i), v2 = v.slice(i + 1), b = [...document.querySelectorAll('#app .kmapcard [data-act]')].find(x => x.dataset.act === a2 && (x.dataset.v || "") === v2); if (b) b.click(); return; } if (el && el.matches && el.matches("select[data-mp]")) { const k = el.dataset.mp, v = el.value, act = document.querySelector("#app header.ph .actions"); if (!act || !v) return; const press = sel => { const b = act.querySelector(sel); if (b) b.click(); }; if (k === "len") press(`button[data-act="len"][data-v="${v}"]`); else { if (v === "share") { press('button[data-act="shareplan"]'); miniToast(tx("แชร์ลิงก์แพลนนี้", "Share link")); } else if (v === "copy") { press('button[data-act="copyplan"]'); miniToast(tx("คัดลอกสรุปแล้ว วางใน LINE ได้เลย", "Summary copied")); } else if (v === "img") press('button[data-act="shareimg"]'); else if (v === "ps") press('button[data-act="printpage"][data-v="short"]'); else if (v === "pf") press('button[data-act="printpage"][data-v="full"]'); el.value = ""; } return; } if (el && el.matches && el.matches("select[data-mk]")) { const k = el.dataset.mk, a = el.dataset.ma, v = el.value; if (k === "lt") { fireAct("ltall"); if (v) fireAct("lt", v); } else if (a === "apset") { if (k === "over") { if (v !== el.dataset.mcur) fireAct("apset", "over:1"); } else fireAct("apset", k + ":" + v); } else fireAct(a, v); return; } if (el && el.matches && el.matches("select[data-msel]")) { const fire = (a, v) => { const x = document.createElement("button"); x.dataset.act = a; if (v != null) x.dataset.v = v; document.body.appendChild(x); x.click(); x.remove(); }, k = el.dataset.msel, v = el.value; if (k === "month") { if (v === "all") { if (!S.mall) fire("mall"); } else fire("month", v); } else if (k === "theme") { fire("themeall"); if (v) fire("themes", v); } else if (k === "len") fire("len", v); return; } if (el && el.matches && el.matches("[data-spcap]")) { S.spcap = Math.min(1e9, Math.max(0, Math.round(+el.value) || 0)); if (!Number.isFinite(S.spcap)) S.spcap = 0; render(); return; } if (!el || !el.matches || !el.matches("[data-tstart]")) return; S.tstart = el.value || ""; render(); wxLoad(); });
  document.addEventListener("input", e => { const el = e.target; if (!el || !el.matches || !el.matches("[data-sslider]")) return; S.sdate = +el.value; const l = document.getElementById("seaDateL"); if (l) l.textContent = doyLab(S.sdate); const t = document.getElementById("seaTbl"); if (t) t.innerHTML = seaTable(); try { if (SMAP && SMAP.ready) SMAP.map.getSource("st").setData(seaFeatures(S.sk, S.sdate)); } catch (x) { } });
  document.addEventListener("focusin", e => { const el = e.target; if (el && el.matches && el.matches("[data-selall]")) el.select(); });
  document.addEventListener("mouseover", e => igSync(e, true)); document.addEventListener("mouseout", e => igSync(e, false));
  document.addEventListener("click", e => {
    if (!e.target.closest(".ign,.igpin,.igpop")) { document.querySelectorAll(".ign.on,.igpin.on").forEach(x => x.classList.remove("on")); document.querySelectorAll(".igpop").forEach(x => { x.hidden = true; }); }
    const t = e.target.closest("[data-act]"); if (!t) return;
    const a = t.dataset.act, v = t.dataset.v;
    if (a === "tab") return go(t.dataset.tab);
    if (a === "hmv") { S.hmv = v; S.__fitOff = true; return render(); }
    if (a === "hpmore") { S.hpmore = !S.hpmore; return render(); }
    if (a === "hpass") { S.__fitOff = false; S.hpass = v || null; if (v) { const pv = passView(HB.id, v); if (pv) S.hmv = pv; } if (HB.id !== "tokyo") S.pcat = v ? "p:" + v : (String(S.pcat).startsWith("p:") ? "all" : S.pcat); render(); return loadOthers(); }
    if (a === "pprev") { S.pprev = S.pprev === t.dataset.id ? null : t.dataset.id; return render(); }
    if (a === "setbase") { if (!HUBCFG[v] || v === HB.id) return; return switchBase(v, t.dataset.keep || "pick"); }
    if (a === "expand") { t.classList.toggle("open"); return; }
    if (a === "hub") { if (HUBCFG[v] && v !== HB.id) return switchBase(v, "pick"); if (v && HUBDATA[v] && HUBDATA[v]._stub) { try { __fill(v, JSON.parse(__xhr("data/hubmap_" + v + ".json")), undefined, "hubmap_" + v); } catch (e) { } } S.hub = S.hub === v ? "" : v; S.hpass = null; S.pprev = null; S.hmv = null; return render(); }
    if (a === "pgrp") { S.pgrp = v; return render(); }
    if (a === "pgall") { S.pgall = !S.pgall; return render(); }
    if (a === "pallen") { S.pallen = v ? 1 : 0; return render(); }
    if (a === "pghub") { S.pghub = v || ""; return render(); }
    if (a === "hubpass") { S.pghub = v; S.pgrp = "all"; return go("info"); }
    if (a === "mode") { S.mode = v; return render(); }
    if (a === "cmon") { S.cm = +v; S.cday = null; return render(); }
    if (a === "cday") { S.cday = +v; return render(); }
    if (a === "pmore") { S.pexp = S.pexp || {}; S.pexp[v] = !S.pexp[v]; return render(); }
    if (a === "shifttime") { if (+v) userEditDay({ t: "shift", v: +v }); return; }
    if (a === "stoprm") { const p = cur(), d = p && applyPassOpt(p, planDays(p))[S.day], s = d && (d.stops || [])[+v]; if (s && d.stops.length > 1) userEditDay({ t: "rm", g: s.gps || "", i: +v }); return; }
    if (a === "dpgo") { S.dpMode = v; S.dpDay = S.day; S.dpick = ""; return go("lib"); }
    if (a === "dpcancel") { S.dpMode = null; S.day = S.dpDay || 0; return go("plan"); }
    if (a === "clayer") { S.clayer = v; S.pcity = null; S.pspoke = null; return render(); }
    if (a === "kfilt") { S.kfilt = v && S.kfilt !== v ? v : null; S.pcity = null; S.pspoke = null; return render(); }
    if (a === "ipage") { S.ipage = (S.ipage || 0) + Number(v); S.pspoke = null; return render(); }
    if (a === "pspoke") { S.pspoke = S.pspoke === t.dataset.id ? null : t.dataset.id; return render(); }
    if (a === "cview") { S.cview = v; return render(); }
    if (a === "citytog") { S.copen = S.copen || {}; S.copen[v] = !S.copen[v]; return render(); }
    if (a === "cmore") { S.cexp = S.cexp || {}; S.cexp[v] = !S.cexp[v]; return render(); }
    if (a === "hcity") { S.hcity = v; return render(); }
    if (a === "hsel") { const [cid, i] = String(v).split("|"), c = HOTELS.cities.find(x => x.id === cid), h = c && c.items[+i]; if (!h) return; S.hsel = S.hsel || {}; if (S.hsel[cid] === h.n) delete S.hsel[cid]; else S.hsel[cid] = h.n; save(); return render(); }
    if (a === "vmore") { S.vexp = S.vexp || {}; S.vexp[v] = !S.vexp[v]; return render(); }
    if (a === "dpnear") { S.dpNear = S.dpNear === false; return render(); }
    if (a === "dpdone") { S.dpMode = null; S.dpick = ""; return render(); }
    if (a === "dppick") { const id = t.dataset.id, m = MOD[id]; if (!m) return; S.day = S.dpDay || 0;
      if (S.dpMode === "swap") { S.tab = "plan"; S.dpMode = null; S.dpick = ""; userEditDay({ t: "swap", m: m.id }); window.scrollTo({ top: 0 }); return; }
      S.dpick = id; return go("plan"); }
    if (a === "dpadd") { const m = MOD[S.dpick]; if (!m) return; const st = (m.day.stops || []).concat(m.more || [])[+v]; if (st) userEditDay({ t: "add", m: m.id, g: st.gps || "", i: +v }); return; }
    if (a === "cstyle") { S.cs = v; return render(); }
    if (a === "passopt") { S.passOpt = v; return render(); }
    if (a === "themeall") { S.themes = []; return render(); }
    if (a === "themes") { S.themes = S.themes.includes(v) ? S.themes.filter(x => x !== v) : [...S.themes, v]; return render(); }
    if (a === "lenstep") { S.len = Math.max(LEN_MIN, Math.min(LEN_MAX, (S.len || 6) + (+v))); S.day = Math.min(S.day, (cur() ? planDays(cur()).length : 6) - 1); return render(); }
    if (a === "len") { S.len = Math.max(LEN_MIN, Math.min(LEN_MAX, +v)); S.day = Math.min(S.day, (cur() ? planDays(cur()).length : 6) - 1); return render(); }
    if (a === "open") { S.planId = t.dataset.id; S.day = 0; S.ptab = "days"; return go("plan"); }
    if (a === "resetday") { const p = cur(); if (p && EDITS[p.id]) { delete EDITS[p.id][v]; saveEdits(); applyEdits(); } return render(); }
    if (a === "bset") { S[t.dataset.k] = +v; return render(); }
    if (a === "sel") { const id = t.dataset.id; S.sel = S.sel.includes(id) ? S.sel.filter(x => x !== id) : [...S.sel, id]; if (!S.sel.includes(id)) delete S.want[id]; return render(); }
    if (a === "selrm") { S.sel = S.sel.filter(x => x !== t.dataset.id); delete S.want[t.dataset.id]; return render(); }
    if (a === "selclear") { S.sel = []; S.want = {}; return render(); }
    if (a === "plandays") { S.planDays = +v; return render(); }
    if (a === "pairtog") { S.pairOn = S.pairOn === false; return render(); }
    if (a === "arrtog") { S.arrOn = S.arrOn === false; return render(); }
    if (a === "deptog") { S.depOn = S.depOn === false; return render(); }
    if (a === "lpass") { S.lpass = v; return render(); }
    if (a === "dismissnotes") { S.planNotes = null; return render(); }
    if (a === "wantstop") { const id = t.dataset.id, nm = t.dataset.name; if (!S.sel.includes(id)) S.sel.push(id);
      const w = S.want[id] || []; S.want[id] = w.includes(nm) ? w.filter(x => x !== nm) : [...w, nm]; return render(); }
    if (a === "autoplan") { const r = autoPlan(S.sel, { days: S.planDays || 6, pair: S.pairOn !== false, arrival: S.arrOn !== false, departure: S.depOn !== false });
      if (!r.days.length) return render(); TRIP = { days: r.days }; S.tday = 0; S.planNotes = r.notes; saveTrip(); return go("trip"); }
    if (a === "apset") { const [k, x] = String(v).split(":"); if (k === "mode") { AP.drive = x === "car"; AP.err = ""; if (AP.drive) carGeoLoad(); } else if (k === "apt") { AP.apt = x; if (AP.apt2 === x) AP.apt2 = ""; } else if (k === "apt2") AP.apt2 = x; else if (k === "strat") { AP.strat = x; AP.passes = []; } else if (k === "variant") AP.variant = x; else if (k === "maxP") AP.maxP = +x; else if (k === "pace") AP.pace = x; else if (k === "maxMin") AP.maxMin = +x; else if (k === "over") AP.over = x === "1"; else if (k === "more") AP.more = x === "1"; return render(); }
    if (a === "appass") { AP.passes = AP.passes.includes(v) ? AP.passes.filter(x => x !== v) : [...AP.passes, v]; if (AP.passes.length > AP.maxP) AP.maxP = Math.min(3, AP.passes.length); return render(); }
    if (a === "apgo") { AP.key = ""; const bl = apBuild(); if (!bl.plan) { AP.err = bl.err || "จัดแพลนไม่ได้"; return render(); } AP.err = ""; S.planId = "auto-plan"; S.day = 0; S.ptab = "days"; return go("plan"); }
    if (a === "month") { S.month = v; S.mall = false; return render(); }
    if (a === "mall") { S.mall = !S.mall; return render(); }
    if (a === "ltall") { S.lt = []; return render(); }
    if (a === "lt") { S.lt = S.lt.includes(v) ? S.lt.filter(x => x !== v) : [...S.lt, v]; return render(); }
    if (a === "pxn") { S.pxn = Math.max(1, Math.min(21, (S.pxn || 5) + (+v))); return render(); }
    if (a === "pxd") { S.pxd = Math.max(500, Math.min(10000, (S.pxd || 2000) + (+v))); return render(); }
    if (a === "pxt") { S.pxt = +v; return render(); }
    if (a === "pxm") { S.pxm = v; return render(); }
    if (a === "igpin" && innerWidth <= 760) { const pop = t.closest(".igwrap").querySelector(".igpop"), c = t.querySelector(".igc"); if (pop && c) { pop.innerHTML = c.outerHTML + '<button type="button" class="igx" data-act="igclose" aria-label="ปิด">×</button>'; pop.hidden = false; document.querySelectorAll(".igpin.on").forEach(x => x.classList.remove("on")); t.classList.add("on"); } return; }
    if (a === "igclose") { const pop = t.closest(".igpop"); if (pop) pop.hidden = true; document.querySelectorAll(".igpin.on").forEach(x => x.classList.remove("on")); return; }
    if (a === "igpin") { const on = t.classList.contains("on"); document.querySelectorAll(".igpin.on,.ign.on").forEach(x => x.classList.remove("on")); if (!on) t.classList.add("on"); return; }
    if (a === "igtoggle") { const n = t.closest(".ign") || t; const on = n.classList.contains("on"); document.querySelectorAll(".ign.on").forEach(x => x.classList.remove("on")); if (!on) n.classList.add("on"); return; }
    if (a === "stripgo") { const st = t.closest(".stripw") && t.closest(".stripw").querySelector(".strip"); if (st) st.scrollBy({ left: (+v) * Math.max(160, st.clientWidth * 0.8), behavior: "smooth" }); return; }
    if (a === "people") { S.people = Math.max(1, Math.min(60, S.people + (+v))); return render(); }
    if ((a === "addday" || a === "addopt") && !TRIPMINE) { const id = t.dataset.id; TRIP = { days: ["arrival", id, "departure"].filter((x, i, l) => hasMod(x) && l.indexOf(x) === i).map(x => ({ opts: [x], pick: 0 })) }; S.tday = Math.max(0, TRIP.days.findIndex(d => d.opts[0] === id)); saveTrip(); return go("trip"); }
    if (a === "addday") { const id = t.dataset.id, k = MOD[id] && MOD[id].kind, last = TRIP.days[TRIP.days.length - 1];
      const at = k === "arrival" ? 0 : k === "departure" ? TRIP.days.length : (MOD[last.opts[0]].kind === "departure" ? TRIP.days.length - 1 : TRIP.days.length);
      TRIP.days.splice(at, 0, { opts: [id], pick: 0 }); S.tday = at; saveTrip(); return go("trip"); }
    if (a === "addopt") { const d = TRIP.days[S.tday]; if (d && !d.opts.includes(t.dataset.id)) d.opts.push(t.dataset.id); saveTrip(); return go("trip"); }
    if (a === "pickopt") { const d = TRIP.days[+t.dataset.day]; d.pick = +v; S.tday = +t.dataset.day; saveTrip(); return render(); }
    if (a === "rmopt") { const i = +t.dataset.day, d = TRIP.days[i]; d.opts.splice(+v, 1); if (!d.opts.length) { if (TRIP.days.length > 1) TRIP.days.splice(i, 1); else d.opts = ["arrival"]; } else d.pick = Math.min(d.pick, d.opts.length - 1);
      S.tday = Math.min(S.tday, TRIP.days.length - 1); saveTrip(); return render(); }
    if (a === "rmday") { if (TRIP.days.length > 1) { TRIP.days.splice(+v, 1); S.tday = Math.min(S.tday, TRIP.days.length - 1); saveTrip(); } return render(); }
    if (a === "mvday") { const i = +v, j = i + (+t.dataset.d); if (TRIP.days[j]) { [TRIP.days[i], TRIP.days[j]] = [TRIP.days[j], TRIP.days[i]]; S.tday = j; saveTrip(); } return render(); }
    if (a === "nearme") return nearAsk();
    if (a === "todaygo") { S.tday = +v; S.ttab = "days"; saveTrip(); anim = true; render(); const el = document.querySelector(".dh"); if (el) el.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    if (a === "spendadd") { const y = Math.round(+(document.getElementById("spY") || {}).value); if (!(y > 0) || y > 100000000) return; const L = Array.isArray(S.spend) ? S.spend : []; const d = new Date(); L.push({ id: d.getTime().toString(36) + Math.random().toString(36).slice(2, 5), d: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), y, c: (document.getElementById("spC") || {}).value || "oth", n: String((document.getElementById("spN") || {}).value || "").slice(0, 60) }); S.spend = L.slice(-300); return render(); }
    if (a === "spenddel") { S.spend = (Array.isArray(S.spend) ? S.spend : []).filter(x => x.id !== v); return render(); }
    if (a === "reportplan") { const b0 = document.getElementById("fbBtn"); if (b0) b0.click(); const kb = document.querySelector('#fbKinds button[data-k="data"]'); if (kb) kb.click(); const ta = document.getElementById("fbText"); if (ta && !ta.value) ta.placeholder = tx("ผิดตรงไหน (ชื่อจุด วันที่เท่าไร ข้อมูลที่ถูกคืออะไร ถ้ามีลิงก์แหล่งที่มาจะดีมาก)", "What is wrong (stop name, day, the right info; a source link helps)"); return; }
    if (a === "printsafety") return printSafety();
    if (a === "phpick") { S.phpick = v; return render(); }
    if (a === "phmore") { S.phoff = (+S.phoff || 0) + 1; S.phpick = ""; return render(); }
    if (a === "phsend") { const u = String((document.getElementById("phUrl") || {}).value || "").trim(), msg = document.getElementById("phMsg"), say = x => { if (msg) msg.textContent = x; }, pk = S.phpick;
      if (!pk) return; if (!/^https:[/][/]commons[.]wikimedia[.]org[/]wiki[/]File:[^ ]{3,300}$/.test(u)) { say(tx("ใส่ลิงก์หน้าไฟล์ของ Commons (ขึ้นต้น https://commons.wikimedia.org/wiki/File:)", "Paste the Commons file page link (https://commons.wikimedia.org/wiki/File:...)")); return; }
      if (!window.__ntSend) { say(tx("ส่งไม่ได้ในเบราว์เซอร์นี้", "Cannot send from this browser")); return; } say(tx("กำลังส่ง…", "Sending…"));
      window.__ntSend({ k: "data", t: ("PHOTO | " + pk + " | " + u).slice(0, 600), hub: String(HB.id), plan: "", day: 0, tab: "info", lang: String(LANG || "th").slice(0, 5) }).then(r => { say(r === "ok" ? tx("ส่งแล้ว ขอบคุณมาก", "Sent, thank you") : r === "signin" ? tx("ต้องเข้าสู่ระบบ Google ก่อน (ปุ่มมุมบนของหน้า)", "Please sign in with Google first (button at the top)") : r === "limit" ? tx("วันนี้ส่งครบ 5 ฉบับแล้ว ลองใหม่พรุ่งนี้", "Daily limit of 5 reached, try tomorrow") : tx("ส่งไม่สำเร็จ ลองใหม่", "Could not send, try again")); }); return; }
    if (a === "fo") { S.fo = S.fo || {}; S.fo[v] = !S.fo[v]; return render(); }
    if (a === "pgo") { S.pgo = S.pgo || {}; S.pgo[v] = true; return render(); }
    if (a === "vtopen") { voteOpen(v); return; }
    if (a === "vote") { voteSet(v, +t.dataset.w); return; }
    if (a === "grp") { if (v === "nojoin") { GRPJ = ""; return render(); } if (v === "link") { const L = grpLink(), ok = () => miniToast(tx("คัดลอกลิงก์แล้ว", "Link copied")); try { navigator.clipboard.writeText(L).then(ok, () => prompt("", L)); } catch (e) { prompt("", L); } return; } if (v === "leave" && !confirm(window.__ntCl && S.grp && S.grp.o === window.__ntCl.me() ? tx("คุณเป็นคนสร้างกลุ่มนี้ ถ้าออก ทริปกลุ่มจะถูกลบสำหรับทุกคน", "You created this group. If you leave, the group trip is deleted for everyone") : tx("ออกจากทริปกลุ่มนี้?", "Leave this group trip?"))) return; if (v === "pull" && grpNew() && !confirm(tx("การแก้ไขของคุณที่ยังไม่ได้ส่งจะหาย ดึงฉบับล่าสุดเลยไหม", "Your unsent changes will be lost. Get the latest version?"))) return; if (grpAct[v]) grpAct[v](); return; }
    if (a === "myhgo") { if (S.tab === "trip") S.ttab = "stay"; else S.ptab = "stay"; render(); const el = document.getElementById("myHotel"); if (el) { el.scrollIntoView({ block: "start" }); const q = document.getElementById("myhq"); if (q) q.focus({ preventScroll: true }); } return; }
    if (a === "myhadd") { const x = MYHF[+v]; if (!x) return; const L = myHotels().filter(h => hav(h.c, x.c) > .02); L.push({ n: x.n, c: x.c }); S.myhs = L.slice(-6); save(); miniToast(tx("บันทึกที่พักแล้ว", "Hotel saved")); return render(); }
    if (a === "myhrm") { S.myhs = myHotels().filter((_, i) => i !== +v); save(); return render(); }
    if (a === "areaon") { S.areaon = HB.id; stnLoad(); return render(); }
    if (a === "fltap") { S.flt = Object.assign({}, S.flt, { ap: v }); save(); return render(); }
    if (a === "swapdays") { const i = +v, j = +t.dataset.w; if (TRIP.days[i] && TRIP.days[j]) { [TRIP.days[i], TRIP.days[j]] = [TRIP.days[j], TRIP.days[i]]; saveTrip(); miniToast(tx("สลับวันแล้ว", "Days swapped")); } return render(); }
    if (a === "dietgo") { S.itab = "phr"; go("info"); const d = document.getElementById("dietCard"); if (d) { d.open = true; d.scrollIntoView({ block: "start" }); } return; }
    if (a === "itab") { S.itab = v; render(); window.scrollTo({ top: 0 }); return; }
    if (a === "seapromo") { S.sk = t.dataset.k; S.sdkind = S.sk; S.sdate = +t.dataset.t || todayDoy(); S.fm = new Date(2027, 0, S.sdate).getMonth() + 1; S.sfocus = S.sk; return go("season"); }
    if (a === "sfocus") { S.sfocus = ""; return render(); }
    if (a === "howto") { S.how = !S.how; return render(); }
    if (a === "viewday") { S.tday = +v; saveTrip(); anim = true; render(); const el = document.querySelector(".dh"); if (el) el.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    if (a === "starter") { const st = STARTERS[+v]; const days = st.days.map(o => o.filter(id => MOD[id])).filter(o => o.length).map(o => ({ opts: o, pick: 0 })); if (days.length) { TRIP = { days }; S.tday = 0; saveTrip(); } return render(); }
    if (a === "resetmday") { delete MEDITS[t.dataset.id]; saveMEdits(); return render(); }
    if (a === "shrtoggle") { S.shr = !S.shr; S.imp = false; S.impMsg = ""; return render(); }
    if (a === "imptoggle") { S.imp = !S.imp; S.shr = false; S.impMsg = ""; return render(); }
    if (a === "sharecopy") { const code = tripCode(); const done = ok => { t.textContent = ok ? "คัดลอกแล้ว ✓" : "คัดลอกไม่ได้ เลือกข้อความในช่องแล้วคัดลอกเอง"; setTimeout(() => { t.textContent = "คัดลอกรหัส"; }, 2500); };
      try { navigator.clipboard.writeText(code).then(() => done(true), () => done(false)); } catch (e) { done(false); } return; }
    if (a === "impgo") { const el = document.getElementById("impTxt"); const r = importTrip(el && el.value); S.impMsg = r.msg; if (r.ok) S.imp = false; return render(); }
    if (a === "icstrip") { const iv = (document.getElementById("icsDate") || {}).value, msg = document.getElementById("icsMsg");
      if (!iv || !/^\d{4}-\d{2}-\d{2}$/.test(iv)) { if (msg) msg.textContent = "เลือกวันเริ่มทริปก่อน"; return; }
      const days = tripPlan().days.map(x => ({ title: x.title, stops: x.stops, transit: x.transit })); saveIcs(buildIcs(days, "trip", iv), "japan-my-trip.ics"); return; }
    if (a === "icsplan") { const p = cur(); if (!p) return; const days = applyPassOpt(p, planDays(p)); const iv = (document.getElementById("icsDate") || {}).value; const msg = document.getElementById("icsMsg");
      if (!iv || !/^\d{4}-\d{2}-\d{2}$/.test(iv)) { if (msg) msg.textContent = "เลือกวันเริ่มทริปก่อน"; return; }
      saveIcs(buildIcs(days, p.id, iv), "japan-" + p.id + ".ics"); return; }
    if (a === "copytrip") { const txt = tripSummaryText(); const done = ok => { t.textContent = ok ? "คัดลอกแล้ว ✓" : "คัดลอกไม่ได้ ลองเลือกข้อความด้านล่าง";
        if (!ok) { let ta = document.getElementById("copyTa"); if (!ta) { ta = document.createElement("textarea"); ta.id = "copyTa"; ta.className = "inp"; ta.readOnly = true; ta.rows = 8; t.closest(".actions").after(ta); } ta.value = txt; ta.focus(); ta.select(); } };
      try { navigator.clipboard.writeText(txt).then(() => done(true), () => done(false)); } catch (e) { done(false); } return; }
    if (a === "printpage") { const isTrip = t.dataset.src === "trip", p = isTrip ? tripPlan() : cur(); if (!p) return; const full = t.dataset.v === "full", days = isTrip ? p.days : applyPassOpt(p, planDays(p)), label = t.textContent, ptitle = isTrip ? "ทริปของฉัน · " + days.length + " วัน" : planTitle(p);
      const eh = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
      const thumb = s0 => { let q = phOf(s0.name), area = null; if (!q || !q.f || /^at\d/.test(String(q.f))) { area = areaFb(s0.name); if (!area) return ""; q = area.p; } if (!q || !q.f || /^at\d/.test(String(q.f))) return ""; return `<figure class="pf"><img src="${eh(q.f)}" alt="" loading="eager" decoding="sync"><figcaption>${area ? "บริเวณใกล้เคียง · " : ""}ภาพ: ${eh(q.a || "Wikimedia Commons")}${q.l ? " · " + eh(q.l) : ""}</figcaption></figure>`; };
      const stopH = x => full ? `<li>${thumb(x)}<b>${eh(x.time)} ${eh(x.name)}</b>${x.dur ? " · " + eh(x.dur) : ""}${x.cost ? " · " + eh(x.cost) : ""}<br>${eh(x.hi)}</li>` : `<li><b>${eh(x.time)} ${eh(x.name)}</b>${x.cost ? " · " + eh(x.cost) : ""}</li>`;
      const body = `<h1>${eh(ptitle)}</h1>${full && pen(p, "tagline") ? `<p class="tl">${eh(genLine(p, days, "tagline"))}</p>` : ""}<p>${days.length} วัน · ฐานที่พัก ${eh(HB.short)} · เดือน ${eh(MTH[S.month])}${isTrip ? "" : " · ค่าเดินทาง/คน ประมาณ " + eh(yen(p.transportBudget && p.transportBudget.adultJPY))}</p>`
        + ((p.passes || []).length ? `<h2>Pass</h2><ul>${p.passes.map(x => `<li><b>${eh(x.name)}</b> ${eh(x.days)} · ${eh(yen(x.adult))}${full ? "<br>" + eh(x.note) : ""}</li>`).join("")}</ul>` : "")
        + days.map((d, i) => `<section><h2>วัน ${i + 1}: ${eh(d.title)}</h2><p class="m">${eh(d.area)}</p>` + dayFacts(d, isTrip ? "" : dayTr(p, d, i)).filter(x => full || x[0] === "go" || x[0] === "board").map(x => `<p><b>${eh(x[1])}:</b> ${eh(x[2])}</p>`).join("")
          + `<ol>${(d.stops || []).map(stopH).join("")}</ol>`
          + (full && (d.eats || []).length ? `<p><b>กินอะไรดี:</b> ${d.eats.map(e => eh(e.name) + (e.price ? " (" + eh(e.price) + ")" : "")).join(" · ")}</p>` : "") + `</section>`).join("")
        + `<p class="m" style="margin-top:18px">${tx("สร้างจาก Nihontabi · nihontabi.web.app · ราคาและเวลาเป็นค่าประมาณ ตรวจซ้ำก่อนเดินทาง", "Made with Nihontabi · nihontabi.web.app · Prices and times are estimates; please re-check before you travel")}</p>`;
      document.getElementById("printRoot")?.remove(); const root = document.createElement("div"); root.id = "printRoot"; root.className = full ? "pfull" : "pshort"; root.innerHTML = body; document.body.appendChild(root);
      t.textContent = "กำลังเตรียมหน้าพิมพ์…";
      const imgs = [...root.querySelectorAll("img")], ready = Promise.race([Promise.all(imgs.map(im => im.decode ? im.decode().catch(() => { }) : Promise.resolve())), new Promise(r => setTimeout(r, 6000))]);
      const done = () => { root.remove(); t.textContent = label; window.removeEventListener("afterprint", done); };
      ready.then(() => { if (LANG === "en") { try { i18nApply(root); } catch (e) { } } window.addEventListener("afterprint", done); t.textContent = label; try { window.print(); } catch (e) { done(); } setTimeout(() => { if (document.getElementById("printRoot")) { /* some browsers never fire afterprint */ } }, 0); });
      return; }
    if (a === "shareplan") { const p = cur(), url = planLink(p); if (navigator.share) { navigator.share({ title: p.title, text: p.title + " · Nihontabi", url }).catch(() => { }); } else { (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => { t.textContent = "คัดลอกลิงก์แล้ว ✓"; setTimeout(() => { t.textContent = "แชร์ลิงก์แพลนนี้"; }, 2500); }).catch(() => { prompt("คัดลอกลิงก์นี้", url); }); } return; }
    if (a === "offline") { const msg = document.getElementById("icsMsg"); const say = s => { if (msg) msg.textContent = s; };
      const urls = [...document.querySelectorAll("img[src]")].map(i => i.currentSrc || i.src); try { let pl = S.tab === "trip" ? tripPlan() : cur(); if (!pl || !pl.days) pl = cur() || tripPlan(); (pl.days || []).forEach(d => (d.stops || []).forEach(s => { const ph = s && s.name && phOf(s.name); if (ph && ph.f) urls.push(location.origin + "/" + ph.f.replace(/^\//, "")); })); } catch (e) { } const uniq = [...new Set(urls)].filter(u => u.startsWith(location.origin + "/img/"));
      if (!("caches" in window) || !navigator.serviceWorker || !navigator.serviceWorker.controller) { say(tx("ยังใช้ออฟไลน์ไม่ได้ในตอนนี้ (เปิดหน้านี้ใหม่หนึ่งครั้งแล้วลองกดอีกครั้ง)","Offline mode isn't ready yet. Reload this page once, then tap again.")); return; }
      if (!uniq.length) { say(tx("แพลนนี้ไม่มีรูปให้บันทึก","This plan has no photos to save.")); return; }
      (async () => { let done = 0, ok = 0; say(tx("กำลังบันทึกรูป ","Saving photos ") + "0/" + uniq.length); const q = uniq.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const u = q.shift(); try { const r = await fetch(u); if (r.ok) ok++; } catch (e) { } done++; say(tx("กำลังบันทึกรูป ","Saving photos ") + done + "/" + uniq.length); } }));
        say(tx("บันทึกรูปแล้ว " + ok + "/" + uniq.length + " รูปของแพลนนี้ ใช้ออฟไลน์ได้ (ข้อมูลแผนถูกเก็บไว้ในเครื่องอยู่แล้ว)","Saved " + ok + "/" + uniq.length + " photos of this plan. They now work offline (the plan data is already stored on your device).")); })(); return; }
    if (a === "installapp") { const msg = document.getElementById("icsMsg"), ev = window.__ntInstall;
      if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) { if (msg) msg.textContent = tx("ติดตั้งเป็นแอปอยู่แล้ว ✓","Already installed as an app ✓"); return; }
      if (ev) { ev.prompt(); window.__ntInstall = null; return; }
      if (msg) msg.textContent = /iPhone|iPad|iPod/.test(navigator.userAgent) ? tx("บน iPhone: แตะปุ่มแชร์ (ไอคอนสี่เหลี่ยมมีลูกศรขึ้น) ใน Safari แล้วเลือก \"เพิ่มไปยังหน้าจอโฮม\"", "On iPhone: tap the Share button (the square with an up arrow) in Safari, then choose \"Add to Home Screen\".") : tx("เปิดเมนูของเบราว์เซอร์ แล้วเลือก \"ติดตั้งแอป\" หรือ \"เพิ่มไปยังหน้าจอหลัก\"", "Open the browser menu, then choose \"Install app\" or \"Add to Home screen\"."); return; }
    if (a === "wxplanb") { const n = document.getElementById("dayPlanB"); if (n) n.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    if (a === "useplan") { importPlan(t.dataset.id); go("trip"); if (window.__ntNudge) window.__ntNudge(); return; }
    if (a === "tripundo") { const pv = store.get("tripPrev"); if (pv && Array.isArray(pv.days)) { pv.days.forEach(d => (d.opts || []).forEach(ensureMod)); if (validTrip(pv)) { pv.days.forEach(d => { if (!(d.pick >= 0 && d.pick < d.opts.length)) d.pick = 0; }); TRIP = pv; S.tday = 0; S.importNote = "คืนทริปเดิมแล้ว"; } } S.tripUndo = 0; store.set("tripPrev", null); saveTrip(); return render(); }
    if (a === "copyplan") { const p = cur(), days = applyPassOpt(p, planDays(p)), out = ["✈ " + planTitle(p), genLine(p, days, "tagline"), (LANG === "en" ? `${days.length} days · base ${HB.short} · transport per person ~${yen(p.transportBudget?.adultJPY)}` : `${days.length} วัน · ฐาน ${HB.short} · ค่าเดินทาง/คน ~${yen(p.transportBudget?.adultJPY)}`), ""];
      (p.passes || []).forEach(x => out.push(`🎫 ${x.name} ${x.days} ${yen(x.adult)}`));
      days.forEach((d, i) => out.push("", tx("วัน ", "Day ") + (i + 1) + ": " + d.title, ...dayFacts(d, dayTr(p, d, i)).filter(x => /go|board|must/.test(x[0])).map(x => "  " + x[1] + ": " + x[2])));
      out.push("", (LANG === "en" ? "Details: " : "ดูรายละเอียด: ") + planLink(p));
      const txt = out.join("\n"), done = ok => { t.textContent = ok ? "คัดลอกแล้ว ✓" : "คัดลอกไม่ได้ ลองเลือกข้อความด้านล่าง";
        if (!ok) { let ta = document.getElementById("copyTa"); if (!ta) { ta = document.createElement("textarea"); ta.id = "copyTa"; ta.className = "inp"; ta.readOnly = true; ta.rows = 8; t.closest(".actions").after(ta); } ta.value = txt; ta.focus(); ta.select(); } };
      try { navigator.clipboard.writeText(txt).then(() => done(true), () => done(false)); } catch (e) { done(false); } return; }
    if (a === "shareimg") { // summary card as a PNG (canvas, drawn on this device, nothing uploaded): native share sheet with the file when the browser allows it, otherwise a download
      const trip = S.tab === "trip", p = trip ? tripPlan() : cur(), days = (trip ? p.days : applyPassOpt(p, planDays(p))) || [], rows = days.slice(0, 12), W = 1080, PAD = 64, H = 330 + rows.length * 84 + (days.length > rows.length ? 56 : 0) + 170, FF = '"Noto Sans Thai","Sarabun",system-ui,-apple-system,"Segoe UI",sans-serif';
      const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
      const lines = (s, size, w, max, wt) => { g.font = (wt || "") + size + "px " + FF; const out = []; let ln = ""; for (const ch of Array.from(String(s || ""))) { const t2 = ln + ch; if (g.measureText(t2).width > w && ln) { const sp = ln.lastIndexOf(" "); if (sp > 0 && ch !== " ") { out.push(ln.slice(0, sp)); ln = ln.slice(sp + 1) + ch; } else { out.push(ln); ln = ch; } } else ln = t2; } if (ln) out.push(ln); if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/.{1}$/, "…"); } return out; };
      const one = (s, size, w) => lines(s, size, w, 1)[0] || "";
      const cs = getComputedStyle(document.documentElement), acc = (cs.getPropertyValue("--accent") || "").trim() || "#b3261e";
      const TL = lines(trip ? tx("ทริปของฉัน", "My trip") : planTitle(p), 50, W - PAD * 2, 3, "bold "), PL = trip ? [] : lines((p.passes || []).filter(x => x.adult > 0).map(x => String(x.name).replace(/\s*\(.*$/, "")).join(" + "), 28, W - PAD * 2, 3); c.height = H - (2 - TL.length) * 64 + PL.length * 38; const HH = c.height; // height follows the title and pass lines
      g.fillStyle = "#fffaf5"; g.fillRect(0, 0, W, HH); g.fillStyle = acc; g.fillRect(0, 0, W, 14);
      g.fillStyle = "#222"; g.textBaseline = "alphabetic"; let y = 96; g.font = "bold 50px " + FF;
      TL.forEach(l => { g.font = "bold 50px " + FF; g.fillText(l, PAD, y); y += 64; });
      g.font = "30px " + FF; g.fillStyle = "#555";
      const sub = [days.length + tx(" วัน", " days"), tx("ฐาน ", "base ") + HB.short]; if (p.transportBudget && Number.isFinite(p.transportBudget.adultJPY)) sub.push(tx("ค่าเดินทาง/คน ~", "transport/person ~") + yen(p.transportBudget.adultJPY));
      g.fillText(one(sub.join(" · "), 30, W - PAD * 2), PAD, y); y += 40; g.font = "28px " + FF; PL.forEach(l => { g.fillText(l, PAD, y); y += 38; });
      g.fillStyle = "#ddd"; g.fillRect(PAD, y, W - PAD * 2, 2); y += 44;
      rows.forEach((d, i) => { g.fillStyle = acc; g.beginPath(); g.arc(PAD + 26, y - 10, 26, 0, Math.PI * 2); g.fill(); g.fillStyle = "#fff"; g.font = "bold 26px " + FF; g.textAlign = "center"; g.fillText(String(i + 1), PAD + 26, y - 1); g.textAlign = "left"; g.fillStyle = "#222"; g.font = "30px " + FF; g.fillText(one(d.title || "", 30, W - PAD * 2 - 80), PAD + 76, y); y += 84; });
      if (days.length > rows.length) { g.fillStyle = "#777"; g.font = "28px " + FF; g.fillText(tx("… และอีก " + (days.length - rows.length) + " วัน", "… and " + (days.length - rows.length) + " more days"), PAD + 76, y); y += 56; }
      g.fillStyle = "#ddd"; g.fillRect(PAD, HH - 150, W - PAD * 2, 2);
      g.fillStyle = "#222"; g.font = "bold 34px " + FF; g.fillText("nihontabi.web.app", PAD, HH - 96);
      g.fillStyle = "#777"; g.font = "24px " + FF; g.fillText(one(tx("แผนตัวอย่างและตัวเลขเป็นค่าประมาณ ตรวจซ้ำกับแหล่งทางการก่อนเดินทาง", "Sample plan; figures are estimates. Check official sources before you travel."), 24, W - PAD * 2), PAD, HH - 54);
      // built synchronously (toDataURL, not toBlob) so navigator.share runs inside the tap: Safari refuses share() after an async gap
      const label = t.textContent, say = s => { t.textContent = s; setTimeout(() => { t.textContent = label; }, 2500); };
      let blob = null; try { const b64 = c.toDataURL("image/png").split(",")[1], bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); blob = new Blob([u8], { type: "image/png" }); } catch (e) { }
      if (!blob) { say(tx("สร้างรูปไม่ได้", "Could not make the image")); return; }
      const file = new File([blob], "nihontabi-" + (trip ? "trip" : String(p.id || "plan").replace(/[^a-z0-9-]/gi, "").slice(0, 40)) + ".png", { type: "image/png" });
      const save = () => { const u = URL.createObjectURL(blob), lk = document.createElement("a"); lk.href = u; lk.download = file.name; document.body.appendChild(lk); lk.click(); lk.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); say(tx("บันทึกรูปแล้ว ✓", "Image saved ✓")); };
      if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: trip ? "Nihontabi" : planTitle(p) }).catch(e => { if (!e || e.name !== "AbortError") save(); }); return; }
      save(); return; }
    if (a === "fav") { const id = t.dataset.id, p = PLANS.find(x => x.id === id); if (!p) return; S.fav = (S.fav || []).filter(f => f && f.h && f.id); const i = S.fav.findIndex(f => f.h === HB.id && f.id === id); if (i >= 0) S.fav.splice(i, 1); else S.fav.unshift({ h: HB.id, id, t: String(planTitle(p)).slice(0, 80) }); S.fav = S.fav.slice(0, 30); save(); render(); if (i < 0 && window.__ntNudge) window.__ntNudge(); return; }
    if (a === "favgo") { const k = String(v || ""), j = k.indexOf(":"), hb = k.slice(0, j), id = k.slice(j + 1); if (!hb || !id) return; if (hb === HB.id) { if (!PLANS.some(x => x.id === id)) return; S.planId = id; S.day = 0; S.ptab = "days"; return go("plan"); } if (HUBCFG[hb]) return switchBase(hb, "plan", { planId: id, day: 0 }); return; }
    if (a === "thx") { THX.open = !THX.open; return render(); }
    if (a === "apadv") { AP.adv = !AP.adv; return render(); }
    if (a === "rooms") { S.rooms = Math.max(1, Math.min(30, S.rooms + (+v))); return render(); }
    if (a === "pxmonth") { S.pxm = v; return render(); }
    if (a === "tripkml") { dlFile("nihontabi-trip.kml", "application/vnd.google-earth.kml+xml", tripKml()); return; }
    if (a === "triplink") { const url = tripLink(), lab = t.textContent; const done = ok => { t.textContent = ok ? tx("คัดลอกลิงก์แล้ว ✓", "Link copied ✓") : tx("คัดลอกไม่ได้", "Could not copy"); setTimeout(() => { t.textContent = lab; }, 2500); if (!ok) prompt(tx("คัดลอกลิงก์นี้", "Copy this link"), url); }; (navigator.clipboard ? navigator.clipboard.writeText(url).then(() => done(true), () => done(false)) : Promise.resolve(done(false))); return; }
    if (a === "ptab" || a === "ttab") { if (a === "ptab") S.ptab = v; else S.ttab = v; render(); const el = document.querySelector(".ptabs"); if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76) }); return; }
    if (a === "chkl") { const c = chkMap(); c[v] = !c[v]; render(); const i = document.querySelector(`input[data-act="chkl"][data-v="${v}"]`); if (i) i.focus({ preventScroll: true }); return; }
    if (a === "hstar") { S.hstar = +v || 0; return render(); }
    if (a === "tgopen") { const th = Math.round(+S.tgthr || 0); if (!(th >= 3000 && th <= 150000) || !TGC || !TGC.bot) return; window.open("https://t.me/" + TGC.bot + "?start=" + [HB.id, th, S.tgm || "any", S.tgd ? 1 : 0, LANG].join("_"), "_blank", "noopener"); return; }
    if (a === "cq") { const [k, x] = String(v).split(":"); S.cq = k === "reset" ? {} : Object.assign({}, S.cq, { [k]: (S.cq || {})[k] === x ? "" : x }); S.pexp = S.pexp; return render(); }
    if (a === "skind") { S.sk = v; S.sdkind = null; S.sfocus = ""; return render(); }
    if (a === "sall") { S.sall = !S.sall; return render(); }
    if (a === "smode") { S.smode = v; if (v !== "jma") S.sall = true; return render(); }
    if (a === "spclose") return spClose();
    if (a === "spfly") { seaShowSpot(+v, true); const mv = document.querySelector(".smv"); if (mv) mv.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    if (a === "ft100") { S.ft100 = !S.ft100; const w = document.getElementById("flwrap"); if (w) { w.innerHTML = flowersCard(); const dd = w.querySelector(`details[data-fid="${String(v).replace(/[^\w-]/g, "")}"]`); if (dd) dd.open = true; try { if (MOB()) mobSeason(); } catch (e) { } try { i18nApply(w); } catch (e) { } return; } return render(); }
    if (a === "fmon") { S.fm = +v; const w = document.getElementById("flwrap"); if (w) { w.innerHTML = flowersCard(); try { if (MOB()) mobSeason(); } catch (e) { } try { i18nApply(w); } catch (e) { } return; } return render(); }
    if (a === "seaplan") { S.month = v; S.mall = false; return go("pick"); }
    if (a === "pmap") { S.pmap = v; S.__fitOff = true; return render(); }
    if (a === "pcat" && HB.id !== "tokyo") { S.__fitOff = false; S.pcat = v; S.hpass = String(v).startsWith("p:") ? v.slice(2) : null; if (S.hpass) { const pv = passView(HB.id, S.hpass); if (pv) S.hmv = pv; } render(); return loadOthers(); }
    if (a === "pcat") { S.__fitOff = false; S.pcat = v; if (v !== "all") { const cs = [...catCities(v)].filter(id => CITYPOS[id]); if (cs.length) S.pmap = cs.every(id => inKanto(CITYPOS[id])) ? "kanto" : "wide"; } return render(); }
    if (a === "paway") { S.paway = S.paway === t.dataset.id ? null : t.dataset.id; S.pcity = null; return render(); }
    if (a === "pstrip") { S.ipage = 0; S.paway = null; S.pspoke = null; S.pig = true; S.pcity = t.dataset.id; return render(); }
    if (a === "pcity") { S.paway = null; S.pspoke = null; S.pig = false; S.pcity = S.pcity === t.dataset.id ? null : t.dataset.id; return render(); }
    if (a === "day") { S.day = +v; anim = true; render(); document.querySelector(MOB() ? ".dh" : ".strip")?.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
  });

  const $a = id => document.getElementById(id);
  // ---------- feedback: sent through Firestore (reports/<uid>_<n>), needs the Google sign-in in the header
  (() => {
    let kind = "idea", busy = false, last = 0;
    const sh = $a("fbSheet"), msg = $a("fbMsg"), say = t => { msg.textContent = t; };
    const open = () => { sh.hidden = false; $a("fbText").focus(); };
    const close = () => { sh.hidden = true; };
    $a("fbBtn").addEventListener("click", open);
    $a("fbClose").addEventListener("click", close);
    sh.addEventListener("click", e => { if (e.target.id === "fbSheet") close(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !sh.hidden) close(); });
    $a("fbKinds").addEventListener("click", e => { const b = e.target.closest("button[data-k]"); if (!b) return; kind = b.dataset.k; $a("fbKinds").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); });
    $a("fbSend").addEventListener("click", async () => {
      const text = $a("fbText").value.trim();
      if (busy) return; if (text.length < 3) { say("พิมพ์อย่างน้อย 3 ตัวอักษรก่อนนะ"); return; }
      if (Date.now() - last < 20000) { say("ส่งถี่เกินไป รอสักครู่แล้วลองใหม่"); return; }
      busy = true; $a("fbSend").disabled = true; say("กำลังส่ง…");
      try {
        if (!window.__ntSend) { say("ส่งความเห็นไม่ได้ในเบราว์เซอร์นี้ ลองใหม่อีกครั้ง"); return; }
        const r = await window.__ntSend({ k: kind, t: text.slice(0, 600), hub: String(HB.id), plan: String(S.planId || "").slice(0, 80), day: +S.day || 0, tab: String(S.tab || "").slice(0, 20), lang: String(LANG || "th").slice(0, 5) });
        if (r === "signin") { say("ต้องเข้าสู่ระบบ Google ก่อนจึงจะส่งได้ (ปุ่มมุมบนของหน้า) ข้อความที่พิมพ์ยังอยู่"); return; }
        if (r === "limit") { say("วันนี้ส่งครบ 5 ฉบับแล้ว หรือเวลาเซิร์ฟเวอร์ข้ามวัน ลองใหม่พรุ่งนี้นะ"); return; }
        if (r !== "ok") { say("ส่งไม่สำเร็จ ลองใหม่อีกครั้ง"); return; }
        last = Date.now(); $a("fbText").value = ""; say("ส่งแล้ว ขอบคุณมากครับ"); setTimeout(close, 1200);
      } catch (e) { say("ส่งไม่สำเร็จ ลองใหม่อีกครั้ง"); }
      finally { busy = false; $a("fbSend").disabled = false; }
    });
  })();
  let tip = null;
  const tipEl = () => { if (!tip) { tip = document.createElement("div"); tip.id = "phTip"; tip.hidden = true; document.body.append(tip); } return tip; };
  const phEntry = key => { if (!key) return null; if (key.startsWith("city:")) { const c = cityPhoto(key.slice(5)); const mm = MOD[key.slice(5).split("+")[0]], fm = mm && mm.fromUeno && mm.fromUeno.minutes; const inf = mm && mm.kind !== "arrival" && mm.kind !== "departure" ? [fm ? "ราว " + fm + " นาที จาก " + (HUBCFG[HB.id] ? HUBCFG[HB.id].short : "ฐาน") : "", String(mm.pitch || "").slice(0, 150)].filter(Boolean) : null; return c ? { f: c.p, label: c.name, city: mm, info: inf } : (mm && inf ? { f: null, label: String(mm.title || "").replace(/[:：].*$/, "").slice(0, 60), city: mm, info: inf.concat(["(ยังไม่มีรูปสถานที่นี้)"]) } : null); }
    if (key.startsWith("sp:")) { const s = seaSpots()[+key.slice(3)]; if (!s) return null; const p = s.ph && s.ph.f ? s.ph : null; return { f: p, label: tx(s.th, s.en) + (s.top100 ? " · Top 100" : ""), info: [s.area || "", seaSpotBloom(s), p && p.sakura === false ? tx("(ภาพสถานที่ ไม่เห็นซากุระในภาพ)", "(place photo, no blossoms visible)") : (p ? "" : tx("(ยังไม่มีรูปสถานที่นี้)", "(no photo for this place yet)"))].filter(Boolean) }; }
    if (key.startsWith("dish:")) { const d = DISH.d[key.slice(5)]; return d ? { f: { at: d.at, a: d.author, l: d.license }, label: (LANG === "en" ? (d.en || d.th) : (d.th || d.en)) || "" } : null; } if (key.startsWith("x:")) { const [yy, mid] = key.slice(2).split("|"), YD = HUBDATA[yy] || {}, mm = (YD.mods || []).find(x => x.id === mid) || (yy === "tokyo" ? TMODS()[mid] : null); if (!mm) return null; const YP = (HUBDATA._photos || {})[yy] || {}, sts = ((mm.day || {}).stops || []), stp = sts.filter(x => x.star && YP[x.name]).concat(sts.filter(x => !x.star && YP[x.name]))[0]; return { f: stp ? YP[stp.name] : null, label: mm.title.replace(/[:：].*$/, ""), info: [String(mm.pitch || "").slice(0, 150)].filter(Boolean) }; }
    if (key.startsWith("away:")) { const [hh, lb] = key.slice(5).split("|"), I = ((HUBDATA[hh] || {}).awayInfo || {})[lb]; if (!I) return null; const f = I.from || {}; return { f: (I.see && phOf(I.see[0])) || null, label: (I.th || lb) + " · " + lb, info: [f.min ? (f.mode || "") + " ราว " + f.min + " นาที" + (f.yen ? " · ราว ¥" + Number(f.yen).toLocaleString() : "") : "", I.pitch || "", (I.months || []).length ? "เดือนที่เหมาะ: " + (I.months || []).map(m => ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."][m - 1]).join(" ") : ""].filter(Boolean) }; }
    const pp = phOf(key); if (pp) return { f: pp, label: key };
    const ae = AERIAL[key]; return ae ? { f: ae, label: key } : null; };
  const tipShow = (el, x, y) => { const e = phEntry(el.dataset.ph); const t = tipEl(); if (!e) { t.hidden = true; return; }
    const p = e.f || {}, who = [p.a, p.l].filter(Boolean).join(" · ");
    t.innerHTML = `${e.f ? (p.at ? `<span class="ph-at" style="${esc(atStyle(p.at, 250, 156))}"></span>` : (typeof p.f === "string" && /^at\d+:\d+$/.test(p.f) && window.__AT && window.__AT[p.f.slice(2).split(":")[0]]) ? (() => { return `<span class="ph-at" data-at="${esc(p.f.slice(2))}"></span>`; })() : `<img src="${esc(p.f)}" alt="">`) : ""}<div><b>${E(e.label)}</b>${(e.info || []).map(x => `<span style="display:block;margin-top:3px">${E(x)}</span>`).join("")}${who ? `<span style="display:block;margin-top:3px;opacity:.7">ภาพ: ${E(who)}</span>` : ""}</div>`; t.hidden = false; { const sp = t.querySelector(".ph-at[data-at]"); if (sp && window.__AT) { const [an, ak] = sp.dataset.at.split(":"), w = sp.clientWidth || 250, sc = w / 448; sp.style.backgroundImage = `url(img/${window.__AT[an]})`; sp.style.backgroundSize = (6 * 448 * sc).toFixed(1) + "px auto"; sp.style.backgroundPosition = (-(ak % 6) * 448 * sc).toFixed(1) + "px " + (-Math.floor(ak / 6) * 280 * sc).toFixed(1) + "px"; } }
    const w = 320, h = e.info ? 330 : 250, vw = window.innerWidth, vh = window.innerHeight;
    t.style.left = Math.max(8, Math.min(vw - w - 8, x + 16)) + "px"; t.style.top = Math.max(8, Math.min(vh - h - 8, y + 16)) + "px"; };
  const KZ = { z: 1, tx: 0, ty: 0, src: "" };
  const kzApply = km => { const kz = km.querySelector(".kz"); if (!kz) return; const W = km.clientWidth, H = km.clientHeight; KZ.tx = Math.min(0, Math.max(W - W * KZ.z, KZ.tx)); KZ.ty = Math.min(0, Math.max(H - H * KZ.z, KZ.ty)); kz.style.transform = "translate(" + KZ.tx + "px," + KZ.ty + "px) scale(" + KZ.z + ")"; km.style.setProperty("--z", KZ.z); km.classList.toggle("zoomed", KZ.z > 1); };
  const kzSet = (km, z2, cx, cy) => { const W = km.clientWidth, H = km.clientHeight; z2 = Math.max(1, Math.min(4, z2)); if (cx == null) { cx = W / 2; cy = H / 2; } KZ.tx = cx - (cx - KZ.tx) * (z2 / KZ.z); KZ.ty = cy - (cy - KZ.ty) * (z2 / KZ.z); KZ.z = z2; kzApply(km); };
  const kzInit = km => { const im = km.querySelector(".kimg"), src = im ? im.getAttribute("src") : ""; if (KZ.src !== src) { KZ.src = src; KZ.z = 1; KZ.tx = 0; KZ.ty = 0; }
    if (km.querySelector(".kz")) { kzApply(km); return; }
    const kz = document.createElement("div"); kz.className = "kz"; while (km.firstChild) kz.appendChild(km.firstChild); km.appendChild(kz);
    const bar = document.createElement("div"); bar.className = "kzb"; bar.innerHTML = '<button type="button" data-z="in" aria-label="' + tx("ซูมเข้า", "Zoom in") + '" title="' + tx("ซูมเข้า", "Zoom in") + '">+</button><button type="button" data-z="out" aria-label="' + tx("ซูมออก", "Zoom out") + '" title="' + tx("ซูมออก", "Zoom out") + '">−</button><button type="button" data-z="reset" aria-label="' + tx("รีเซ็ตแผนที่", "Reset map") + '" title="' + tx("รีเซ็ต", "Reset") + '">⟲</button>'; km.appendChild(bar);
    bar.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; e.stopPropagation(); if (b.dataset.z === "in") { const hb = km.querySelector(".kd.hub"); if (hb && KZ.z === 1) { const W = km.clientWidth, H = km.clientHeight; KZ.z = 1.8; KZ.tx = W / 2 - parseFloat(hb.style.left) / 100 * W * KZ.z; KZ.ty = H / 2 - parseFloat(hb.style.top) / 100 * H * KZ.z; kzApply(km); } else { const W2 = km.clientWidth, H2b = km.clientHeight, px = hb ? parseFloat(hb.style.left) / 100 * W2 * KZ.z + KZ.tx : W2 / 2, py = hb ? parseFloat(hb.style.top) / 100 * H2b * KZ.z + KZ.ty : H2b / 2; kzSet(km, KZ.z * 1.6, Math.max(0, Math.min(W2, px)), Math.max(0, Math.min(H2b, py))); } } else if (b.dataset.z === "out") { const hb2 = km.querySelector(".kd.hub"), W3 = km.clientWidth, H3 = km.clientHeight, px2 = hb2 ? parseFloat(hb2.style.left) / 100 * W3 * KZ.z + KZ.tx : W3 / 2, py2 = hb2 ? parseFloat(hb2.style.top) / 100 * H3 * KZ.z + KZ.ty : H3 / 2; kzSet(km, KZ.z / 1.6, Math.max(0, Math.min(W3, px2)), Math.max(0, Math.min(H3, py2))); } else { KZ.z = 1; KZ.tx = 0; KZ.ty = 0; kzApply(km); } });
    let drag = null; km.addEventListener("pointerdown", e => { if (KZ.z <= 1 || e.target.closest(".kd,.kzb")) return; drag = { x: e.clientX, y: e.clientY, tx: KZ.tx, ty: KZ.ty }; try { km.setPointerCapture(e.pointerId); } catch (er) { } });
    km.addEventListener("pointermove", e => { if (!drag) return; KZ.tx = drag.tx + e.clientX - drag.x; KZ.ty = drag.ty + e.clientY - drag.y; kzApply(km); });
    const endD = () => { drag = null; }; km.addEventListener("pointerup", endD); km.addEventListener("pointercancel", endD);
    km.addEventListener("dblclick", e => { if (e.target.closest(".kd,.kzb")) return; const r = km.getBoundingClientRect(); kzSet(km, KZ.z * 1.8, e.clientX - r.left, e.clientY - r.top); });
    kzApply(km); };
  const fitMaps = () => { document.querySelectorAll(".kmap").forEach(el => { if (el.closest(".kgrid-city")) { el.style.removeProperty("max-width"); return; } const m = /aspect-ratio:\s*([\d.]+)\s*\/\s*([\d.]+)/.exec(el.getAttribute("style") || ""); if (!m) return; const ar = +m[1] / +m[2]; if (innerWidth < 720) { el.style.removeProperty("max-width"); const g0 = el.closest(".kgrid"); if (g0) g0.style.removeProperty("--mw"); return; } const mw = 480; el.style.setProperty("max-width", mw + "px", "important"); const g = el.closest(".kgrid"); if (g) g.style.setProperty("--mw", mw + "px"); });
    document.querySelectorAll(".kmap").forEach(km => { kzInit(km); if (KZ.z > 1) return; const r = km.getBoundingClientRect(); km.querySelectorAll(".kl").forEach(l => { const q = l.getBoundingClientRect(); if (!q.width) return; if (q.right > r.right - 2 && l.classList.contains("r")) l.classList.replace("r", "l"); else if (q.left < r.left + 2 && l.classList.contains("l")) l.classList.replace("l", "r"); }); });
    document.querySelectorAll(".hubmap svg").forEach(sv => { sv.style.width = ""; sv.style.maxWidth = ""; sv.style.marginInline = ""; }); };
  { let fmT = 0; new MutationObserver(() => { clearTimeout(fmT); fmT = setTimeout(fitMaps, 30); }).observe(document.body, { childList: true, subtree: true }); window.addEventListener("resize", () => { clearTimeout(fmT); fmT = setTimeout(fitMaps, 30); }); fitMaps(); setTimeout(fitMaps, 600); setTimeout(fitMaps, 1800); }
  { let rzW = innerWidth, rzH = innerHeight, rzT = 0; window.addEventListener("resize", () => { clearTimeout(rzT); rzT = setTimeout(() => { if (Math.abs(innerWidth - rzW) > 60 || Math.abs(innerHeight - rzH) > 80) { rzW = innerWidth; rzH = innerHeight; render(); } }, 300); }); }
  const CANHOVER = () => !!(window.matchMedia && matchMedia("(hover:hover) and (pointer:fine)").matches); // phones/PWA: no hover tooltips (a tap used to flash the photo and hide it)
  document.addEventListener("mouseover", e => { if (!CANHOVER()) return; const el = e.target.closest && e.target.closest("[data-ph]"); if (el) tipShow(el, e.clientX, e.clientY); });
  document.addEventListener("mousemove", e => { if (!CANHOVER()) { if (tip && !tip.hidden) tip.hidden = true; return; } if (tip && !tip.hidden) { const el = e.target.closest && e.target.closest("[data-ph]"); if (el) tipShow(el, e.clientX, e.clientY); else if (!(e.target.closest && e.target.closest(".rmv, .smv"))) tip.hidden = true; } });
  document.addEventListener("mouseout", e => { if (tip && e.target.closest && e.target.closest("[data-ph]") && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("[data-ph]"))) tip.hidden = true; });
  document.addEventListener("focusin", e => { if (!CANHOVER()) return; const el = e.target.closest && e.target.closest("[data-ph]"); if (el) { const r = el.getBoundingClientRect(); tipShow(el, r.left, r.bottom); } });
  document.addEventListener("focusout", () => { if (tip) tip.hidden = true; });
  document.addEventListener("scroll", () => { if (tip) tip.hidden = true; }, true);
  applyEdits(); await new Promise(r => setTimeout(r, 0)); // let the phone answer touches between start-up work and the first drawing
  if (S.tab === "plan" && !cur()) S.tab = "pick";
  try { const tq = new URLSearchParams(location.search).get("trip"); if (tq && /^[A-Za-z0-9_-]{8,6000}$/.test(tq)) { const r = importTrip("JPT1." + tq); if (r.ok) S.tab = "trip"; { const u = new URL(location.href); u.searchParams.delete("trip"); history.replaceState(null, "", u.pathname + u.search + u.hash); } } } catch (e) { }
  draw(); wxLoad();
  try { history.scrollRestoration = "manual"; } catch (e) { }
  { const st = history.state; if (st && st.nt && st.h === HB.id && st.tab === S.tab && st.p === navKey().p) { navCur = st; if (st.y) navScroll(st.y); } else navSync(0); }
 const __slow = (() => { try { const c = navigator.connection; return !!(c && (c.saveData || /(^|-)2g$|3g/.test(c.effectiveType || ""))); } catch (e) { return false; } })();
  // other cities' summaries are only needed to draw where a chosen pass reaches outside this base: load them when a pass is picked, not on every visit
  let othersAsked = false; loadOthers = async () => { if (othersAsked || !S.hpass || S.hpass === "none" || __slow) return; othersAsked = true; let n = 0; for (const h of __HUBS.filter(x => x !== __B)) { if (HUBDATA[h] && HUBDATA[h]._stub) { await __loadHub(h); n++; } } if (n && (S.tab === "pick" || S.tab === "lib")) draw(); };
  setTimeout(loadOthers, 1500);
  PH_READY.then(() => { PHR = true; if (S.tab === "trip") autoToday(); draw(true); });
})();
