"""Builds specialty armour sets into the packs (0.0.24).

For each set in SETS:  assets/armour/<set>/<set>_<slot>.geo.json + <texture>.png  ->
  BP items/armour/<set>_<slot>.json, items/<material>.json, recipes/armour/<set>_<slot>.json (+ material recipe)
  RP attachables/<set>_<slot>.json, models/attachables/<set>_<slot>.geo.json, textures/models/armour/<set>.png,
     item icons (interim pixel icons unless assets/armour/<set>/icons/<name>.png exists), item_texture.json, en_US.lang

Geometry: Codex models use "<part>_anchor" bones whose pivots match the player skeleton. They are renamed to the
player bone names (head, body, rightArm, leftArm, rightLeg, leftLeg) so the attachable follows the player.
Usage: python3 tools/armour_build.py
"""
import json, os, re, shutil
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BP, RP = f"{ROOT}/TheWilds_BP", f"{ROOT}/TheWilds_RP"
FMT = "1.21.90"

# Phase II master section 8: tier stats (helmet, chest, legs, boots)
TIERS = {
    1: dict(prot=(2, 7, 5, 3), dur=(198, 288, 270, 234), ench=9),
    2: dict(prot=(3, 7, 6, 3), dur=(275, 400, 375, 325), ench=10),
    3: dict(prot=(3, 8, 6, 3), dur=(363, 528, 495, 429), ench=10),
    4: dict(prot=(3, 8, 6, 3), dur=(407, 592, 555, 481), ench=15),
}
SLOTS = ("helmet", "chestplate", "leggings", "boots")
WEAR = {"helmet": "slot.armor.head", "chestplate": "slot.armor.chest", "leggings": "slot.armor.legs", "boots": "slot.armor.feet"}
ENCH = {"helmet": "armor_head", "chestplate": "armor_torso", "leggings": "armor_legs", "boots": "armor_feet"}
HIDE = {"helmet": "variable.helmet_layer_visible = 0.0;", "chestplate": "variable.chest_layer_visible = 0.0;",
        "leggings": "variable.leg_layer_visible = 0.0;", "boots": "variable.boot_layer_visible = 0.0;"}
PATTERN = {"helmet": ["MMM", "M M"], "chestplate": ["M M", "MMM", "MMM"], "leggings": ["MMM", "M M", "M M"], "boots": ["M M", "M M"]}
TITLE = {"helmet": "Helmet", "chestplate": "Chestplate", "leggings": "Leggings", "boots": "Boots"}
BONE_MAP = {"head_anchor": "head", "chest_anchor": "body", "waist_anchor": "body", "arm_r_anchor": "rightArm",
            "arm_l_anchor": "leftArm", "leg_r_anchor": "rightLeg", "leg_l_anchor": "leftLeg",
            "boot_r_anchor": "rightLeg", "boot_l_anchor": "leftLeg",
            "fit_head": "head", "fit_body": "body", "fit_waist": "body", "fit_leftarm": "leftArm", "fit_rightarm": "rightArm",
            "fit_leftleg": "leftLeg", "fit_rightleg": "rightLeg"}
PIVOT = {"head": [0, 24, 0], "body": [0, 24, 0], "rightArm": [-5, 22, 0], "leftArm": [5, 22, 0], "rightLeg": [-1.9, 12, 0], "leftLeg": [1.9, 12, 0]}

SETS = {
    "basalt": dict(
        name="Basalt", tier=3, texture="basalt_armour",
        material=dict(id="tempered_basalt_plate", name="Tempered Basalt Plate",
                      recipe=dict(ingredients=[("minecraft:polished_basalt", 4), ("minecraft:magma_cream", 1), ("minecraft:obsidian", 1)], count=2)),
        palette=dict(o=(33, 31, 38), d=(53, 52, 61), m=(72, 69, 78), l=(103, 97, 106), c=(185, 118, 64), r=(226, 186, 131)),
    ),
    "tuskbeast": dict(
        name="Tuskbeast", tier=2, texture="tuskbeast_armour",
        material=dict(id="tuskbeast_hide", name="Tuskbeast Hide"),   # dropped by wild Tuskbeasts (6-10), no recipe
        palette=dict(o=(42, 28, 20), d=(83, 55, 39), m=(133, 86, 55), l=(171, 121, 80), c=(141, 170, 195), r=(233, 214, 170)),
    ),
}

# 16x16 interim icons (PixelLab art replaces them: drop <name>.png into assets/armour/<set>/icons/)
ICON = {
    "helmet": ["................", "................", "...oooooooooo...", "..ommmmmmmmmmo..", "..omllllllllmo..", "..occcrccrcccmo.",
               "..ommmmmmmmmmo..", "..omdoooooodmo..", "..omdo....odmo..", "..omdo....odmo..", "..oddo....oddo..", "..oooo....oooo..",
               "................", "................", "................", "................"],
    "chestplate": ["................", "..oooo....oooo..", ".omlmmo..omlmmo.", ".omlmmmoommmlmo.", ".occmmmmmmmmcco.", ".odmmllllllmmdo.",
                   "..odmlmmmmlmdo..", "...omcrccrcmo...", "...ommmmmmmmo...", "...omlmmmmlmo...", "...occrccrcco...", "...ommmmmmmmo...",
                   "...oddddddddo...", "...oooooooooo...", "................", "................"],
    "leggings": ["................", "...oooooooooo...", "...occrccrcco...", "...ommmmmmmmo...", "...omlmooomlmo..", "...omlmo.omlmo..",
                 "...ommmo.ommmo..", "...occco.occco..", "...omlmo.omlmo..", "...ommmo.ommmo..", "...omdmo.omdmo..", "...omdmo.omdmo..",
                 "...ooooo.ooooo..", "................", "................", "................"],
    "boots": ["................", "................", "................", "................", "................", "...oooo..oooo...",
              "...omlo..omlo...", "...omlo..omlo...", "...occo..occo...", "...omlo..omlo...", "..ommlo.ommlo...", ".ommmlo.ommmlo..",
              ".ocrccooocrccoo.", ".ooooooooooooo..", "................", "................"],
    "material": ["................", "................", "........oooo....", "......oollmo....", "....oollmmmdo...", "...olmmmmmmmdo..",
                 "..olmcrccmmmmdo.", "..ommmmmmcrcmdo.", "..odmmmmmmmmmdo.", "...odmmlmmmmdo..", "....oddmmmddo...", ".....ooddddo....",
                 ".......oooo.....", "................", "................", "................"],
}


def icon(mask, pal, path):
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(mask):
        for x, ch in enumerate(row[:16]):
            if ch in pal: im.putpixel((x, y), (*pal[ch], 255))
    im.save(path)


def wj(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f: json.dump(data, f, indent=2); f.write("\n")


def geometry(src, ident):
    g = json.load(open(src))["minecraft:geometry"][0]
    g["description"]["identifier"] = ident
    names = {b["name"] for b in g["bones"]}
    out, renamed = [], {}
    for b in g["bones"]:
        n = b["name"]
        if n in BONE_MAP:
            renamed[n] = BONE_MAP[n]
    seen = set()
    for b in g["bones"]:
        n = b["name"]
        if n in ("root",) or (b.get("parent") in (None, "root") and not b.get("cubes") and n not in BONE_MAP):
            continue                                                       # drop wrapper bones
        if n in BONE_MAP:
            pb = BONE_MAP[n]
            if pb in seen: continue                                        # e.g. waist + chest both on body: keep one
            nb = {k: v for k, v in b.items() if k != "parent"}; nb["name"] = pb; nb["pivot"] = PIVOT[pb]
            if pb in seen:                                                 # a second part on the same player bone (waist on body)
                nb["name"] = f"wilds_{n}"; nb["parent"] = pb
            seen.add(pb); out.append(nb); continue
        nb = dict(b); nb["name"] = f"wilds_{n}"                            # keep cubes in uniquely named child bones
        par = b.get("parent")
        nb["parent"] = renamed.get(par, f"wilds_{par}")
        out.append(nb)
    g["bones"] = out
    return {"format_version": "1.16.0", "minecraft:geometry": [g]}


def build(key, s):
    t = TIERS[s["tier"]]; mat = s["material"]; mid = f"wilds:{mat['id']}"
    lang, atlas = {}, {}
    src = f"{ROOT}/assets/armour/{key}"
    icon_dir = f"{RP}/textures/items/wilds/armour"; os.makedirs(icon_dir, exist_ok=True)
    os.makedirs(f"{RP}/textures/models/armour", exist_ok=True)
    shutil.copy(f"{src}/{s['texture']}.png", f"{RP}/textures/models/armour/{key}.png")

    def place_icon(name, mask):
        own = f"{src}/icons/{name}.png"
        if os.path.exists(own): shutil.copy(own, f"{icon_dir}/{name}.png")
        else: icon(mask, s["palette"], f"{icon_dir}/{name}.png")
        atlas[f"wilds_{name}"] = {"textures": f"textures/items/wilds/armour/{name}"}

    # material
    place_icon(mat["id"], ICON["material"])
    wj(f"{BP}/items/armour/{mat['id']}.json", {"format_version": FMT, "minecraft:item": {
        "description": {"identifier": mid, "menu_category": {"category": "items"}},
        "components": {"minecraft:icon": f"wilds_{mat['id']}", "minecraft:display_name": {"value": f"item.{mid}.name"}, "minecraft:max_stack_size": 64}}})
    lang[f"item.{mid}.name"] = mat["name"]
    r = mat.get("recipe")
    if r: wj(f"{BP}/recipes/armour/{mat['id']}.json", {"format_version": FMT, "minecraft:recipe_shapeless": {
        "description": {"identifier": mid}, "tags": ["crafting_table"],
        "ingredients": [{"item": i, "count": n} for i, n in r["ingredients"]],
        "unlock": [{"item": r["ingredients"][0][0]}], "result": {"item": mid, "count": r["count"]}}})

    for i, slot in enumerate(SLOTS):
        iid = f"wilds:{key}_{slot}"; name = f"{key}_{slot}"
        place_icon(name, ICON[slot])
        wj(f"{BP}/items/armour/{name}.json", {"format_version": FMT, "minecraft:item": {
            "description": {"identifier": iid, "menu_category": {"category": "equipment", "group": f"minecraft:item.{slot}"}},
            "components": {
                "minecraft:icon": f"wilds_{name}", "minecraft:display_name": {"value": f"item.{iid}.name"},
                "minecraft:max_stack_size": 1,
                "minecraft:wearable": {"slot": WEAR[slot], "protection": t["prot"][i]},
                "minecraft:durability": {"max_durability": t["dur"][i]},
                "minecraft:enchantable": {"slot": ENCH[slot], "value": t["ench"]},
                "minecraft:repairable": {"repair_items": [{"items": [mid], "repair_amount": "context.other->query.remaining_durability + 0.25 * context.other->query.max_durability"}]},
                "minecraft:tags": {"tags": ["minecraft:is_armor", "wilds:armour", f"wilds:armour_{key}"]}}}})
        lang[f"item.{iid}.name"] = f"{s['name']} {TITLE[slot]}"
        wj(f"{BP}/recipes/armour/{name}.json", {"format_version": FMT, "minecraft:recipe_shaped": {
            "description": {"identifier": iid}, "tags": ["crafting_table"], "pattern": PATTERN[slot],
            "key": {"M": {"item": mid}}, "unlock": [{"item": mid}], "result": {"item": iid, "count": 1}}})
        gid = f"geometry.wilds.{name}"
        wj(f"{RP}/models/attachables/{name}.geo.json", geometry(f"{src}/{name}.geo.json", gid))
        wj(f"{RP}/attachables/{name}.json", {"format_version": "1.10.0", "minecraft:attachable": {"description": {
            "identifier": iid, "materials": {"default": "armor", "enchanted": "armor_enchanted"},
            "textures": {"default": f"textures/models/armour/{key}", "enchanted": "textures/misc/enchanted_item_glint"},
            "geometry": {"default": gid}, "scripts": {"parent_setup": HIDE[slot]},
            "render_controllers": ["controller.render.armor"]}}})
    return lang, atlas


def merge_lang(path, entries):
    lines = open(path).read().splitlines() if os.path.exists(path) else []
    keys = {l.split("=", 1)[0]: n for n, l in enumerate(lines) if "=" in l}
    for k, v in entries.items():
        if k in keys: lines[keys[k]] = f"{k}={v}"
        else: lines.append(f"{k}={v}")
    open(path, "w").write("\n".join(lines) + "\n")


if __name__ == "__main__":
    all_lang, all_atlas = {}, {}
    for k, s in SETS.items():
        l, a = build(k, s); all_lang.update(l); all_atlas.update(a)
    merge_lang(f"{RP}/texts/en_US.lang", all_lang)
    p = f"{RP}/textures/item_texture.json"; d = json.load(open(p)); d["texture_data"].update(all_atlas); wj(p, d)
    print(f"built {len(SETS)} set(s): {', '.join(SETS)}; {len(all_lang)} names, {len(all_atlas)} icons")
