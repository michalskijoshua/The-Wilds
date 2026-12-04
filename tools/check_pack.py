"""Resource-pack checks that the test server can't do (it never loads the RP). Added 0.0.39 after a device content log.
  1. Every geometry an attachable or client entity names is defined in a .geo.json under models/entity or models/blocks
     (the only folders the game reads geometry from: a models/attachables folder was silently ignored).
  2. Every Geometry.x / Texture.x / Material.x a render controller uses (for the entities that use it) is defined by
     that entity's description.
  3. No geometry adds an armor_offset.* locator (several looks on one entity clashed on devices).
Exits 1 on any problem. Usage: python3 tools/check_pack.py
"""
import glob, json, os, re, sys
RP = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "TheWilds_RP")
probs = []
geos = {}
for f in glob.glob(os.path.join(RP, "models", "**", "*.json"), recursive=True):
    rel = os.path.relpath(f, RP).replace(os.sep, "/")
    d = json.load(open(f))
    for g in d.get("minecraft:geometry", []):
        gid = g["description"]["identifier"]
        if not (rel.startswith("models/entity/") or rel.startswith("models/blocks/")): probs.append(f"{rel}: geometry {gid} outside models/entity or models/blocks")
        geos[gid] = rel
        for b in g.get("bones", []):
            for loc in b.get("locators", {}) or {}:
                if loc.startswith("armor_offset"): probs.append(f"{rel}: locator {loc} on bone {b['name']}")
rcs = {}
for f in glob.glob(os.path.join(RP, "render_controllers", "*.json")):
    rcs.update(json.load(open(f)).get("render_controllers", {}))
for kind, pat in (("attachable", "attachables/**/*.json"), ("client_entity", "entity/*.json")):
    for f in glob.glob(os.path.join(RP, pat), recursive=True):
        d = json.load(open(f)); desc = d.get(f"minecraft:{kind}", {}).get("description", {})
        ident = desc.get("identifier", f)
        for gid in (desc.get("geometry") or {}).values():
            if gid not in geos: probs.append(f"{ident}: geometry {gid} not defined")
        names = {f"Geometry.{k}" for k in desc.get("geometry", {})} | {f"Texture.{k}" for k in desc.get("textures", {})} | {f"Material.{k}" for k in desc.get("materials", {})}
        for rc in desc.get("render_controllers", []):
            rid = rc if isinstance(rc, str) else next(iter(rc))
            r = rcs.get(rid)
            if r is None:
                if not rid.startswith("controller.render.wilds"): continue   # vanilla controllers (armor, item_default)
                probs.append(f"{ident}: render controller {rid} missing"); continue
            used = set(re.findall(r"\b(Geometry|Texture|Material)\.([A-Za-z0-9_]+)", json.dumps(r)))
            for k, n in used:
                if f"{k}.{n}" not in names: probs.append(f"{ident}: {rid} uses {k}.{n}, not defined by the entity")
for p in probs: print("PROBLEM", p)
print(f"check_pack: {len(geos)} geometries, {len(rcs)} render controllers, {len(probs)} problem(s)")
sys.exit(1 if probs else 0)
