"""Reads the official page of every active pass and looks for its listed prices there.
usage: python3 scripts/check_pass_prices.py          report only (also into the GitHub run summary)
       python3 scripts/check_pass_prices.py --write  also set the check date ("ck", today) of the passes whose prices were ALL found
A price that is missing does not prove a change (some pages show prices as pictures or refuse scripts): open the page and look before editing. Pages that answer 401/403/429 are not asked again in the same run."""
import datetime, html, json, os, pathlib, re, sys, urllib.parse, urllib.request
R = pathlib.Path(__file__).resolve().parent.parent; F = R / "index.html"; s = F.read_text(encoding="utf-8")
M = re.search(r'(<script[^>]*id="passcat"[^>]*>)([\s\S]*?)(</script>)', s); C = json.loads(M[2]); today = datetime.date.today().isoformat(); seen, refused = {}, set()
SELLER = r"veltra|klook|kkday|trip\.com|his-j|monomoney|trvlogue|impress\.co"  # shops and blogs do not count as the official page


def page(u):
    host = urllib.parse.urlsplit(u).netloc
    if u in seen: return seen[u]
    if host in refused: return ""
    t = ""
    try:
        q = urllib.parse.urlsplit(u); u2 = urllib.parse.urlunsplit(q._replace(path=urllib.parse.quote(q.path, safe="/%"), query=urllib.parse.quote(q.query, safe="=&%")))
        r = urllib.request.urlopen(urllib.request.Request(u2, headers={"User-Agent": "Mozilla/5.0 (compatible; price-check/1.0)"}), timeout=40); b = r.read(3_000_000)
        if b[:4] != b"%PDF":
            m = re.search(rb'charset=["\']?([\w-]+)', b[:3000]); t = b.decode(m[1].decode() if m else "utf-8", "ignore")
            t = html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<style[\s\S]*?</style>", " ", t))).translate(str.maketrans("０１２３４５６７８９", "0123456789")); t = re.sub(r"(?<=\d)[,，](?=\d{3})", "", t)
    except Exception as e:
        if getattr(e, "code", 0) in (401, 403, 429): refused.add(host)
    seen[u] = t; return t


ok, miss, skip = [], [], []
for p in C:
    if p["st"] != "active": continue
    want = sorted({x for r in p["p"] for x in r[1:3] if isinstance(x, (int, float)) and x}); urls = [x.split(" ")[0] for x in p.get("src") or [] if x.startswith("http")]
    urls = [u for u in urls if not re.search(SELLER, u)]
    if not want or not urls: skip.append(p); continue
    pages = [page(u) for u in urls]; best = min(([x for x in want if not re.search(r"(?<!\d)%d(?!\d)" % x, t)] for t in pages if t), key=len, default=None)
    if best is None: skip.append(p)
    elif best: miss.append((p, best))
    else: ok.append(p); p["ck"] = today
L = [f"ราคาพาส: ตรงกับหน้าทางการ {len(ok)} ใบ · หาราคาไม่ครบ {len(miss)} ใบ · เปิดหน้าไม่ได้หรือไม่มีลิงก์ {len(skip)} ใบ"] + [f"• {p['n'].split(' (')[0]}: ไม่พบ " + ", ".join(f"¥{x:,}" for x in b[:5]) + " " + p["src"][0].split(" ")[0] for p, b in miss]
print("\n".join(L)); print("not readable:", ", ".join(p["id"] for p in skip))
if os.environ.get("GITHUB_STEP_SUMMARY"): open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8").write("  \n".join(L) + "\n\n")
if "--write" in sys.argv: F.write_text(s[:M.start(2)] + json.dumps(C, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + s[M.end(2):], encoding="utf-8")
