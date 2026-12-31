"""Wandelt die Rohdaten (GGG-Skilltree, Path of Building, Exiled Exchange 2, poe2db)
in kompakte JSON-Dateien fuer die App um.

Aufruf:  python -I tools/build_data.py <roh-ordner> <ziel-ordner>
Der Roh-Ordner braucht: dl/ggg-tree, dl/pob, dl/ee2, web/tree_de.json
"""
import glob
import json
import os
import re
import shutil
import sys

RAW, OUT = sys.argv[1], sys.argv[2]
DL = os.path.join(RAW, "dl")
WEB = os.path.join(RAW, "web")
os.makedirs(OUT, exist_ok=True)


def read(path):
    with open(path, encoding="utf8", errors="replace") as f:
        return f.read()


def dump(name, obj):
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf8", newline="\n") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{name:18} {os.path.getsize(path) / 1024:8.0f} KB")


def clean(s):
    """[Tag|Text] -> Text, [Text] -> Text, <underline>{Text} -> Text"""
    s = re.sub(r"<[a-z]+>\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\[([^\]|]+)\|([^\]]*)\]", r"\2", s)
    return re.sub(r"\[([^\]|]+)\]", r"\1", s)


# ---------------------------------------------------------------- Lua-Literale
TOKEN = re.compile(
    r"\s+|--[^\n]*|(?P<str>\"(?:\\.|[^\"\\])*\")|(?P<num>-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)"
    r"|(?P<name>[A-Za-z_][A-Za-z0-9_]*)|(?P<sym>[{}\[\]=,;])"
)


def lua_tokens(text):
    pos, out = 0, []
    while pos < len(text):
        m = TOKEN.match(text, pos)
        if not m:
            raise ValueError("Lua-Token unbekannt: " + text[pos : pos + 60])
        pos = m.end()
        kind = m.lastgroup
        if kind == "str":
            raw = m.group()[1:-1]
            raw = raw.replace("\\n", "\n").replace('\\"', '"').replace("\\'", "'").replace("\\\\", "\\")
            out.append(("v", raw))
        elif kind == "num":
            v = float(m.group())
            out.append(("v", int(v) if v == int(v) else v))
        elif kind == "name":
            w = m.group()
            out.append(("v", {"true": True, "false": False, "nil": None}[w]) if w in ("true", "false", "nil") else ("n", w))
        elif kind == "sym":
            out.append(("s", m.group()))
    return out


def lua_value(tok, i):
    kind, val = tok[i]
    if kind == "v":
        return val, i + 1
    if (kind, val) != ("s", "{"):
        raise ValueError(f"Unerwartetes Token {tok[i]}")
    i += 1
    arr, obj = [], {}
    while tok[i] != ("s", "}"):
        if tok[i] == ("s", "["):
            key, i = lua_value(tok, i + 1)
            i += 2  # ] =
            obj[key], i = lua_value(tok, i)
        elif tok[i][0] == "n":
            key = tok[i][1]
            obj[key], i = lua_value(tok, i + 2)
        else:
            v, i = lua_value(tok, i)
            arr.append(v)
        if tok[i] in (("s", ","), ("s", ";")):
            i += 1
    i += 1
    if obj and arr:
        obj["_"] = arr
        return obj, i
    return (obj if obj else arr), i


def lua_table(text):
    return lua_value(lua_tokens(text), 0)[0]


# ---------------------------------------------------------------- Skilltree
def build_tree():
    en = json.loads(read(f"{DL}/ggg-tree/data.json"))
    de = json.loads(read(f"{WEB}/tree_de.json"))
    dn, do = de["nodes"], de["skillOverrides"]
    frames = json.loads(read(f"{DL}/ggg-tree/assets/skills.json"))["frames"]
    icons, icon_ix = [], {}

    def icon(path, kind):
        for prefix in (kind, "notableActive", "normalActive", "keystoneActive"):
            key = f"{prefix}:{path}"
            if key in frames:
                if key not in icon_ix:
                    f = frames[key]["frame"]
                    icon_ix[key] = len(icons)
                    icons.append([f["x"], f["y"], f["w"], f["h"]])
                return icon_ix[key]
        return -1

    def stats_of(src, fallback):
        lines = []
        for s in src if src is not None else fallback:
            lines += [x for x in clean(s).split("\n") if x.strip()]
        return lines

    nodes = {}
    for k, v in en["nodes"].items():
        if k == "root" or not v.get("id"):
            continue
        if v.get("isMastery"):
            continue
        t = "s"
        if "classStartIndex" in v:
            t = "start"
        elif v.get("isAscendancyStart"):
            t = "astart"
        elif v.get("isKeystone"):
            t = "k"
        elif v.get("isJewelSocket"):
            t = "j"
        elif v.get("isNotable"):
            t = "n"
        elif v.get("isGenericAttribute"):
            t = "a"
        d = dn.get(k, {})
        same = len(d.get("stats", [])) == len(v["stats"])
        kind = {"k": "keystoneActive", "n": "notableActive"}.get(t, "normalActive")
        st = stats_of(v["stats"], [])
        for ve in v.get("variantEffects", []) or []:
            st += stats_of(ve.get("stats", []), [])
        node = {
            "s": v["id"],
            "n": clean(v["name"] or ""),
            "d": clean(d.get("name") or v["name"] or ""),
            "t": t,
            "x": round(v["x"]),
            "y": round(v["y"]),
            "i": icon(v["icon"], kind),
            "e": st,
            "g": stats_of(d["stats"], v["stats"]) if same and d else st,
            "o": [int(o) for o in v["out"] if o in en["nodes"] and not en["nodes"][o].get("isMastery") and o != "root"],
        }
        if v.get("ascendancyId"):
            node["a"] = v["ascendancyId"]
        if v.get("isFree") and not v.get("unlockConstraint") and node["o"]:
            node["gr"] = 1  # Gratis-Knoten der Aszendenz (Blutmagierin, Schmied von Kitava)
        elif v.get("isFree") or v.get("unlockConstraint") or v.get("isBlighted"):  # frei, aber ohne Verbindung: Belohnung aus der Kampagne
            node["l"] = 1  # gesperrt / nicht normal erreichbar
        arcs = {}
        for c in v.get("connections", []) or []:
            if c.get("orbitX") is not None and c.get("orbit"):
                arcs[str(c["to"])] = [round(c["orbitX"]), round(c["orbitY"])]
        g = en["groups"].get(str(v["group"]))
        for o in v["out"]:
            w = en["nodes"].get(o, {})
            if o not in arcs and g and w.get("group") == v["group"] and w.get("orbit") == v["orbit"] and v["orbit"]:
                arcs[o] = [round(g["x"]), round(g["y"])]
        if arcs:
            node["c"] = arcs
        if v.get("flavourText"):
            node["f"] = 1
        nodes[k] = node

    ov = {}
    for k, v in en["skillOverrides"].items():
        d = do.get(k, {})
        ov[k] = {
            "s": v["id"], "n": clean(v["name"]), "d": clean(d.get("name") or v["name"]),
            "e": stats_of(v.get("stats", []), []),
            "g": stats_of(d.get("stats"), v.get("stats", [])),
            "i": icon(v["icon"], "notableActive" if v.get("isNotable") else "normalActive"),
        }
    starts = {}
    for k, v in en["nodes"].items():
        for ix in v.get("classStartIndex", []) or []:
            starts[ix] = int(k)
    classes = []
    for ix, c in enumerate(en["classes"]):
        if not c["ascendancies"]:
            continue
        cd = de["classes"][ix]
        names = {a["id"]: a.get("name") for a in cd["ascendancies"]}
        pairs = c.get("overridePairs") or {}
        classes.append({
            "n": c["name"], "d": cd["name"], "start": starts.get(ix),
            "attr": [c["base_str"], c["base_dex"], c["base_int"]],
            "asc": [{"id": a["id"], "n": a["name"], "d": names.get(a["id"]) or a["name"]}
                    for a in c["ascendancies"] if a.get("name")],
            "ov": {k: str(v) for k, v in pairs.items()} if isinstance(pairs, dict) else {},
        })
    dump("tree.json", {"nodes": nodes, "ov": ov, "classes": classes, "icons": icons,
                       "box": [en["min_x"], en["min_y"], en["max_x"], en["max_y"]]})
    shutil.copy(f"{DL}/ggg-tree/assets/skills.webp", os.path.join(OUT, "skills.webp"))
    missing = [c["n"] for c in classes if c["start"] is None]
    assert not missing, missing


# ---------------------------------------------------------------- Uebersetzungen
def ee2(lang, name):
    return [json.loads(x) for x in read(f"{DL}/ee2/renderer/public/data/{lang}/{name}.ndjson").splitlines() if x.strip()]


ITEMS_DE = ee2("de", "items")
GEM_DE = {i["refName"]: i["name"] for i in ITEMS_DE if i["namespace"] == "GEM"}
BASE_DE = {i["refName"]: i["name"] for i in ITEMS_DE if i["namespace"] == "ITEM"}
UNIQUE_DE = [(i.get("refName") or i["name"], i["name"], (i.get("unique") or {}).get("base")) for i in ITEMS_DE if i["namespace"] == "UNIQUE" and i.get("name")]


def poe2db_gem_names():
    """Zweite Quelle fuer deutsche Gemmennamen: Links der deutschen poe2db-Seiten."""
    out = {}
    for f in ("gems_de", "sup_de", "spirit_de"):
        p = f"{WEB}/{f}.html"
        if os.path.exists(p):
            for slug, name in re.findall(r'href="(?:/de/)?([A-Za-z0-9_%\'\-]+)"[^>]*>([^<]{2,60})</a>', read(p)):
                out.setdefault(slug.replace("_", " ").replace("%27", "'"), name.strip())
    return out


# ---------------------------------------------------------------- Gemmen
TIER_LEVEL = {0: 1, 1: 1, 2: 3, 3: 6, 4: 10, 5: 14, 6: 18, 7: 22, 8: 26, 9: 31, 10: 36, 11: 41, 12: 46, 13: 52, 14: 58, 15: 64}

# Unterstuetzungen: ungefaehre Stufe, ab der die passende ungeschnittene Gemme faellt
SUPPORT_LEVEL = {0: 1, 1: 1, 2: 14, 3: 20, 4: 28, 5: 45}


def build_gems():
    db = poe2db_gem_names()
    text = read(f"{DL}/pob/src/Data/Gems.lua")
    gems = lua_table(text[text.index("return {") + 7 :])
    # Skill-Eigenschaften: damit laesst sich pruefen, welche Unterstuetzung wozu passt
    desc, skill = {}, {}
    names = lambda t: re.findall(r"SkillType\.(\w+)", t or "")
    for f in glob.glob(f"{DL}/pob/src/Data/Skills/*.lua"):
        for sid, body in re.findall(r'^skills\["([^"]+)"\] = \{\n(.*?)^\}', read(f), re.S | re.M):
            get = lambda k: (re.search(r"^\t" + k + r" = \{(.*?)\}", body, re.M) or [None, ""])[1]
            m = re.search(r'^\tdescription = "((?:\\.|[^"\\])*)"', body, re.M)
            desc[sid] = clean(m.group(1).replace('\\"', '"').replace("\\n", " ")) if m else ""
            skill[sid] = {"st": names(get("skillTypes")), "mt": names(get("minionSkillTypes")), "rq": names(get("requireSkillTypes")),
                          "ex": names(get("excludeSkillTypes")), "f": re.findall(r'"([^"]+)"', get("gemFamily"))}
    out = {}
    for key, g in gems.items():
        name = g["name"]
        if "{0}" in name or not g.get("gameId"):
            continue
        tags = sorted(t for t, on in g["tags"].items() if on is True)
        sup = "support" in tags
        entry = {
            "n": name, "d": GEM_DE.get(name) or db.get(name) or name, "id": g["gameId"],
            "k": "u" if sup else ("p" if g["gemType"] in ("Spirit", "Buff", "Persistent") or "persistent" in tags else "a"),
            "T": g.get("Tier", 0), "l": TIER_LEVEL.get(g.get("Tier", 0), 1) if not sup else 1,
            "t": tags, "w": g.get("weaponRequirements", ""),
            "r": [g.get("reqStr", 0), g.get("reqDex", 0), g.get("reqInt", 0)],
            "h": desc.get(g.get("grantedEffectId"), ""),
        }
        effects = [skill[e] for k, e in g.items() if re.match(r"(additionalG|g)rantedEffectId\d*$", k) and e in skill]
        if sup:
            entry["l"] = SUPPORT_LEVEL.get(g.get("Tier", 0), 1)
            entry["rq"] = [e["rq"] for e in effects][:1]
            entry["ex"] = effects[0]["ex"] if effects else []
            entry["f"] = effects[0]["f"] if effects else []
        else:
            entry["st"] = [sorted(set(e["st"] + e["mt"])) for e in effects if e["st"]]
        old = out.get(name)
        if old is None or (old["T"] == 0 and entry["T"] > 0):
            out[name] = entry
    dump("gems.json", list(out.values()))


# ---------------------------------------------------------------- Basistypen
def build_bases():
    out, seen = [], set()
    for f in glob.glob(f"{DL}/pob/src/Data/Bases/*.lua"):
        for body in re.findall(r'\nitemBases\["[^"]+"\] = (\{\n.*?\n\})', read(f), re.S):
            b = lua_table(body)
            if b["name"] in seen or b["type"] in ("Fishing Rod",):
                continue
            seen.add(b["name"])
            req = b.get("req") or {}
            if isinstance(req, list):
                req = {}
            e = {"n": b["name"], "d": BASE_DE.get(b["name"], b["name"]), "c": b["type"],
                 "s": b.get("subType", ""), "l": req.get("level", 1),
                 "r": [req.get("str", 0), req.get("dex", 0), req.get("int", 0)],
                 "t": sorted(k for k, v in (b.get("tags") or {}).items() if v is True)}
            if isinstance(b.get("weapon"), dict):
                w = b["weapon"]
                e["w"] = [w.get("PhysicalMin", 0), w.get("PhysicalMax", 0), w.get("AttackRateBase", 0), w.get("CritChanceBase", 0)]
                # Manche Grundwaffen haben von sich aus Elementar- oder Chaosschaden (Mittelwerte)
                mid = [sum(w.get(k + m, 0) for k in ks for m in ("Min", "Max")) / 2 for ks in (("Fire", "Cold", "Lightning"), ("Chaos",))]
                if any(mid):
                    e["e"] = mid
            if isinstance(b.get("armour"), dict):
                a = b["armour"]
                e["a"] = [a.get("Armour", 0), a.get("Evasion", 0), a.get("EnergyShield", 0)]
            if b.get("implicit"):
                e["i"] = b["implicit"]
            out.append(e)
    dump("bases.json", out)
    dump("uniques.json", [[a, b, c] for a, b, c in UNIQUE_DE])
    return out


# ---------------------------------------------------------------- Modifikatoren
def build_mods():
    # Juwelen, Flaeschchen und Phiolen haben eigene Listen. "d" sagt, wozu ein Wert gehoert (leer = normale Ausruestung).
    out = []
    for name, domain in (("ModItem", ""), ("ModJewel", "Jewel"), ("ModFlask", "Flask"), ("ModCharm", "Charm")):
        out += read_mods(read(f"{DL}/pob/src/Data/{name}.lua"), domain)
    dump("mods.json", out)
    return out


def read_mods(text, domain):
    out = []
    for line in text.splitlines():
        m = re.match(r'\t\["([^"]+)"\] = (\{.*\}),\s*$', line)
        if not m:
            continue
        d = lua_table(m.group(2))
        # Reihenfolge zaehlt: Der erste Tag, den die Basis hat, entscheidet. "!" davor heisst: geht hier nicht.
        pairs = list(zip(d.get("weightKey", []), d.get("weightVal", [])))
        if not any(v > 0 for _, v in pairs):
            continue
        while pairs[-1][1] == 0:
            pairs.pop()
        tags = [k if v > 0 else "!" + k for k, v in pairs]
        lines = d.get("_", [])
        out.append({"i": m.group(1), "p": 1 if d["type"] == "Prefix" else 0, "a": d.get("affix", ""),
                    "l": d.get("level", 1), "g": d.get("group", ""), "k": tags,
                    "h": list((d.get("tradeHashes") or {}).keys()) if isinstance(d.get("tradeHashes"), dict) else [],
                    "s": lines})
        if domain:
            out[-1]["d"] = domain
    return out


# ---------------------------------------------------------------- Stat-Texte
def build_stats():
    def flat(rows):
        for r in rows:
            if "stats" in r:
                yield from r["stats"]
            else:
                yield r

    out = []
    en, de = list(flat(ee2("en", "stats"))), list(flat(ee2("de", "stats")))
    for lang, rows in (("de", de), ("en", en)):
        for r in rows:
            ids = (r.get("trade") or {}).get("ids") or {}
            if "pseudo" in ids and len(ids) == 1:
                continue
            hashes = sorted({int(x.split("stat_")[1].split("|")[0]) for v in ids.values() for x in v if re.search(r"stat_\d+", x)})
            for m in r.get("matchers", []):
                e = {"m": m["string"].strip(), "r": r["ref"], "h": hashes}
                if m.get("negate"):
                    e["n"] = 1
                if "value" in m and "#" not in m["string"]:
                    e["v"] = m["value"]
                if r.get("better") == -1:
                    e["b"] = -1
                if lang == "en":
                    e["L"] = 1
                out.append(e)
    dump("stats.json", out)


# ---------------------------------------------------------------- Kennungen der Handelsseite
def build_trade():
    """Text eines Werts -> Kennungen, unter denen die offizielle Handelsseite ihn sucht.
    Manche Texte gibt es doppelt: 1 dahinter heisst, der Wert gilt nur fuer die Waffe oder Ruestung selbst."""
    out = {}
    for row in ee2("en", "stats"):
        for r in row["stats"] if "stats" in row else [row]:
            t = r.get("trade") or {}
            if t.get("inverted"):
                continue
            for x in (t.get("ids") or {}).get("explicit", []):
                if not re.fullmatch(r"explicit\.stat_\d+", x):
                    continue
                e = [int(x.split("_")[1]), 1 if str(r.get("id", "")).startswith("local_") else 0]
                if e not in out.setdefault(r["ref"], []):
                    out[r["ref"]].append(e)
    dump("trade.json", out)


if __name__ == "__main__":
    build_tree()
    build_gems()
    build_bases()
    build_mods()
    build_stats()
    build_trade()
