"""One-off data fix (2026-12-22): what each JR West pass covers from Osaka, read from the coverage maps on the official pass pages
(westjr.co.jp ... /jrwest-rail-pass/<pass>/ and /other/setouchi/). Replaces the "map is a picture, could not read it" notes. Safe to run again."""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from en_hash import trh
HUBF, ENF = ROOT / "data/hub_osaka.json", ROOT / "data/en/hub_osaka.json"
doc, en = json.loads(HUBF.read_text(encoding="utf-8")), json.loads(ENF.read_text(encoding="utf-8"))
C = doc["hub"]["cover"]
def full(p, *ms):
    c = C[p]; c["partial"] = [x for x in c["partial"] if x["m"] not in ms]; c["full"] += [m for m in ms if m not in c["full"]]; c["confidence"] = "verified"
def part(p, m, th, e):
    c = C[p]; c["full"] = [x for x in c["full"] if x != m]; c["partial"] = [x for x in c["partial"] if x["m"] != m] + [{"m": m, "why": th}]; en[trh(th)] = e; c["confidence"] = "verified"
def away(p, L):
    C[p]["away"] = [a for a, _ in L]; en.update({trh(a): b for a, b in L if a != b})
full("kansai_hiroshima_area_pass", "hikone-biwako", "kinosaki-onsen", "amanohashidate", "shirahama-wakayama")
away("kansai_hiroshima_area_pass", [("Hiroshima", "Hiroshima"), ("Miyajima (เรือ JR)", "Miyajima (JR ferry)"), ("Iwakuni (JR ท้องถิ่น)", "Iwakuni (JR local train)"), ("Okayama", "Okayama"), ("Tsuyama", "Tsuyama"), ("Takamatsu", "Takamatsu"), ("Tottori (ผ่าน Kinosaki)", "Tottori (via Kinosaki)"), ("Shirahama", "Shirahama"), ("ชินคันเซ็นเลย Hiroshima ไป Hakata ไม่ครอบ", "The Shinkansen beyond Hiroshima to Hakata is not covered")])
full("sanyo_sanin_area_pass", "hikone-biwako", "kinosaki-onsen", "amanohashidate")
part("sanyo_sanin_area_pass", "shirahama-wakayama", "แผนที่พาสสิ้นสุดที่สถานี Wakayama ช่วงไป Shirahama จ่ายเพิ่ม", "The pass map ends at Wakayama Station; the section to Shirahama costs extra")
away("sanyo_sanin_area_pass", [("Okayama", "Okayama"), ("Hiroshima", "Hiroshima"), ("Miyajima (เรือ JR)", "Miyajima (JR ferry)"), ("Yamaguchi", "Yamaguchi"), ("Tottori", "Tottori"), ("Matsue", "Matsue"), ("Takamatsu", "Takamatsu"), ("Hakata/Fukuoka", "Hakata/Fukuoka")])
full("kansai_wide_area_pass", "amanohashidate")
part("setouchi_area_pass", "hikone-biwako", "แผนที่พาสสิ้นสุดที่ Kyoto ช่วงไป Hikone จ่ายเพิ่ม", "The pass map ends at Kyoto; the section to Hikone costs extra")
part("setouchi_area_pass", "shirahama-wakayama", "แผนที่พาสไม่รวมสายไป Wakayama และ Shirahama", "The pass map does not include the line to Wakayama and Shirahama")
away("setouchi_area_pass", [("Okayama", "Okayama"), ("Takamatsu", "Takamatsu"), ("Matsuyama", "Matsuyama"), ("Hiroshima", "Hiroshima"), ("Miyajima (เรือ JR)", "Miyajima (JR ferry)"), ("Yamaguchi", "Yamaguchi"), ("Hakata/Fukuoka", "Hakata/Fukuoka")])
part("kansai_mini_pass", "himeji-castle", "แผนที่พาสถึงสถานี Maiko เท่านั้น ช่วงไป Himeji จ่ายเพิ่ม", "The pass map ends at Maiko Station; the section to Himeji costs extra")
part("kansai_mini_pass", "hikone-biwako", "แผนที่พาสถึงสถานี Yamashina เท่านั้น ช่วงไป Hikone จ่ายเพิ่ม", "The pass map ends at Yamashina Station; the section to Hikone costs extra")
HUBF.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"); ENF.write_text(json.dumps(en, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print({k: (len(v["full"]), len(v["partial"]), v["confidence"]) for k, v in C.items()})
