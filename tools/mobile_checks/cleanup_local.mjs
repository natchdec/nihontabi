// Delete old Firebase Hosting versions with the local gcloud user token. Keeps the live version and the newest KEEP. (Owner authorised this in an earlier session; handoff: needs header x-goog-user-project.)
import { execSync } from "node:child_process";
const KEEP = 2, SITES = ["nihontabi", "nihontabi-63523"], B = "https://firebasehosting.googleapis.com/v1beta1/", P = "nihontabi-63523";
const token = execSync("gcloud auth print-access-token", { encoding: "utf8", shell: true }).trim();
const api = async (m, u) => { const r = await fetch(u, { method: m, headers: { Authorization: "Bearer " + token, "x-goog-user-project": P } }); const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) { /* not json */ } return { ok: r.ok, status: r.status, j }; };
for (const site of SITES) {
  let vs = [], pt = "";
  do { const r = await api("GET", `${B}sites/${site}/versions?pageSize=100${pt ? "&pageToken=" + pt : ""}`); if (!r.ok) { console.log(site, "list failed", r.status, JSON.stringify(r.j).slice(0, 200)); vs = null; break; } vs = vs.concat(r.j.versions || []); pt = r.j.nextPageToken || ""; } while (pt);
  if (!vs) continue;
  const rel = await api("GET", `${B}sites/${site}/channels/live/releases?pageSize=3`); const live = (rel.j.releases || [])[0]?.version?.name;
  vs.sort((a, b) => (b.createTime || "").localeCompare(a.createTime || ""));
  const keep = new Set(vs.slice(0, KEEP).map(v => v.name)); if (live) keep.add(live);
  console.log(site, "versions", vs.length, "keeping", [...keep].map(n => n.split("/").pop()).join(","));
  let d = 0, f = 0; for (const v of vs) { if (keep.has(v.name) || v.status === "DELETED") continue; const r = await api("DELETE", B + v.name); r.ok ? d++ : f++; }
  console.log(site, "deleted", d, "failed", f);
}
