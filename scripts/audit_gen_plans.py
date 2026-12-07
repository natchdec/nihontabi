"""Audit the script-generated ("gen") plans against an AI-written theme map and write data/plan_fix.json.

Inputs : docs/ai_pilot/themes_<hub>.json  {module id: {"themes": "w1 w2", "only": "jan feb" or ""}}  (written by AI, reviewed in git)
         data/hub_<hub>.json (+ data/modules.json for tokyo)  -- read only, never changed
Output : data/plan_fix.json  {"hide": {plan id: reason}, "relabel": {plan id: [themes]}}  (applied by index.html at load)
         docs/ai_pilot/audit_<hub>.json  per-plan verdicts for review
Rules  : a day "serves" a theme when the module's AI themes contain it; foliage/sakura/snow only in their months; a module with
         "only" months serves nothing outside them.  keep = >=60% of non-arrival days serve one of the plan's themes;
         relabel = one other theme covers >=60% (or two themes >=75%); hide = neither, or a day uses a module outside its "only" months.
         data/plan_fix.json "only" = {module id: [months]} for the plan engine (it skips a module outside its months)
         data/plan_fix.json "themes" = {module id: [themes]} = the AI theme map, used by the engine to match the visitor's themes
Usage  : python scripts/audit_gen_plans.py            (all hubs that have a theme map)
         python scripts/audit_gen_plans.py --delete   also REMOVE the "hide" plans from data/hub_<hub>.json (owner decision 2026-12-07:
                                                      fix or delete, do not keep hidden plans); a record goes to docs/ai_pilot/deleted_plans.json
Car plans are not touched (they are frozen and reviewed separately)."""
import itertools, json, os, sys, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEAS = {"foliage": {"oct", "nov", "dec"}, "sakura": {"mar", "apr"}, "snow": {"dec", "jan", "feb", "mar"}}
ALL = ["nature", "foliage", "food", "shop", "sakura", "anime", "culture", "onsen", "festival", "chill", "photo", "park", "night", "snow"]
SKIP = {"arrival", "departure"}


def load(p):
    with open(os.path.join(ROOT, p), encoding="utf8") as f:
        return json.load(f)


def audit(hub):
    tm = load(f"docs/ai_pilot/themes_{hub}.json")
    T = {k: set(v["themes"].split()) for k, v in tm.items()}
    ONLY = {k: set(v.get("only", "").split()) for k, v in tm.items()}
    plans = [p for p in load(f"data/hub_{hub}.json")["hub"]["plans"] if p.get("gen") and not p.get("car")]
    rows, hide, relabel = [], {}, {}
    for p in plans:
        months = set(p.get("months") or [])
        mods = [d.get("mod") for d in p.get("days", []) if d.get("mod") and d.get("mod") not in SKIP]
        if not mods:
            continue
        unknown = [m for m in mods if m not in T]
        off = sorted({m for m in mods if ONLY.get(m) and not (months & ONLY[m])})

        def serves(m, th):
            if m not in T or th not in T[m]:
                return False
            if ONLY.get(m) and not (months & ONLY[m]):
                return False
            return th not in SEAS or bool(months & SEAS[th])

        pt = set(p.get("themes") or [])
        n = len(mods)
        fit = sum(any(serves(m, t) for t in pt) for m in mods)
        better = None
        if fit / n < 0.6:
            cands = [(sum(serves(m, t) for m in mods), [t]) for t in ALL]
            cands = [c for c in cands if c[0] / n >= 0.6]
            for a, b in itertools.combinations(ALL, 2):
                c = sum(serves(m, a) or serves(m, b) for m in mods)
                if c / n >= 0.75:
                    cands.append((c - 0.5, [a, b]))
            if cands:
                better = max(cands)[1]
        if off:
            verdict = "hide"
            hide[p["id"]] = "out of season: " + ", ".join(off)
        elif fit / n >= 0.6 or not pt:
            verdict = "keep"
        elif better:
            verdict = "relabel"
            relabel[p["id"]] = better
        else:
            verdict = "hide"
            hide[p["id"]] = f"theme fit {fit}/{n}"
        rows.append({"id": p["id"], "themes": sorted(pt), "nDays": p.get("nDays"), "months": sorted(months), "fit": f"{fit}/{n}",
                     "verdict": verdict, "better": better or [], "off_season": off, "unknown_modules": unknown})
    with open(os.path.join(ROOT, f"docs/ai_pilot/audit_{hub}.json"), "w", encoding="utf8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=0)
    c = collections.Counter(r["verdict"] for r in rows)
    print(f"{hub}: {len(rows)} gen plans  keep {c['keep']}  relabel {c['relabel']}  hide {c['hide']}"
          f" (off-season {sum(1 for r in rows if r['off_season'])})  unknown modules {len({m for r in rows for m in r['unknown_modules']})}")
    return hide, relabel, {k: v["only"].split() for k, v in tm.items() if v.get("only")}, {k: v["themes"].split() for k, v in tm.items()}


def delete_plans(hub, ids, log):
    path = os.path.join(ROOT, f"data/hub_{hub}.json")
    raw = open(path, encoding="utf8").read()
    d = json.loads(raw)
    enc = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    assert enc(d) == raw, f"{path} does not round-trip; refusing to rewrite it"
    keep = []
    for p in d["hub"]["plans"]:
        if p["id"] in ids and p.get("gen") and not p.get("car"):
            log.append({"hub": hub, "id": p["id"], "title": p.get("title"), "months": p.get("months"), "reason": ids[p["id"]]})
        else:
            keep.append(p)
    removed = len(d["hub"]["plans"]) - len(keep)
    d["hub"]["plans"] = keep
    open(path, "w", encoding="utf8").write(enc(d))
    return removed


def add_replacements(hub):
    """append docs/ai_pilot/replacements_<hub>.json (from engine/regen_replacements.js) to data/hub_<hub>.json, skipping ids already present"""
    rp = os.path.join(ROOT, f"docs/ai_pilot/replacements_{hub}.json")
    if not os.path.exists(rp):
        return 0
    new = json.load(open(rp, encoding="utf8"))
    path = os.path.join(ROOT, f"data/hub_{hub}.json")
    raw = open(path, encoding="utf8").read()
    d = json.loads(raw)
    enc = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    assert enc(d) == raw, f"{path} does not round-trip; refusing to rewrite it"
    have = {p["id"] for p in d["hub"]["plans"]}
    add = [p for p in new if p["id"] not in have]
    d["hub"]["plans"].extend(add)
    open(path, "w", encoding="utf8").write(enc(d))
    return len(add)


def main():
    hubs = sorted(f[7:-5] for f in os.listdir(os.path.join(ROOT, "docs/ai_pilot")) if f.startswith("themes_") and f.endswith(".json"))
    if not hubs:
        sys.exit("no docs/ai_pilot/themes_<hub>.json")
    if "--add-replacements" in sys.argv:
        for h in hubs:
            print(f"  {h}: added {add_replacements(h)} replacement plans to data/hub_{h}.json")
    out = {"hide": {}, "relabel": {}, "only": {}, "themes": {}}
    log = []
    for h in hubs:
        hd, rl, on, tt = audit(h)
        out["relabel"].update(rl)
        out["only"].update(on)
        out["themes"].update(tt)
        if "--delete" in sys.argv and hd:
            print(f"  {h}: deleted {delete_plans(h, hd, log)} plans from data/hub_{h}.json")
        else:
            out["hide"].update(hd)
    if log:
        lp = os.path.join(ROOT, "docs/ai_pilot/deleted_plans.json")
        old = json.load(open(lp, encoding="utf8")) if os.path.exists(lp) else []
        with open(lp, "w", encoding="utf8") as f:
            json.dump(old + log, f, ensure_ascii=False, indent=0)
    with open(os.path.join(ROOT, "data/plan_fix.json"), "w", encoding="utf8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    print("data/plan_fix.json: hide", len(out["hide"]), "relabel", len(out["relabel"]), "season-only modules", len(out["only"]))


if __name__ == "__main__":
    main()
