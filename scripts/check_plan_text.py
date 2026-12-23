"""Check data/plan_text.json (AI-written plan title/tagline/who) against the generated plans it overrides.
Rules: every number in the AI text appears in the plan's template title/tagline; the title starts with the plan's day count;
the who line discloses AI ("ข้อความเรียบเรียงโดย AI" / "text written by AI"); length limits; a plan with several months names no
single month. Exit 1 and list the failures when any entry breaks a rule.   usage: python scripts/check_plan_text.py [--drop]
--drop rewrites data/plan_text.json without the failing entries (the page then shows the template text for them)."""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TH_M = ["มกรา", "กุมภา", "มีนา", "เมษา", "พฤษภา", "มิถุนา", "กรกฎา", "สิงหา", "กันยา", "ตุลา", "พฤศจิกา", "ธันวา",
        "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]
EN_M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
NUM = re.compile(r"\d[\d,]*(?:\.\d+)?")


def nums(s):
    return {n.replace(",", "") for n in NUM.findall(s or "")}


def main():
    pt = json.load(open(os.path.join(ROOT, "data/plan_text.json"), encoding="utf8"))
    plans = {}
    for f in os.listdir(os.path.join(ROOT, "data")):
        if f.startswith("hub_") and f.endswith(".json"):
            for p in json.load(open(os.path.join(ROOT, "data", f), encoding="utf8"))["hub"]["plans"]:
                plans[p["id"]] = p
    bad = {}
    for pid, o in pt.items():
        errs = []
        p = plans.get(pid)
        if not p:
            bad[pid] = ["unknown plan id"]
            continue
        allowed = nums(p.get("title")) | nums(p.get("tagline")) | {str(p.get("nDays"))} | {"5", "1"}  # "/5" of the month score, "1 night"
        for lang in ("th", "en"):
            t = o.get(lang) or {}
            for k in ("title", "tagline", "who"):
                if not isinstance(t.get(k), str) or not t[k].strip():
                    errs.append(f"{lang}.{k} missing")
            if errs:
                continue
            extra = (nums(t["title"]) | nums(t["tagline"]) | nums(t["who"])) - allowed
            if extra:
                errs.append(f"{lang}: numbers not in template {sorted(extra)}")
            if not t["title"].lstrip().startswith(str(p["nDays"])):
                errs.append(f"{lang}.title does not start with {p['nDays']}")
            if len(t["title"]) > (75 if lang == "th" else 95):
                errs.append(f"{lang}.title too long ({len(t['title'])})")
            if lang == "th" and not t["who"].rstrip().endswith("ข้อความเรียบเรียงโดย AI"):
                errs.append("th.who must end with the AI disclosure")
            if lang == "en" and not t["who"].rstrip().endswith("text written by AI"):
                errs.append("en.who must end with the AI disclosure")
            if len(p.get("months") or []) > 1:
                txt = t["title"] + " " + t["tagline"]
                hit = [m for m in (TH_M if lang == "th" else EN_M) if m in txt]
                if hit:
                    errs.append(f"{lang}: names month {hit} but the plan has {len(p['months'])} months")
        if errs:
            bad[pid] = errs
    for pid, e in sorted(bad.items()):
        print(pid, "; ".join(e))
    print(f"checked {len(pt)} entries, {len(bad)} failing")
    if bad and "--drop" in sys.argv:
        for pid in bad:
            pt.pop(pid, None)
        with open(os.path.join(ROOT, "data/plan_text.json"), "w", encoding="utf8") as f:
            json.dump(pt, f, ensure_ascii=False, indent=0, sort_keys=True)
        print(f"dropped {len(bad)}, kept {len(pt)}")
        return
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
