"""Splits a whole-body Blockbench armour model into the four Bedrock armour attachables (0.0.34).

Codex's armour comes as one .bbmodel per set (all four pieces together, built around the standard player: feet at
y 0, head from y 24). Each source bone is given to one slot and one player bone by an assignment table; a bone with no
entry follows its nearest assigned ancestor. In each slot's geometry the six player bones (head, body, rightArm, leftArm,
rightLeg, leftLeg) come first with the player's pivots, so the attachable moves with the wearer; the source bones become
"wilds_<name>" children of them (cubes keep their absolute positions, bones keep their own pivots so capes can swing).

flip=True: the model faces +Z (Codex's character models; Bedrock faces -Z). It is turned 180 degrees about the vertical
axis before converting (cubes, pivots, rotations, face sides and animation keyframes), so "Left Pauldron" ends up on the
wearer's left arm.
"""
import copy, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from bbmodel_convert import convert_layers

PLAYER = {"head": [0, 24, 0], "body": [0, 24, 0], "rightArm": [-5, 22, 0], "leftArm": [5, 22, 0],
          "rightLeg": [-1.9, 12, 0], "leftLeg": [1.9, 12, 0]}
SLOTS = ("helmet", "chestplate", "leggings", "boots")


def flipped(m):
    """The model turned 180 degrees about Y (in Blockbench space)."""
    m = copy.deepcopy(m)
    for e in m["elements"]:
        if "from" in e:
            f, t = e["from"], e["to"]
            e["from"], e["to"] = [-t[0], f[1], -t[2]], [-f[0], t[1], -f[2]]
        if "origin" in e: e["origin"] = [-e["origin"][0], e["origin"][1], -e["origin"][2]]
        if "position" in e: e["position"] = [-e["position"][0], e["position"][1], -e["position"][2]]
        if "rotation" in e: r = e["rotation"]; e["rotation"] = [-r[0], r[1], -r[2]]
        fc = e.get("faces")
        if fc:
            nf = dict(fc)
            for a, b in (("north", "south"), ("east", "west")):
                if a in fc or b in fc:
                    nf[a], nf[b] = fc.get(b), fc.get(a)
                    if nf[a] is None: del nf[a]
                    if nf[b] is None: del nf[b]
            for k in ("up", "down"):
                if k in nf and nf[k].get("uv"): u = nf[k]["uv"]; nf[k] = {**nf[k], "uv": [u[2], u[3], u[0], u[1]]}
            e["faces"] = nf
    def fix_group(g):
        if "origin" in g: g["origin"] = [-g["origin"][0], g["origin"][1], -g["origin"][2]]
        if "rotation" in g: r = g["rotation"]; g["rotation"] = [-r[0], r[1], -r[2]]
    for g in m.get("groups", []): fix_group(g)
    def walk(n):
        if isinstance(n, dict):
            fix_group(n)
            for c in n.get("children", []): walk(c)
    for n in m["outliner"]: walk(n)
    for a in m.get("animations", []):
        for an in a.get("animators", {}).values():
            for kf in an.get("keyframes", []):
                for d in kf.get("data_points", []):
                    if kf["channel"] in ("rotation", "position"):
                        for k in ("x", "z"):
                            try: d[k] = -float(d[k])
                            except (TypeError, ValueError): d[k] = f"-({d[k]})"
    return m


def slot_geometries(path, ident_prefix, tex_outs, assign, flip=False, keep_anim=None, scratch="/tmp"):
    """Returns ({slot: [geo per texture layer]}, animations filtered by keep_anim(bone name)).
    assign: {source bone name (lowercase, spaces -> _): (slot, player bone) or None (drop)}."""
    src = path
    if flip:
        m = flipped(json.load(open(path)))
        src = os.path.join(scratch, os.path.basename(path) + ".flipped.bbmodel")
        json.dump(m, open(src, "w"))
    geos, anims, _ = convert_layers(src, "geometry.tmp", "animation.tmp", tex_outs)
    bones = geos[0]["minecraft:geometry"][0]["bones"]
    parent = {b["name"]: b.get("parent") for b in bones}

    def owner(n):
        while n is not None:
            if n in assign: return assign[n] or "drop"
            n = parent.get(n)
        return None
    own = {b["name"]: owner(b["name"]) for b in bones}
    unknown = [n for n, o in own.items() if o is None and any(len(b["cubes"]) for b in bones if b["name"] == n)]
    own = {n: (None if o == "drop" else o) for n, o in own.items()}
    assert not unknown, f"{path}: bones with cubes but no slot: {unknown}"
    out = {}
    for slot in SLOTS:
        layers = []
        for li, g in enumerate(geos):
            src_bones = g["minecraft:geometry"][0]["bones"]
            used_players = []
            mine = []
            for b in src_bones:
                o = own[b["name"]]
                if not o or o[0] != slot: continue
                nb = dict(b); nb["name"] = f"wilds_{b['name']}"
                p = b.get("parent")
                nb["parent"] = f"wilds_{p}" if p and own.get(p) and own[p][0] == slot else o[1]
                if b["name"] in assign and nb["parent"] != o[1] and p and own.get(p) and own[p][1] != o[1]:
                    # 0.0.43: a bone assigned to its own player bone (arm, leg) hangs from it, not from a body-side
                    # parent in the same slot (that left arms and legs following the chest only). Pivots are absolute
                    # in Bedrock geometry, so the part keeps its place unless an ancestor on the way is rotated.
                    q = p
                    while q and own.get(q) and own[q][0] == slot and own[q][1] != o[1]:
                        qb = next(x for x in src_bones if x["name"] == q)
                        assert not any(qb.get("rotation", [0, 0, 0])), f"{path}: {q} is rotated; re-parenting {b['name']} would move it"
                        q = qb.get("parent")
                    nb["parent"] = o[1]
                if nb["parent"] in PLAYER and nb["parent"] not in used_players: used_players.append(nb["parent"])
                mine.append(nb)
            if li > 0 and not any(b["cubes"] for b in mine): layers.append(None); continue
            pb = [{"name": n, "pivot": PLAYER[n]} for n in PLAYER if n in used_players]
            desc = dict(g["minecraft:geometry"][0]["description"])
            desc["identifier"] = f"{ident_prefix}_{slot}" + ("" if li == 0 else f"_layer{li}")
            desc.update({"visible_bounds_width": 3, "visible_bounds_height": 3.5, "visible_bounds_offset": [0, 1.25, 0]})
            layers.append({"format_version": "1.16.0", "minecraft:geometry": [{"description": desc, "bones": pb + mine}]})
        out[slot] = layers
    kept = {}
    for k, a in anims.items():
        bs = {f"wilds_{n}": ch for n, ch in a["bones"].items() if keep_anim and keep_anim(n)}
        if bs: kept[k.split(".")[-1]] = {**a, "bones": bs}
    return out, kept, own
