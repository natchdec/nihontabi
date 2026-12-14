/* Nihontabi service worker: network-first for pages, stale-while-revalidate for data/images (offline use). */
const V = "nt-v5", MAXIMG = 500, NET_WAIT = 3000;
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(["/", "/manifest.webmanifest", "/analytics.js"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("nt-") && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
async function trim(cache) { const ks = await cache.keys(); const img = ks.filter(r => r.url.includes("/img/p/")); for (let i = 0; i < img.length - MAXIMG; i++) await cache.delete(img[i]); }
// NOTE: the page loads hub data, dictionaries, modules and photos with SYNCHRONOUS XHR, which Chrome never routes through a service worker: those files are governed only by the HTTP headers in firebase.json (hub/module/photo data: immutable 1 year under a ?v=<hash> URL, see scripts/stamp_data.mjs; px_*.json and hotel_prices.json: no-cache). This race applies to the data fetched with fetch() (other hubs on switch, prices, seasons ...).
// data files: ask the network, but when it has not answered within NET_WAIT ms hand out the cached copy (the cache is still refreshed when the network finishes); offline: cache
async function dataFetch(r, e) {
  const ca = await caches.open(V), hit = (await ca.match(r)) || (await ca.match(r, { ignoreSearch: true })); // offline after a data change: an older ?v copy still beats nothing
  const net = fetch(r).then(async res => { if (res.ok) { const u = new URL(r.url); for (const k of await ca.keys()) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) await ca.delete(k); } await ca.put(r, res.clone()); } return res; });
  if (!hit) return net;
  let timer; const slow = new Promise(res => { timer = setTimeout(() => res(hit), NET_WAIT); });
  const first = await Promise.race([net.catch(() => hit), slow]);
  clearTimeout(timer);
  if (first === hit) e.waitUntil(net.catch(() => {}));
  return first;
}
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname === "/sw.js") return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(V).then(ca => ca.put(r, c)); return res; }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match("/"))));
    return;
  }
  if (/^\/data\/(px_[a-z]+|hotel_prices|hub_[a-z]+|i18n_en|car_geo|car_rules|modules|photos|en\/[a-z_]+)\.json$/.test(u.pathname)) { // prices and plan data change on every deploy: network first with a 3 s wait, then the cached copy
    e.respondWith(dataFetch(r, e));
    return;
  }
  if (/^\/(data|img|og|icons|js)\//.test(u.pathname)) {
    e.respondWith(caches.open(V).then(async ca => {
      const hit = await ca.match(r);
      const net = fetch(r).then(res => { if (res.ok) { ca.put(r, res.clone()).then(() => trim(ca)); if (u.pathname.startsWith("/js/app.")) ca.keys().then(ks => ks.forEach(k => { const p = new URL(k.url).pathname; if (p.startsWith("/js/app.") && p !== u.pathname) ca.delete(k); })); } return res; }).catch(() => hit); // js/app.<hash>.js: keep only the current build
      return hit || net;
    }));
  }
});
