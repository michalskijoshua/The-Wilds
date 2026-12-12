"""Builds The Wilds' creature weapons (0.0.35, docs/PROPOSALS_v0.0.35.md; Director "up to you", 2 Dec 2026).

For each weapon in WEAPONS:  assets/weapons/<key>.bbmodel (Codex's Bedrock attachable model: grip at the hand, bound with
q.item_slot_to_bone_name)  ->
  BP items/weapons/<key>.json, recipes/weapons/<key>*.json
  RP attachables/weapons/<key>.json, models/entity/attachables/weapons/<key>.geo.json, textures/models/weapons/<key>.png,
     textures/items/wilds/weapons/<key>.png (Codex's icon from assets/weapons/icons/<key>.png if present, else an interim
     32x32 icon rendered from the model's side), item_texture.json, en_US.lang
Damage: Bedrock adds the bare-hand 1 to "minecraft:damage", so the value written is the total minus 1.
Specialties live in scripts/weapons.js (they read the tag thewilds:weapon_<key>). Idempotent.
Usage: python3 tools/weapon_build.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from wilds_common import ROOT, RP, BP, write_json, merge_lang, merge_atlas
from bbmodel_convert import convert
from PIL import Image

FMT = "1.21.90"
SCUTES = ["original", "cloverwing", "duneglass", "sunband", "moonwing", "emberback", "mossback"]
FURS = ["fur", "fur_snow_white", "fur_copperwood"]
I = lambda i: {"item": i}
STICK = I("minecraft:stick")
# kind: sword | axe | pickaxe | bow | staff | sickle | heavy
WEAPONS = {
    "carapex_saber": dict(name="Carapex Saber", kind="sword", dmg=7, dur=350, repair=[f"thewilds:carapex_scute_{c}" for c in SCUTES],
        recipes=[dict(pattern=["S", "S", "I"], key={"S": I(f"thewilds:carapex_scute_{c}"), "I": I("minecraft:iron_ingot")}, suffix=c) for c in SCUTES]),
    "crag_cleaver": dict(name="Crag Cleaver", kind="axe", dmg=7, dur=400, repair=["minecraft:iron_ingot"],
        recipes=[dict(pattern=["ID", "I/", " /"], key={"I": I("minecraft:iron_ingot"), "D": I("minecraft:cobbled_deepslate"), "/": STICK})]),
    "gloomlantern_staff": dict(name="Gloomlantern Staff", kind="staff", dmg=3, dur=250, repair=["thewilds:gloomwing_membrane"],
        recipes=[dict(pattern=["MLM", " / ", " / "], key={"M": I("thewilds:gloomwing_membrane"), "L": I("minecraft:lantern"), "/": STICK})]),
    "hoarfrost_axe": dict(name="Hoarfrost Axe", kind="axe", dmg=6, dur=375, repair=["minecraft:iron_ingot"],
        recipes=[dict(pattern=["II ", "F/P", " / "], key={"I": I("minecraft:iron_ingot"), "F": I(f"thewilds:{f}"), "P": I("minecraft:packed_ice"), "/": STICK}, suffix=f) for f in FURS]),
    "mandible_war_pick": dict(name="Mandible War Pick", kind="pickaxe", dmg=5, dur=300, repair=[f"thewilds:carapex_scute_{c}" for c in SCUTES],
        recipes=[dict(pattern=["SSS", " / ", " / "], key={"S": I(f"thewilds:carapex_scute_{c}"), "/": STICK}, suffix=c) for c in SCUTES]),
    "mooneye_recurve": dict(name="Mooneye Recurve", kind="bow", dmg=1, dur=384, repair=["thewilds:gloomwing_membrane"],
        recipes=[dict(pattern=[" /M", "/ A", " /M"], key={"M": I("thewilds:gloomwing_membrane"), "A": I("minecraft:amethyst_shard"), "/": STICK})]),
    "petaljaw_morning_star": dict(name="Petaljaw Morning Star", kind="heavy", dmg=8, dur=400, repair=["minecraft:iron_ingot"],
        recipes=[dict(pattern=[" PB", " L ", " L "], key={"P": I("minecraft:pink_petals"), "B": I("minecraft:iron_block"), "L": I("minecraft:cherry_log")})]),
    "ridgeback_maul": dict(name="Ridgeback Maul", kind="heavy", dmg=9, dur=450, repair=["minecraft:iron_ingot"],
        recipes=[dict(pattern=["BHB", " / ", " / "], key={"B": I("minecraft:iron_block"), "H": I("thewilds:tuskbeast_hide"), "/": STICK})]),
    "thornvine_sickle": dict(name="Thornvine Sickle", kind="sickle", dmg=5, dur=250, repair=["thewilds:briar_plate"],
        recipes=[dict(pattern=["BI", "/ "], key={"B": I("thewilds:briar_plate"), "I": I("minecraft:iron_ingot"), "/": STICK})]),
}
ENCH = {"sword": ("sword", 14), "axe": ("axe", 14), "pickaxe": ("pickaxe", 14), "bow": ("bow", 1), "heavy": ("sword", 10), "sickle": ("hoe", 10)}
TAGS = {"sword": ["minecraft:is_sword"], "heavy": ["minecraft:is_sword"], "axe": ["minecraft:is_axe", "minecraft:is_tool", "minecraft:iron_tier"],
        "pickaxe": ["minecraft:is_pickaxe", "minecraft:is_tool", "minecraft:iron_tier"], "sickle": ["minecraft:is_hoe", "minecraft:is_tool"], "bow": [], "staff": []}
DIG = {"axe": [("q.any_tag('wood', 'log', 'pumpkin', 'plant')", 6)],
       "pickaxe": [("q.any_tag('stone', 'metal', 'iron_pick_diggable', 'minecraft:is_pickaxe_item_destructible')", 6)],
       "sickle": [("q.any_tag('plant', 'grass', 'crop', 'leaves', 'minecraft:is_hoe_item_destructible')", 12)]}
CATEGORY = {"sword": "minecraft:itemGroup.name.sword", "heavy": "minecraft:itemGroup.name.sword", "axe": "minecraft:itemGroup.name.axe",
            "pickaxe": "minecraft:itemGroup.name.pickaxe", "sickle": "minecraft:itemGroup.name.hoe", "bow": None, "staff": None}
SCRATCH = os.path.join(ROOT, "tools", "__scratch__")


def wj(path, data):
    txt = json.dumps(data, indent=2) + "\n"
    if os.path.exists(path) and open(path).read() == txt: return
    write_json(path, data)


def render_icon(bb, tex_png, out):
    """Interim 32x32 icon: the model seen from the side (cube extents, each cube in the average colour of its north face),
    turned 45 degrees like vanilla tools. Replaced by Codex's assets/weapons/icons/<key>.png when it exists."""
    m = json.load(open(bb)); tex = Image.open(tex_png).convert("RGBA"); W, H = m["resolution"]["width"], m["resolution"]["height"]
    sx, sy = tex.width / W, tex.height / H
    els = [e for e in m["elements"] if "from" in e]
    xs = [v for e in els for v in (e["from"][0], e["to"][0])]; ys = [v for e in els for v in (e["from"][1], e["to"][1])]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys); span = max(x1 - x0, y1 - y0) or 1
    S = 96; img = Image.new("RGBA", (S, S), (0, 0, 0, 0)); px = img.load()
    k = (S - 8) / span; ox = (S - (x1 - x0) * k) / 2; oy = (S - (y1 - y0) * k) / 2
    for e in sorted(els, key=lambda e: -min(e["from"][2], e["to"][2])):      # far cubes first
        face = e["faces"].get("north") or next(iter(e["faces"].values()))
        u = face.get("uv", [0, 0, 1, 1]); box = (int(min(u[0], u[2]) * sx), int(min(u[1], u[3]) * sy), max(int(max(u[0], u[2]) * sx), int(min(u[0], u[2]) * sx) + 1), max(int(max(u[1], u[3]) * sy), int(min(u[1], u[3]) * sy) + 1))
        reg = tex.crop(box); data = [p for p in (reg.get_flattened_data() if hasattr(reg, 'get_flattened_data') else reg.getdata()) if p[3] > 0]
        if not data: continue
        col = tuple(sum(p[i] for p in data) // len(data) for i in range(3)) + (255,)
        a, b = int(ox + (e["from"][0] - x0) * k), int(ox + (e["to"][0] - x0) * k)
        c, d = int(S - (oy + (e["to"][1] - y0) * k)), int(S - (oy + (e["from"][1] - y0) * k))
        for x in range(max(0, min(a, b)), min(S, max(a, b) + 1)):
            for y in range(max(0, min(c, d)), min(S, max(c, d) + 1)): px[x, y] = col
    img = img.rotate(-45, resample=Image.NEAREST, expand=False).resize((32, 32), Image.NEAREST)
    # a dark outline so it reads on any slot
    out_img = Image.new("RGBA", (32, 32), (0, 0, 0, 0)); p, q = img.load(), out_img.load()
    for x in range(32):
        for y in range(32):
            if p[x, y][3]: q[x, y] = p[x, y]
            elif any(0 <= x + dx < 32 and 0 <= y + dy < 32 and p[x + dx, y + dy][3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))): q[x, y] = (20, 16, 24, 255)
    out_img.save(out)


def build():
    os.makedirs(SCRATCH, exist_ok=True)
    lang, atlas, anims = {}, {}, {}
    anims["animation.wilds_weapon.first_person"] = {"loop": True, "bones": {"grip": {"scale": 0.6, "position": [1, -2, -1]}}}
    for key, w in WEAPONS.items():
        iid = f"thewilds:{key}"; bb = os.path.join(ROOT, "assets", "weapons", f"{key}.bbmodel")
        tex = os.path.join(RP, "textures", "models", "weapons", f"{key}.png"); os.makedirs(os.path.dirname(tex), exist_ok=True)
        tmp = os.path.join(SCRATCH, f"{key}.png")
        geo, a = convert(bb, f"geometry.wilds.weapon.{key}", f"animation.wilds_weapon.{key}", tmp)
        if not os.path.exists(tex) or open(tex, "rb").read() != open(tmp, "rb").read(): os.replace(tmp, tex)
        geo["format_version"] = "1.16.0"
        for b in geo["minecraft:geometry"][0]["bones"]:
            if "parent" not in b: b["binding"] = "q.item_slot_to_bone_name(context.item_slot)"
        wj(os.path.join(RP, "models", "entity", "attachables", "weapons", f"{key}.geo.json"), geo)
        clips = {}
        for name, an in a.items():
            short = name.rsplit(".", 1)[-1]; nid = f"animation.wilds_weapon.{key}.{short}"; anims[nid] = an; clips[short] = nid
        # icon
        icon = os.path.join(RP, "textures", "items", "wilds", "weapons", f"{key}.png"); os.makedirs(os.path.dirname(icon), exist_ok=True)
        own = os.path.join(ROOT, "assets", "weapons", "icons", f"{key}.png")
        if os.path.exists(own): data = open(own, "rb").read(); (not os.path.exists(icon) or open(icon, "rb").read() != data) and open(icon, "wb").write(data)
        else:
            render_icon(bb, tex, tmp)
            if not os.path.exists(icon) or open(icon, "rb").read() != open(tmp, "rb").read(): os.replace(tmp, icon)
            elif os.path.exists(tmp): os.remove(tmp)
        atlas[f"wilds_{key}"] = {"textures": f"textures/items/wilds/weapons/{key}"}
        # item
        kind = w["kind"]
        comps = {"minecraft:icon": f"wilds_{key}", "minecraft:display_name": {"value": f"item.{iid}.name"}, "minecraft:max_stack_size": 1,
                 "minecraft:hand_equipped": True,
                 # TW36-14: the game takes no wear itself; scripts/weapons.js is the one durability rule
                 "minecraft:durability": {"max_durability": w["dur"], "damage_chance": {"min": 0, "max": 0}},
                 "minecraft:repairable": {"repair_items": [{"items": w["repair"], "repair_amount": "context.other->query.remaining_durability + 0.25 * context.other->query.max_durability"}]},
                 "minecraft:tags": {"tags": TAGS[kind] + ["thewilds:weapon", f"thewilds:weapon_{key}"]}}
        if kind != "bow": comps["minecraft:damage"] = w["dmg"] - 1
        if kind in ENCH: comps["minecraft:enchantable"] = {"slot": ENCH[kind][0], "value": ENCH[kind][1]}
        if kind in DIG: comps["minecraft:digger"] = {"use_efficiency": True, "destroy_speeds": [{"block": {"tags": t}, "speed": sp} for t, sp in DIG[kind]]}
        if kind in ("sword", "heavy"): comps["minecraft:can_destroy_in_creative"] = False
        if kind == "staff": comps["minecraft:allow_off_hand"] = {"value": True}                   # TW36-10
        if kind == "bow":
            comps["minecraft:use_modifiers"] = {"use_duration": 3600, "movement_modifier": 0.35}
            comps["minecraft:use_animation"] = "bow"
            comps["minecraft:shooter"] = {"ammunition": [{"item": "minecraft:arrow", "use_offhand": True, "search_inventory": True, "use_in_creative": True}],
                                          "max_draw_duration": 1.0, "scale_power_by_draw_duration": True, "charge_on_draw": False}
        cat = {"category": "equipment"}
        if CATEGORY[kind]: cat["group"] = CATEGORY[kind]
        wj(os.path.join(BP, "items", "weapons", f"{key}.json"), {"format_version": FMT, "minecraft:item": {"description": {"identifier": iid, "menu_category": cat}, "components": comps}})
        lang[f"item.{iid}.name"] = w["name"]
        for r in w["recipes"]:
            rid = f"{iid}_{r['suffix']}" if r.get("suffix") else iid
            wj(os.path.join(BP, "recipes", "weapons", f"{rid.split(':')[1]}.json"), {"format_version": FMT, "minecraft:recipe_shaped": {
                "description": {"identifier": rid}, "tags": ["crafting_table"], "pattern": r["pattern"], "key": r["key"],
                "unlock": [next(iter(r["key"].values()))], "result": {"item": iid, "count": 1}}})
        # attachable: Codex's model in the hand; smaller in first person; its own idle and draw clips
        desc = {"identifier": iid, "materials": {"default": "entity_alphatest", "enchanted": "entity_alphatest_glint"},
                "textures": {"default": f"textures/models/weapons/{key}", "enchanted": "textures/misc/enchanted_item_glint"},
                "geometry": {"default": f"geometry.wilds.weapon.{key}"}, "render_controllers": ["controller.render.item_default"],
                "animations": {"first": "animation.wilds_weapon.first_person"}, "scripts": {"animate": [{"first": "c.is_first_person"}]}}
        for short, nid in clips.items():
            if short in ("lantern_idle", "idle_sway"): desc["animations"][short] = nid; desc["scripts"]["animate"].append(short)
            if short == "draw": desc["animations"]["draw"] = nid; desc["scripts"]["animate"].append({"draw": "q.main_hand_item_use_duration > 0.0"})
        wj(os.path.join(RP, "attachables", "weapons", f"{key}.json"), {"format_version": "1.10.0", "minecraft:attachable": {"description": desc}})
    wj(os.path.join(RP, "animations", "wilds_weapons.animation.json"), {"format_version": "1.8.0", "animations": dict(sorted(anims.items()))})
    merge_lang(lang); merge_atlas("item", atlas)
    print(f"built {len(WEAPONS)} weapon(s): {', '.join(WEAPONS)}")


if __name__ == "__main__":
    build()
