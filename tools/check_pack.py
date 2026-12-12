"""Resource-pack checks that the test server can't do (it never loads the RP). Added 0.0.39 after a device content log.
  1. Every geometry an attachable or client entity names is defined in a .geo.json under models/entity or models/blocks
     (the only folders the game reads geometry from: a models/attachables folder was silently ignored).
  2. Every Geometry.x / Texture.x / Material.x a render controller uses (for the entities that use it) is defined by
     that entity's description.
  3. No geometry adds an armor_offset.* locator (several looks on one entity clashed on devices), and the looks of one
     entity agree on where their "body" bone is (the game builds armor_offset.default_neck from it: 0.0.39 device log).
  4. The RP manifest declares the "pbr" capability (0.0.41: without it Vibrant Visuals was off on the Director's Realm).
  5. Armour geometry has the player bones it must follow (0.0.43: 27 pieces lacked arm/leg bones and stayed stiff):
     helmet: head; chestplate: body, rightArm, leftArm; leggings and boots: rightLeg, leftLeg.
  6. No path inside a pack is over 80 characters (Switch limit, found by Guilds+ on 23 Nov), and the manifests carry
     pack_scope "world" (RP) and the two packs' dependencies on each other (0.0.43, Marketplace guidelines).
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
bodies = {}                                                     # geometry id -> pivot of its "body" bone
for f in glob.glob(os.path.join(RP, "models", "**", "*.json"), recursive=True):
    for g in json.load(open(f)).get("minecraft:geometry", []):
        for b in g.get("bones", []):
            if b["name"] == "body": bodies[g["description"]["identifier"]] = tuple(b.get("pivot", [0, 0, 0]))
rcs = {}
for f in glob.glob(os.path.join(RP, "render_controllers", "*.json")):
    rcs.update(json.load(open(f)).get("render_controllers", {}))
for kind, pat in (("attachable", "attachables/**/*.json"), ("client_entity", "entity/*.json")):
    for f in glob.glob(os.path.join(RP, pat), recursive=True):
        d = json.load(open(f)); desc = d.get(f"minecraft:{kind}", {}).get("description", {})
        ident = desc.get("identifier", f)
        for gid in (desc.get("geometry") or {}).values():
            if gid not in geos: probs.append(f"{ident}: geometry {gid} not defined")
        piv = {bodies[g] for g in (desc.get("geometry") or {}).values() if g in bodies}
        if kind == "client_entity" and len(piv) > 1: probs.append(f"{ident}: its looks put the 'body' bone in different places {sorted(piv)} (locator clash)")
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
NEED = {"helmet": {"head"}, "chestplate": {"body", "rightArm", "leftArm"}, "leggings": {"rightLeg", "leftLeg"}, "boots": {"rightLeg", "leftLeg"}}
for f in glob.glob(os.path.join(RP, "models", "entity", "attachables", "*.geo.json")):
    n = os.path.basename(f)[:-len(".geo.json")]
    slot = next((k for k in NEED if re.search(rf"_{k}(_glow|_layer\d+)?$", n)), None)
    if not slot: continue
    for g in json.load(open(f))["minecraft:geometry"]:
        miss = NEED[slot] - {b["name"] for b in g["bones"]}
        if miss: probs.append(f"{n}: {slot} geometry lacks player bone(s) {sorted(miss)}: it would not follow the wearer")
for pk in ("TheWilds_RP", "TheWilds_BP"):
    base = os.path.join(os.path.dirname(RP), pk)
    for f in glob.glob(os.path.join(base, "**", "*"), recursive=True):
        rel = os.path.relpath(f, base).replace(os.sep, "/")
        if os.path.isfile(f) and len(rel) > 80: probs.append(f"{pk}/{rel}: path is {len(rel)} characters (limit 80)")
_rp = json.load(open(os.path.join(RP, "manifest.json"))); _bp = json.load(open(os.path.join(os.path.dirname(RP), "TheWilds_BP", "manifest.json")))
if _rp["header"].get("pack_scope") != "world": probs.append("RP manifest: pack_scope is not \"world\"")
if not any(d.get("uuid") == _bp["header"]["uuid"] for d in _rp.get("dependencies", [])): probs.append("RP manifest: does not depend on the BP")
if not any(d.get("uuid") == _rp["header"]["uuid"] for d in _bp.get("dependencies", [])): probs.append("BP manifest: does not depend on the RP")
if "pbr" not in json.load(open(os.path.join(RP, "manifest.json"))).get("capabilities", []):
    probs.append("manifest.json: no \"pbr\" capability (Vibrant Visuals gets switched off for the whole world)")
for p in probs: print("PROBLEM", p)
print(f"check_pack: {len(geos)} geometries, {len(rcs)} render controllers, {len(probs)} problem(s)")
sys.exit(1 if probs else 0)
