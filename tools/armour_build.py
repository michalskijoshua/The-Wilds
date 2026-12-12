"""Builds specialty armour sets into the packs (0.0.24).

For each set in SETS:  assets/armour/<set>/<set>_<slot>.geo.json + <texture>.png  ->
  BP items/armour/<set>_<slot>.json, items/<material>.json, recipes/armour/<set>_<slot>.json (+ material recipe)
  RP attachables/<set>_<slot>.json, models/entity/attachables/<set>_<slot>.geo.json, textures/models/armour/<set>.png,
     item icons (assets/armour/<set>/icons/<name>.png: Codex's, 1 Dec 2026; interim pixel icons if missing), item_texture.json, en_US.lang

Geometry: Codex models use "<part>_anchor" bones whose pivots match the player skeleton. They are renamed to the
player bone names (head, body, rightArm, leftArm, rightLeg, leftLeg) so the attachable follows the player.
0.0.34: sets from Codex's whole-body .bbmodel files (tools/armour_models.py splits them into the four pieces):
  Carapax (7 colourways, Tier I), Gloom Moth (Tier I), Frost Lynx (3 coats, Tier III), Pilgrim and Briarward (Tier I),
  Grave Sentinel, Sunforged Paladin and Thorn Druid (Tier IV, animated capes). Pieces of one family (all Carapax
  colours, all Lynx coats) count together for the set bonus: every item carries the tag thewilds:armour_family_<family>.
Usage: python3 tools/armour_build.py
"""
import json, os, re, shutil
from PIL import Image

import sys
sys.path.insert(0, os.path.dirname(__file__))
from wilds_common import ROOT, RP, BP, write_json, merge_lang, merge_atlas
from armour_models import slot_geometries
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
# ---- 0.0.34 sets from whole-body .bbmodel files (assign: source bone -> (slot, player bone); None drops it)
BRIAR = {"helmet": ("helmet", "head"), "chestplate": ("chestplate", "body"), "arm_r_anchor": ("chestplate", "rightArm"),
         "arm_l_anchor": ("chestplate", "leftArm"), "leggings": ("leggings", "body"), "leg_r_anchor": ("leggings", "rightLeg"),
         "leg_l_anchor": ("leggings", "leftLeg"), "boots": ("boots", "body"), "boot_r_anchor": ("boots", "rightLeg"),
         "boot_l_anchor": ("boots", "leftLeg"), "root": None}
CARAPAX = {"helmet": ("helmet", "head"), "chestplate": ("chestplate", "body"), "arm_l": ("chestplate", "leftArm"), "arm_r": ("chestplate", "rightArm"),
           "leggings": ("leggings", "body"), "cuisses_l": ("leggings", "leftLeg"), "cuisses_r": ("leggings", "rightLeg"),
           "boots": ("boots", "body"), "boot_l": ("boots", "leftLeg"), "boot_r": ("boots", "rightLeg"), "display_wearer": None}
CAPE = {"root": None, "torso": ("chestplate", "body"), "helmet": ("helmet", "head"), "hood": ("helmet", "head"),
        "left_pauldron": ("chestplate", "leftArm"), "right_pauldron": ("chestplate", "rightArm"),
        "belt": ("leggings", "body"), "skirt": ("leggings", "body"), "hips": ("leggings", "body"),
        "left_leg": ("leggings", "leftLeg"), "right_leg": ("leggings", "rightLeg"),
        "left_boot": ("boots", "leftLeg"), "right_boot": ("boots", "rightLeg"),
        "left_sabatons": ("boots", "leftLeg"), "right_sabatons": ("boots", "rightLeg")}
CAPE_BONES = ("cape", "fringe", "hem", "train", "leaf", "mantle", "tabard", "soulfire", "ember", "eye_pulse", "heart")
WING_BONES = ("elytron", "membrane", "dorsal")
def cape_set(file, glow=False):
    return dict(file=file, flip=True, assign=CAPE, keep_anim=lambda n: any(k in n for k in CAPE_BONES),
                clips=dict(idle=("cape_idle", "soulfire_idle"), move="running"), glow=glow)
CARAPAX_COLOURS = {"original": ("", "carapex_original"), "cloverwing": ("Cloverwing ", None), "duneglass": ("Duneglass ", None),
                   "sunband": ("Sunband ", None), "moonwing": ("Moonwing ", None), "emberback": ("Emberback ", None), "mossback": ("Mossback ", None)}
CARAPEX_PAL = dict(o=(18, 20, 28), d=(29, 38, 51), m=(40, 82, 97), l=(86, 140, 150), c=(160, 200, 190), r=(220, 230, 210))
for col, (prefix, _) in CARAPAX_COLOURS.items():
    SETS[f"carapax_{col}"] = dict(
        name=f"{prefix}Carapax", tier=1, family="carapax", texture=f"carapex_{col}",
        bb=dict(file=f"carapax/{col}.bbmodel", assign=CARAPAX, keep_anim=lambda n: any(k in n for k in WING_BONES),
                clips=dict(idle=("folded",), air="flutter"), share="carapax"),
        material=dict(id=f"carapex_scute_{col}", name=f"{prefix}Carapex Scute"), palette=CARAPEX_PAL)
SETS["gloom_moth"] = dict(name="Gloom Moth", tier=1, family="gloom_moth", texture="gloom_moth_armour",
    titles={"helmet": "Hood", "chestplate": "Mantle"},
    bb=dict(file="gloom_moth/gloom_moth.bbmodel", assign=BRIAR),
    material=dict(id="gloomwing_membrane", name="Gloomwing Membrane"),
    palette=dict(o=(20, 18, 30), d=(44, 38, 66), m=(78, 66, 110), l=(130, 118, 170), c=(150, 220, 230), r=(230, 240, 250)))
for coat, nm in (("silver", "Silver"), ("snow_white", "Snow White"), ("copperwood", "Copperwood")):
    SETS[f"frost_lynx_{coat}"] = dict(name=f"{nm} Frost Lynx", tier=3, family="frost_lynx", texture=f"frost_lynx_{coat}",
        bb=dict(file=f"frost_lynx/{coat}.bbmodel", assign=BRIAR),
        material=dict(id="fur" if coat == "silver" else f"fur_{coat}", name=None, existing=True),
        palette=dict(o=(30, 30, 36), d=(90, 90, 100), m=(160, 160, 170), l=(210, 210, 215), c=(120, 170, 210), r=(240, 240, 245)))
SETS["pilgrim"] = dict(name="Pilgrim", tier=1, family="pilgrim", texture="pilgrim_armour",
    bb=dict(file="pilgrim/pilgrim.bbmodel", assign=BRIAR),
    material=dict(id="pilgrim_weave", name="Pilgrim Weave",
                  recipe=dict(ingredients=[("minecraft:leather", 1), ("minecraft:iron_ingot", 1), ("tag:minecraft:wool", 1)], count=1)),
    palette=dict(o=(40, 30, 22), d=(90, 66, 44), m=(140, 106, 70), l=(190, 160, 110), c=(120, 120, 128), r=(220, 210, 180)))
SETS["briarward"] = dict(name="Briarward", tier=1, family="briarward", texture="briarward_armour",
    bb=dict(file="briarward/briarward.bbmodel", assign=BRIAR),
    material=dict(id="briar_plate", name="Briar Plate",
                  recipe=dict(ingredients=[("minecraft:iron_ingot", 1), ("minecraft:leather", 1), ("minecraft:vine", 1)], count=1)),
    palette=dict(o=(24, 30, 18), d=(48, 66, 34), m=(76, 102, 52), l=(120, 150, 80), c=(150, 60, 60), r=(200, 210, 170)))
SETS["grave_sentinel"] = dict(name="Grave Sentinel", tier=4, family="grave_sentinel", texture="grave_sentinel",
    bb=cape_set("grave_sentinel/grave_sentinel.bbmodel", glow=True),
    material=dict(id="guardian_plate", name="Guardian Plate", repair="minecraft:diamond",
                  recipe=dict(ingredients=[("minecraft:echo_shard", 1), ("minecraft:diamond", 4), ("minecraft:iron_ingot", 4)], count=8)),
    palette=dict(o=(16, 18, 24), d=(40, 46, 58), m=(76, 86, 104), l=(130, 140, 160), c=(80, 220, 230), r=(200, 250, 255)))
SETS["sunforged_paladin"] = dict(name="Sunforged Paladin", tier=4, family="sunforged_paladin", texture="sunforged_paladin",
    bb=cape_set("sunforged/sunforged.bbmodel"),
    material=dict(id="sunforged_plate", name="Sunforged Plate", repair="minecraft:gold_ingot",
                  recipe=dict(ingredients=[("minecraft:netherite_scrap", 1), ("minecraft:gold_ingot", 4), ("minecraft:blaze_rod", 2)], count=8)),
    palette=dict(o=(50, 30, 10), d=(120, 80, 20), m=(200, 150, 40), l=(240, 210, 100), c=(200, 60, 40), r=(255, 245, 200)))
SETS["thorn_druid"] = dict(name="Thorn Druid", tier=4, family="thorn_druid", texture="thorn_druid",
    titles={"helmet": "Hood"},
    bb=cape_set("thorn_druid/thorn_druid.bbmodel"),
    material=dict(id="thornweave", name="Thornweave", repair="minecraft:leather",
                  recipe=dict(ingredients=[("thewilds:oni_heart", 1), ("minecraft:leather", 8)], count=24)),
    palette=dict(o=(20, 30, 16), d=(44, 70, 34), m=(80, 120, 50), l=(150, 190, 90), c=(220, 120, 160), r=(230, 240, 200)))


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

# ---- 0.0.35: the five briarforge sets (Codex's whole-body models, Director "up to you" 2 Dec 2026; docs/PROPOSALS_v0.0.35.md)
SETS["ossuary"] = dict(name="Ossuary", tier=2, family="ossuary", texture="ossuary_atlas",   # Codex's rebuilt pieces (2 Dec 2026) and opaque atlas
    material=dict(id="ossuary_plate", name="Ossuary Plate",
                  recipe=dict(ingredients=[("minecraft:bone_block", 1), ("minecraft:soul_sand", 1), ("minecraft:nether_wart", 1)], count=2)),
    palette=dict(o=(40, 34, 28), d=(110, 100, 86), m=(190, 180, 160), l=(230, 224, 205), c=(90, 60, 120), r=(245, 240, 225)))
SETS["sunward"] = dict(name="Sunward", tier=2, family="sunward", texture="sunward_atlas",   # Codex's rebuilt pieces (2 Dec 2026) and opaque atlas
    material=dict(id="sunward_weave", name="Sunward Weave",
                  recipe=dict(ingredients=[("minecraft:gold_ingot", 1), ("minecraft:honeycomb", 1), ("minecraft:sunflower", 1)], count=2)),
    palette=dict(o=(60, 40, 10), d=(150, 100, 30), m=(220, 170, 50), l=(250, 220, 110), c=(240, 140, 40), r=(255, 245, 200)))
SETS["moonbough"] = dict(name="Moonbough", tier=1, family="moonbough", texture="moonbough_atlas",   # Codex's rebuilt pieces (2 Dec 2026) and opaque atlas
    material=dict(id="moonbough_bark", name="Moonbough Bark",
                  recipe=dict(ingredients=[("minecraft:stripped_birch_log", 2), ("minecraft:amethyst_shard", 1)], count=4)),
    palette=dict(o=(30, 28, 44), d=(70, 66, 100), m=(150, 146, 180), l=(215, 212, 230), c=(170, 110, 220), r=(240, 240, 250)))
SETS["frostglass"] = dict(name="Frostglass", tier=2, family="frostglass", texture="frostglass_atlas",   # Codex's rebuilt pieces (2 Dec 2026) and opaque atlas
    material=dict(id="frostglass_shard", name="Frostglass Shard",
                  recipe=dict(ingredients=[("minecraft:packed_ice", 2), ("minecraft:iron_ingot", 1)], count=2)),
    palette=dict(o=(24, 40, 60), d=(60, 100, 140), m=(130, 180, 220), l=(200, 230, 250), c=(150, 220, 255), r=(240, 250, 255)))
SETS["stormbell"] = dict(name="Stormbell", tier=3, family="stormbell", texture="stormbell_atlas",   # Codex's rebuilt pieces (2 Dec 2026) and opaque atlas
    anim=dict(file="stormbell/stormbell.animation.json", slot="helmet", particles={"stormbell_spark": "stormbell/stormbell_spark.particle.json"}),
    material=dict(id="stormbell_plate", name="Stormbell Plate",
                  recipe=dict(ingredients=[("minecraft:copper_ingot", 3), ("minecraft:lightning_rod", 1)], count=2)),
    palette=dict(o=(50, 26, 16), d=(120, 66, 40), m=(190, 110, 70), l=(230, 170, 120), c=(90, 190, 170), r=(250, 230, 200)))


def icon(mask, pal, path):
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(mask):
        for x, ch in enumerate(row[:16]):
            if ch in pal: im.putpixel((x, y), (*pal[ch], 255))
    im.save(path)


wj = write_json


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


def bb_geometry(key, s):
    """Pieces from a whole-body .bbmodel: writes textures, geometry and animations; returns
    ({slot: (geometry id, glow geometry id or None)}, cape info or None)."""
    bb = s["bb"]; share = bb.get("share", key)
    tex = [f"{RP}/textures/models/armour/{key}.png", f"{RP}/textures/models/armour/{key}_glow.png" if s.get("bb", {}).get("glow") else None]
    geos, anims, _ = slot_geometries(f"{ROOT}/assets/armour/{bb['file']}", f"geometry.wilds.{share}", tex, bb["assign"],
                                     flip=bb.get("flip", False), keep_anim=bb.get("keep_anim"), scratch=os.path.join(ROOT, "tools", "__scratch__"))
    out = {}
    for slot, layers in geos.items():
        out[slot] = (f"geometry.wilds.{share}_{slot}", f"geometry.wilds.{share}_{slot}_layer1" if len(layers) > 1 and layers[1] else None)
        if (share, slot) not in WRITTEN:                           # a shared geometry (Carapax colours) is written once
            WRITTEN.add((share, slot))
            wj(f"{RP}/models/entity/attachables/{share}_{slot}.geo.json", layers[0])
            if out[slot][1]: wj(f"{RP}/models/entity/attachables/{share}_{slot}_glow.geo.json", layers[1])
    if not anims: return out, None
    clips = bb.get("clips", {})
    per = {}
    for slot, layers in geos.items():
        names = {b["name"] for b in layers[0]["minecraft:geometry"][0]["bones"]}
        mine = {}
        for k, a in anims.items():
            bs = {n: ch for n, ch in a["bones"].items() if n in names}
            if bs: mine[k] = f"animation.wilds_armour.{share}.{slot}.{k}"; ANIMS[mine[k]] = {**a, "bones": bs}
        if mine:
            per[slot] = mine
            idle = next((c for c in clips.get("idle", ()) if c in mine), None)
            states = {"still": {"animations": [f"c_{idle}"] if idle else [], "transitions": []}}
            if clips.get("move") in mine:
                states["still"]["transitions"].append({"moving": "q.modified_move_speed > 0.3"})
                states["moving"] = {"animations": [f"c_{clips['move']}"] + ([f"c_{idle}"] if idle else []), "blend_transition": 0.3, "transitions": [{"still": "q.modified_move_speed <= 0.3"}]}
            if clips.get("air") in mine:
                states["still"]["transitions"].append({"air": "!q.is_on_ground && q.vertical_speed < -0.1"})
                states["air"] = {"animations": [f"c_{clips['air']}"], "blend_transition": 0.3, "transitions": [{"still": "q.is_on_ground"}]}
            ACS[f"controller.animation.wilds_armour.{share}_{slot}"] = {"initial_state": "still", "states": states}
    return out, {"anims": per, "ac": share}


ANIMS, ACS, WRITTEN = {}, {}, set()


def build(key, s):
    t = TIERS[s["tier"]]; mat = s["material"]; mid = f"thewilds:{mat['id']}"
    lang, atlas = {}, {}
    src = f"{ROOT}/assets/armour/{key}"
    icon_dir = f"{RP}/textures/items/wilds/armour"; os.makedirs(icon_dir, exist_ok=True)
    os.makedirs(f"{RP}/textures/models/armour", exist_ok=True)
    if not s.get("bb"): shutil.copy(f"{src}/{s['texture']}.png", f"{RP}/textures/models/armour/{key}.png")

    def place_icon(name, mask):
        own = f"{src}/icons/{name}.png"
        if os.path.exists(own): shutil.copy(own, f"{icon_dir}/{name}.png")
        else: icon(mask, s["palette"], f"{icon_dir}/{name}.png")
        atlas[f"wilds_{name}"] = {"textures": f"textures/items/wilds/armour/{name}"}

    # material (an existing item, e.g. Frost Lynx fur, is only referenced)
    if not mat.get("existing"):
        place_icon(mat["id"], ICON["material"])
        wj(f"{BP}/items/armour/{mat['id']}.json", {"format_version": FMT, "minecraft:item": {
            "description": {"identifier": mid, "menu_category": {"category": "items"}},
            "components": {"minecraft:icon": f"wilds_{mat['id']}", "minecraft:display_name": {"value": f"item.{mid}.name"}, "minecraft:max_stack_size": 64}}})
        lang[f"item.{mid}.name"] = mat["name"]
    r = mat.get("recipe")
    ing = lambda i, n: {"tag": i[4:], "count": n} if i.startswith("tag:") else {"item": i, "count": n}
    if r: wj(f"{BP}/recipes/armour/{mat['id']}.json", {"format_version": FMT, "minecraft:recipe_shapeless": {
        "description": {"identifier": mid}, "tags": ["crafting_table"],
        "ingredients": [ing(i, n) for i, n in r["ingredients"]],
        "unlock": [{"item": next(i for i, _ in r["ingredients"] if not i.startswith("tag:"))}], "result": {"item": mid, "count": r["count"]}}})
    repair = mat.get("repair", mid)
    fam = s.get("family", key)
    geos, cape = {}, None
    if s.get("bb"):
        geos, cape = bb_geometry(key, s)

    for i, slot in enumerate(SLOTS):
        iid = f"thewilds:{key}_{slot}"; name = f"{key}_{slot}"
        place_icon(name, ICON[slot])
        wj(f"{BP}/items/armour/{name}.json", {"format_version": FMT, "minecraft:item": {
            "description": {"identifier": iid, "menu_category": {"category": "equipment", "group": f"minecraft:item.{slot}"}},
            "components": {
                "minecraft:icon": f"wilds_{name}", "minecraft:display_name": {"value": f"item.{iid}.name"},
                "minecraft:max_stack_size": 1,
                "minecraft:wearable": {"slot": WEAR[slot], "protection": t["prot"][i]},
                "minecraft:durability": {"max_durability": t["dur"][i]},
                "minecraft:enchantable": {"slot": ENCH[slot], "value": t["ench"]},
                "minecraft:repairable": {"repair_items": [{"items": [repair], "repair_amount": "context.other->query.remaining_durability + 0.25 * context.other->query.max_durability"}]},
                "minecraft:tags": {"tags": ["minecraft:is_armor", "thewilds:armour", f"thewilds:armour_{key}", f"thewilds:armour_family_{fam}"]}}}})
        lang[f"item.{iid}.name"] = f"{s['name']} {s.get('titles', {}).get(slot, TITLE[slot])}"
        wj(f"{BP}/recipes/armour/{name}.json", {"format_version": FMT, "minecraft:recipe_shaped": {
            "description": {"identifier": iid}, "tags": ["crafting_table"], "pattern": PATTERN[slot],
            "key": {"M": {"item": mid}}, "unlock": [{"item": mid}], "result": {"item": iid, "count": 1}}})
        if slot in geos: gid, glow = geos[slot]
        else:
            gid, glow = f"geometry.wilds.{name}", None
            wj(f"{RP}/models/entity/attachables/{name}.geo.json", geometry(f"{src}/{name}.geo.json", gid))
        desc = {"identifier": iid, "materials": {"default": "armor", "enchanted": "armor_enchanted"},
                "textures": {"default": f"textures/models/armour/{key}", "enchanted": "textures/misc/enchanted_item_glint"},
                "geometry": {"default": gid}, "scripts": {"parent_setup": HIDE[slot]},
                "render_controllers": ["controller.render.armor"]}
        if glow:                                                   # a glow layer (Grave Sentinel's soul fire)
            desc["materials"]["glow"] = "entity_emissive_alpha"; desc["textures"]["glow"] = f"textures/models/armour/{key}_glow"
            desc["geometry"]["glow"] = glow; desc["render_controllers"].append("controller.render.wilds_armour_glow")
        an = s.get("anim")
        if an and an["slot"] == slot:                               # a looping effect on one piece (Stormbell's helmet arc)
            src_a = json.load(open(f"{ROOT}/assets/armour/{an['file']}"))["animations"]
            desc["animations"], desc["scripts"]["animate"] = {}, []
            for aid, a in src_a.items():
                short = aid.rsplit(".", 1)[-1]; nid = f"animation.wilds_armour.{key}.{short}"
                ANIMS[nid] = {**a, "bones": {(BONE_MAP.get(b) or f"wilds_{b}"): v for b, v in a.get("bones", {}).items()}}
                desc["animations"][short] = nid; desc["scripts"]["animate"].append(short)
            desc["particle_effects"] = {}
            for alias, pf in an.get("particles", {}).items():
                pj = json.load(open(f"{ROOT}/assets/armour/{pf}")); pid = f"thewilds:{alias}"
                pj["particle_effect"]["description"]["identifier"] = pid
                tex_src = f"{ROOT}/assets/armour/{os.path.dirname(pf)}/{alias}.png"
                if os.path.exists(tex_src):
                    os.makedirs(f"{RP}/textures/particle/wilds", exist_ok=True); shutil.copy(tex_src, f"{RP}/textures/particle/wilds/{alias}.png")
                    pj["particle_effect"]["description"].setdefault("basic_render_parameters", {})["texture"] = f"textures/particle/wilds/{alias}"
                wj(f"{RP}/particles/{alias}.particle.json", pj); desc["particle_effects"][alias] = pid
        if cape and cape["anims"].get(slot):                       # capes and wings move (only their own bones)
            desc["animations"] = {**{f"c_{k}": v for k, v in cape["anims"][slot].items()}, "ctrl": f"controller.animation.wilds_armour.{cape['ac']}_{slot}"}
            desc["scripts"]["animate"] = ["ctrl"]
        wj(f"{RP}/attachables/{name}.json", {"format_version": "1.10.0", "minecraft:attachable": {"description": desc}})
    return lang, atlas


if __name__ == "__main__":
    os.makedirs(os.path.join(ROOT, "tools", "__scratch__"), exist_ok=True)
    all_lang, all_atlas = {}, {}
    for k, s in SETS.items():
        l, a = build(k, s); all_lang.update(l); all_atlas.update(a)
    merge_lang(all_lang); merge_atlas("item", all_atlas)
    wj(f"{RP}/animations/wilds_armour.animation.json", {"format_version": "1.8.0", "animations": dict(sorted(ANIMS.items()))})
    wj(f"{RP}/animation_controllers/wilds_armour.ac.json", {"format_version": "1.10.0", "animation_controllers": dict(sorted(ACS.items()))})
    rcp = f"{RP}/render_controllers/wilds.rc.json"; rc = json.load(open(rcp))
    rc["render_controllers"]["controller.render.wilds_armour_glow"] = {"geometry": "Geometry.glow", "materials": [{"*": "Material.glow"}], "textures": ["Texture.glow"]}
    wj(rcp, rc)
    shutil.rmtree(os.path.join(ROOT, "tools", "__scratch__"), ignore_errors=True)
    print(f"built {len(SETS)} set(s): {', '.join(SETS)}; {len(all_lang)} names, {len(all_atlas)} icons")
