"""Helper for data scripts: write Thai text together with its English, so no visitor text is left without a translation.

    from en_add import En
    en = En("okinawa"); s["name"] = en("ไทย", "English"); en.save()
Hubs use data/en/hub_<hub>.json; "plans" and "modules" (Tokyo) use data/en/<name>.json. The key is the hash of the whole Thai string (en_hash.trh)."""
import json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from en_hash import trh
EN = pathlib.Path(__file__).resolve().parent.parent / "data/en"
TH = re.compile(r"[\u0e00-\u0e7f]")


class En:
    def __init__(self, name):
        self.f = EN / (f"{name}.json" if name in ("plans", "modules", "emb") else f"hub_{name}.json")
        self.raw = self.f.read_text(encoding="utf-8"); self.d = json.loads(self.raw); self.n = 0

    def __call__(self, th, en):
        if TH.search(th):
            assert en and not TH.search(en), f"no clean English for: {th[:80]}"
            if self.d.get(trh(th)) != en: self.d[trh(th)] = en; self.n += 1
        return th

    def get(self, th): return self.d.get(trh(th))

    def save(self):
        sep = (",", ":") if '": "' not in self.raw[:400] else None
        self.f.write_text(json.dumps(self.d, ensure_ascii=False, separators=sep), encoding="utf-8")
