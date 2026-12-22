/* Nihontabi service worker: network-first for pages, network-first with a short wait for changing data, cache-first for content-hashed files (offline use). */
const V = "nt-v6", MAXIMG = 500, NET_WAIT = 3000;
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(["/", "/manifest.webmanifest"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("nt-") && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// extend the worker's life for background cache work; never let a late call (InvalidStateError) break a response
const keep = (e, p) => { try { e.waitUntil(p); } catch (_) { } return p; };
async function trim(cache) { const ks = await cache.keys(); const img = ks.filter(r => r.url.includes("/img/p/")); for (let i = 0; i < img.length - MAXIMG; i++) await cache.delete(img[i]); }
// a file is stored once: other ?v= versions of the same path are removed when a new one is stored
async function putOne(ca, r, res) { const u = new URL(r.url); for (const k of await ca.keys()) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) await ca.delete(k); } await ca.put(r, res); }
// NOTE: synchronous XHR never goes through a service worker; those files are governed only by the HTTP headers in firebase.json.
// changing data (prices, hub data, dictionaries, fx, seasons ...): ask the network; if it has not answered within NET_WAIT ms hand out the cached copy of the SAME version.
// An older ?v copy is used only when the network fails (offline), so a slow phone never mixes a new app with the previous deploy's data.
// Storing the response never delays or breaks it (a storage error is ignored).
async function dataFetch(r, e) {
  const ca = await caches.open(V), same = await ca.match(r);
  const net = fetch(r).then(res => { if (res.ok) keep(e, putOne(ca, r, res.clone()).catch(() => {})); return res; });
  const offline = () => same || ca.match(r, { ignoreSearch: true }).then(m => m || Response.error());
  if (!same) return net.catch(offline);
  let timer; const slow = new Promise(res => { timer = setTimeout(() => res(same), NET_WAIT); });
  const first = await Promise.race([net.catch(() => same), slow]);
  clearTimeout(timer);
  if (first === same) keep(e, net.catch(() => {}));
  return first;
}
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname === "/sw.js") return;
  if (r.mode === "navigate") {
    // one stored page per path (no copy per ?fbclid= / ?trip= variant), only good responses
    const key = new Request(u.origin + u.pathname);
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); keep(e, caches.open(V).then(ca => ca.put(key, c)).catch(() => {})); } return res; })
      .catch(() => caches.match(key).then(m => m || caches.match("/"))));
    return;
  }
  const hashed = u.searchParams.has("v") || u.pathname.startsWith("/js/app.") || u.pathname.startsWith("/vendor/");
  if (u.pathname.startsWith("/data/") && !hashed) { e.respondWith(dataFetch(r, e)); return; } // no content hash in the URL: the file changes in place
  if (/^\/data\/(px_[a-z]+|hotel_prices)\.json$/.test(u.pathname)) { e.respondWith(dataFetch(r, e)); return; }
  if (/^\/(data|img|og|icons|js|vendor)\//.test(u.pathname)) {
    // content-hashed files: cache first, never refetched (immutable); images: cache first, refreshed in the background
    e.respondWith(caches.open(V).then(async ca => {
      const hit = await ca.match(r);
      const load = () => fetch(r).then(res => { if (res.ok) keep(e, (hashed ? putOne(ca, r, res.clone()) : ca.put(r, res.clone())).then(() => trim(ca)).catch(() => {}));
        if (res.ok && u.pathname.startsWith("/js/app.")) keep(e, ca.keys().then(ks => Promise.all(ks.map(k => { const p = new URL(k.url).pathname; return p.startsWith("/js/app.") && p !== u.pathname ? ca.delete(k) : null; }))).catch(() => {})); // keep only the current build
        return res; });
      if (hit) { if (!hashed) keep(e, load().catch(() => {})); return hit; }
      return load().catch(() => ca.match(r, { ignoreSearch: true }).then(m => m || Response.error()));
    }));
  }
});
