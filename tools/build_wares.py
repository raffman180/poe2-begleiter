"""Baut app/data/wares.json: welche Ware (Waehrung, Runen, Gemmen ...) in welcher Preisliste von poe.ninja steht,
mit deutschem und englischem Namen. Nur noetig, wenn nach einem Patch neue Waren dazukommen.

Aufruf:  python -I tools/build_wares.py <roh-ordner> <listen-ordner> <ziel-ordner>
Der Listen-Ordner braucht je Gruppe eine Datei x_<Gruppe>.json von
https://poe.ninja/poe2/api/economy/exchange/current/overview?league=<Liga>&type=<Gruppe>
"""
import glob
import json
import os
import sys

raw, lists, out = sys.argv[1:4]
de = {}
with open(f"{raw}/dl/ee2/renderer/public/data/de/items.ndjson", encoding="utf8") as f:
    for line in f:
        if line.strip():
            r = json.loads(line)
            if r.get("refName") and r["namespace"] in ("ITEM", "GEM"):
                de.setdefault(r["refName"], r["name"])
rows = []
for p in sorted(glob.glob(f"{lists}/x_*.json")):
    with open(p, encoding="utf8") as f:
        for i in json.load(f)["items"]:
            rows.append([i["name"], de.get(i["name"], i["name"]), os.path.basename(p)[2:-5]])
rows = [list(x) for x in dict.fromkeys(map(tuple, rows))]
with open(f"{out}/wares.json", "w", encoding="utf8", newline="\n") as f:
    json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
print(len(rows), "Waren, ohne deutschen Namen:", [r[0] for r in rows if r[0] not in de])
