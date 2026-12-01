"""Kindlesprite (0.0.25): converts the five Codex models and writes the client files, plus the interim bonded-lantern
block and icon art (replaced when Codex delivers the lantern models, see the Drive doc "THE WILDS v0.0.31 | Codex Asset Queue (consolidated)").
Usage: python3 tools/kindlesprite_build.py        (reads assets/kindlesprite/kindlesprite_<variant>.bbmodel)
Variant order (minecraft:variant / q.variant): 0 hearth, 1 autumn, 2 frost, 3 verdant, 4 umbral.
Each model has a base texture and a "details" texture (flames, motes, light streaks) drawn as an emissive layer.
"""
import json, os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from bbmodel_convert import convert_layers

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP = f"{ROOT}/TheWilds_RP"
VARIANTS = ["hearth", "autumn", "frost", "verdant", "umbral"]
A = lambda n: f"animation.wilds_kindlesprite.{n}"


def out(rel):
    p = os.path.join(RP, rel); os.makedirs(os.path.dirname(p), exist_ok=True); return p


def write(rel, data, indent=2):
    with open(out(rel), "w") as f: json.dump(data, f, indent=indent); f.write("\n")


anims = None
for v in VARIANTS:
    geos, an, _ = convert_layers(f"{ROOT}/assets/kindlesprite/kindlesprite_{v}.bbmodel", f"geometry.wilds_kindlesprite_{v}",
                                 "animation.wilds_kindlesprite",
                                 [out(f"textures/entity/kindlesprite/{v}.png"), out(f"textures/entity/kindlesprite/{v}_details.png")],
                                 bounds=(3, 3, 1))
    write(f"models/entity/kindlesprite_{v}.geo.json", geos[0])
    write(f"models/entity/kindlesprite_{v}_details.geo.json", geos[1])
    anims = anims or an                                         # identical clips on every variant (checked 29 Nov)

rename = {"death_-_lights_out": "death_lights_out"}
anims = {(A(rename.get(k.rsplit(".", 1)[1], k.rsplit(".", 1)[1]))): a for k, a in anims.items()}
anims[A("face_forward")] = {"loop": True, "bones": {"kindlesprite": {"rotation": [0, 180, 0]}}}   # Codex models face +Z
write("animations/kindlesprite.animation.json", {"format_version": "1.8.0", "animations": anims}, indent=1)
clips = ["idle_float", "float_bob", "drift_travel", "gather_light", "protective_aura_pulse", "friendly_greeting",
         "startled_retreat", "hurt", "death_lights_out"]
for c in clips: assert A(c) in anims, c

desc = {
    "identifier": "wilds:kindlesprite",
    "materials": {"default": "entity_alphatest", "glow": "entity_emissive_alpha"},
    "textures": {**{v: f"textures/entity/kindlesprite/{v}" for v in VARIANTS},
                 **{f"{v}_details": f"textures/entity/kindlesprite/{v}_details" for v in VARIANTS}},
    "geometry": {**{v: f"geometry.wilds_kindlesprite_{v}" for v in VARIANTS},
                 **{f"{v}_details": f"geometry.wilds_kindlesprite_{v}_layer1" for v in VARIANTS}},
    "animations": {"face_forward": A("face_forward"), "move": "controller.animation.wilds.kindlesprite.move",
                   "hurt_ac": "controller.animation.wilds.kindlesprite.hurt", **{c: A(c) for c in clips}},
    "scripts": {"animate": ["face_forward", "move", "hurt_ac"]},
    "render_controllers": ["controller.render.wilds.kindlesprite", "controller.render.wilds.kindlesprite_details"],
    "spawn_egg": {"base_color": "#5a3a22", "overlay_color": "#ffc54a"},
}
write("entity/kindlesprite.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": desc}})

rc_path = out("render_controllers/wilds.rc.json"); rc = json.load(open(rc_path))
rc["render_controllers"]["controller.render.wilds.kindlesprite"] = {
    "arrays": {"geometries": {"Array.g": [f"Geometry.{v}" for v in VARIANTS]}, "textures": {"Array.t": [f"Texture.{v}" for v in VARIANTS]}},
    "geometry": "Array.g[q.variant]", "materials": [{"*": "Material.default"}], "textures": ["Array.t[q.variant]"]}
rc["render_controllers"]["controller.render.wilds.kindlesprite_details"] = {
    "arrays": {"geometries": {"Array.g": [f"Geometry.{v}_details" for v in VARIANTS]},
               "textures": {"Array.t": [f"Texture.{v}_details" for v in VARIANTS]}},
    "geometry": "Array.g[q.variant]", "materials": [{"*": "Material.glow"}], "textures": ["Array.t[q.variant]"]}
write("render_controllers/wilds.rc.json", rc)

write("animation_controllers/kindlesprite.ac.json", {"format_version": "1.10.0", "animation_controllers": {
    "controller.animation.wilds.kindlesprite.move": {"initial_state": "idle", "states": {
        "idle": {"animations": ["idle_float", "float_bob"], "blend_transition": 0.3,
                 "transitions": [{"dead": "!q.is_alive"}, {"drift": "q.modified_move_speed > 0.1 || q.is_moving"}]},
        "drift": {"animations": ["drift_travel"], "blend_transition": 0.3,
                  "transitions": [{"dead": "!q.is_alive"}, {"idle": "!q.is_moving"}]},
        "dead": {"animations": ["death_lights_out"]}}},
    "controller.animation.wilds.kindlesprite.hurt": {"initial_state": "ok", "states": {
        "ok": {"transitions": [{"hurt": "q.hurt_time > 0 && q.is_alive"}]},
        "hurt": {"animations": ["hurt"], "transitions": [{"ok": "q.all_animations_finished"}]}}}}})

# ---- interim bonded lantern art (block + icons). Palettes from the PixelLab lantern prompts.
PAL = {  # frame, frame highlight, glass, flame, core
    "hearth": [(84, 50, 33), (165, 109, 57), (233, 138, 37), (255, 211, 77), (255, 242, 160)],
    "autumn": [(113, 58, 41), (173, 95, 54), (201, 91, 35), (255, 150, 43), (255, 214, 102)],
    "frost": [(41, 63, 80), (88, 124, 147), (53, 156, 207), (114, 230, 250), (220, 248, 255)],
    "verdant": [(65, 75, 26), (120, 140, 43), (148, 184, 44), (199, 237, 54), (242, 255, 134)],
    "umbral": [(46, 40, 57), (98, 87, 115), (75, 44, 105), (184, 76, 233), (243, 183, 255)],
}


def lantern_tex(v, lit):
    fr, hi, gl, fl, co = PAL[v]
    dark = tuple(int(c * 0.35) for c in gl)
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for x in range(16):                                         # side face: rows 0-8 body, 9-10 cap, 11-15 handle area
        for y in range(16):
            px = None
            if y >= 7:                                          # body (u 0-6, v 7-15 -> 6 wide x 9 tall mapped below)
                if x < 6:
                    edge = x in (0, 5) or y in (7, 15)
                    if edge: px = hi if (x == 0 or y == 7) else fr
                    else:
                        cx, cy = abs(x - 2.5), abs(y - 11)
                        if lit: px = co if cx < 1 and cy < 1.5 else fl if cx < 1.6 and cy < 2.5 else gl
                        else: px = dark if not (cx < 0.6 and cy < 0.6) else gl
            elif y >= 4 and x < 4: px = hi if y == 4 else fr       # cap
            elif y < 4 and x < 3: px = fr                          # handle
            if px: im.putpixel((x, y), (*px, 255))
    return im


GEO = {"format_version": "1.21.0", "minecraft:geometry": [{"description": {
    "identifier": "geometry.wilds_kindle_lantern", "texture_width": 16, "texture_height": 16},
    "bones": [{"name": "lantern", "pivot": [0, 0, 0], "cubes": [
        {"origin": [-3, 0, -3], "size": [6, 9, 6], "uv": {f: {"uv": [0, 7], "uv_size": [6, 9]} for f in ("north", "south", "east", "west")} |
         {"up": {"uv": [0, 7], "uv_size": [6, 6]}, "down": {"uv": [0, 7], "uv_size": [6, 6]}}},
        {"origin": [-2, 9, -2], "size": [4, 2, 4], "uv": {f: {"uv": [0, 4], "uv_size": [4, 2]} for f in ("north", "south", "east", "west")} |
         {"up": {"uv": [0, 4], "uv_size": [4, 4]}, "down": {"uv": [0, 4], "uv_size": [4, 4]}}},
        {"origin": [-1, 11, 0], "size": [3, 3, 0], "uv": {"north": {"uv": [0, 0], "uv_size": [3, 3]}, "south": {"uv": [0, 0], "uv_size": [3, 3]}}},
    ]}]}]}
write("models/blocks/kindle_lantern.geo.json", GEO)
hang = json.loads(json.dumps(GEO)); hang["minecraft:geometry"][0]["description"]["identifier"] = "geometry.wilds_kindle_lantern_hanging"
for c in hang["minecraft:geometry"][0]["bones"][0]["cubes"]: c["origin"][1] += 2        # hangs 2 px lower from the ceiling
write("models/blocks/kindle_lantern_hanging.geo.json", hang)

tt_path = out("textures/terrain_texture.json"); tt = json.load(open(tt_path))
it_path = out("textures/item_texture.json"); it = json.load(open(it_path))
for v in VARIANTS:
    for lit in (True, False):
        n = f"kindle_lantern_{v}_{'lit' if lit else 'empty'}"
        lantern_tex(v, lit).save(out(f"textures/blocks/wilds/{n}.png"))
        tt["texture_data"][f"wilds_{n}"] = {"textures": f"textures/blocks/wilds/{n}"}
        icon = Image.new("RGBA", (16, 16), (0, 0, 0, 0)); t = lantern_tex(v, lit)
        icon.paste(t.crop((0, 7, 6, 16)).resize((8, 12), Image.NEAREST), (4, 4))
        icon.paste(t.crop((0, 4, 4, 6)).resize((6, 2), Image.NEAREST), (5, 2))
        icon.paste(t.crop((0, 0, 3, 3)).resize((4, 2), Image.NEAREST), (6, 0))
        icon.save(out(f"textures/items/wilds/{n}.png"))
        it["texture_data"][f"wilds_{n}"] = {"textures": f"textures/items/wilds/{n}"}
write("textures/terrain_texture.json", tt); write("textures/item_texture.json", it)
print("kindlesprite client files written:", ", ".join(VARIANTS))

# ======================================================================= behaviour pack
BP = f"{ROOT}/TheWilds_BP"


def bwrite(rel, data):
    p = os.path.join(BP, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as f: json.dump(data, f, indent=2); f.write("\n")


NAMES = {"hearth": "Hearth", "autumn": "Autumn", "frost": "Frost", "verdant": "Verdant", "umbral": "Umbral"}
bt = lambda v: {"test": "has_biome_tag", "value": v}
# variant by biome at spawn (first match wins): Umbral in the Pale Garden, Frost in snow, Verdant in jungle/swamp,
# Autumn in birch and dark forest, Hearth everywhere else.
PICK = [("umbral", {"any_of": [bt("pale_garden")]}),
        ("frost", {"any_of": [bt("frozen"), bt("cold")]}),
        ("verdant", {"any_of": [bt("jungle"), bt("swamp"), bt("mangrove_swamp")]}),
        ("autumn", {"any_of": [bt("birch"), bt("roofed")]})]
seq = [{"add": {"component_groups": ["wilds:wild"]}}]
done = []
for v, f in PICK:
    cond = {"all_of": [f] + [{"none_of": d["any_of"]} for d in done]} if done else f
    seq.append({"filters": cond, "add": {"component_groups": [f"wilds:var_{v}"]}}); done.append(f)
seq.append({"filters": {"none_of": [x for d in done for x in d["any_of"]]}, "add": {"component_groups": ["wilds:var_hearth"]}})

groups = {f"wilds:var_{v}": {"minecraft:variant": {"value": i}} for i, v in enumerate(VARIANTS)}
groups["wilds:wild"] = {
    "minecraft:despawn": {"despawn_from_distance": {"min_distance": 48, "max_distance": 96}},
    "minecraft:type_family": {"family": ["wilds_kindlesprite", "wilds", "kindlesprite", "mob", "wild_kindlesprite"]}}
groups["wilds:bonded"] = {
    "minecraft:persistent": {},
    "minecraft:type_family": {"family": ["wilds_kindlesprite", "wilds", "kindlesprite", "mob", "bonded_kindlesprite"]}}
events = {"minecraft:entity_spawned": {"sequence": seq},
          "wilds:bond": {"remove": {"component_groups": ["wilds:wild"]}, "add": {"component_groups": ["wilds:bonded"]}},
          **{f"wilds:var_{v}": {"remove": {"component_groups": [f"wilds:var_{x}" for x in VARIANTS]},
                                "add": {"component_groups": [f"wilds:var_{v}"]}} for v in VARIANTS}}
bwrite("entities/kindlesprite.json", {"format_version": "1.21.90", "minecraft:entity": {
    "description": {"identifier": "wilds:kindlesprite", "is_spawnable": True, "is_summonable": True},
    "component_groups": groups, "events": events,
    "components": {
        "minecraft:type_family": {"family": ["wilds_kindlesprite", "wilds", "kindlesprite", "mob"]},
        "minecraft:health": {"value": 10, "max": 10},
        "minecraft:scale": {"value": 0.5},
        "minecraft:collision_box": {"width": 0.6, "height": 0.8},
        "minecraft:physics": {"has_gravity": False},
        "minecraft:pushable": {"is_pushable": True, "is_pushable_by_piston": True},
        "minecraft:can_fly": {}, "minecraft:flying_speed": {"value": 0.08},
        "minecraft:movement": {"value": 0.25}, "minecraft:movement.hover": {},
        "minecraft:navigation.hover": {"can_path_over_water": True, "can_sink": False, "can_pass_doors": True,
                                       "can_path_from_air": True, "avoid_water": True, "avoid_damage_blocks": True},
        "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}, {"cause": "fire", "deals_damage": "no"},
                                                 {"cause": "fire_tick", "deals_damage": "no"}, {"cause": "lava", "deals_damage": "no"}]},
        "minecraft:fire_immune": {},
        "minecraft:nameable": {}, "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0, "breathes_water": True},
        "minecraft:jump.static": {},
        "minecraft:behavior.float": {"priority": 0},
        "minecraft:behavior.random_hover": {"priority": 8, "xz_dist": 8, "y_dist": 3, "y_offset": -1, "interval": 1, "hover_height": [1, 4]},
        "minecraft:behavior.look_at_player": {"priority": 9, "look_distance": 6, "probability": 0.03},
        "minecraft:loot": {"table": "loot_tables/empty.json"}}}})
bwrite("loot_tables/empty.json", {"pools": []})

# natural spawning: dusk and night, near the ground, in wooded and wild biomes
bwrite("spawn_rules/kindlesprite.json", {"format_version": "1.8.0", "minecraft:spawn_rules": {
    "description": {"identifier": "wilds:kindlesprite", "population_control": "ambient"},
    "conditions": [{
        "minecraft:spawns_on_surface": {},
        "minecraft:brightness_filter": {"min": 0, "max": 7, "adjust_for_weather": True},
        "minecraft:spawns_on_block_filter": ["minecraft:grass_block", "minecraft:podzol", "minecraft:dirt", "minecraft:coarse_dirt",
                                             "minecraft:moss_block", "minecraft:pale_moss_block", "minecraft:snow", "minecraft:snow_layer",
                                             "minecraft:mud", "minecraft:mycelium"],
        "minecraft:weight": {"default": 8}, "minecraft:herd": {"min_size": 1, "max_size": 2},
        "minecraft:density_limit": {"surface": 4},
        "minecraft:biome_filter": {"any_of": [bt("forest"), bt("taiga"), bt("jungle"), bt("swamp"), bt("mangrove_swamp"),
                                              bt("pale_garden"), bt("roofed"), bt("birch"), bt("grove"), bt("cherry_grove"),
                                              {"all_of": [bt("frozen"), {"test": "has_biome_tag", "operator": "!=", "value": "ocean"}]}]}}]}})

# the bonded lantern: one block, five colours; lit = the sprite is inside
perms = []
for i, v in enumerate(VARIANTS):
    for lit in (True, False):
        for hang in (False, True):
            perms.append({"condition": f"q.block_state('wilds:variant') == {i} && q.block_state('wilds:lit') == {str(lit).lower()} && q.block_state('wilds:hanging') == {str(hang).lower()}",
                          "components": {"minecraft:material_instances": {"*": {"texture": f"wilds_kindle_lantern_{v}_{'lit' if lit else 'empty'}", "render_method": "alpha_test"}},
                                         "minecraft:light_emission": 15 if lit else 10,
                                         "minecraft:geometry": "geometry.wilds_kindle_lantern_hanging" if hang else "geometry.wilds_kindle_lantern",
                                         "minecraft:collision_box": {"origin": [-3, 2 if hang else 0, -3], "size": [6, 12 if hang else 11, 6]},
                                         "minecraft:selection_box": {"origin": [-3, 2 if hang else 0, -3], "size": [6, 12 if hang else 11, 6]}}})
bwrite("blocks/kindle_lantern.json", {"format_version": "1.21.90", "minecraft:block": {
    "description": {"identifier": "wilds:kindle_lantern", "menu_category": {"category": "none"},
                    "states": {"wilds:variant": [0, 1, 2, 3, 4], "wilds:lit": [True, False], "wilds:hanging": [False, True]}},
    "components": {"minecraft:display_name": "tile.wilds:kindle_lantern.name",
                   "minecraft:geometry": "geometry.wilds_kindle_lantern",
                   "minecraft:material_instances": {"*": {"texture": "wilds_kindle_lantern_hearth_lit", "render_method": "alpha_test"}},
                   "minecraft:light_emission": 15, "minecraft:light_dampening": 0,
                   "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.5},
                   "minecraft:destructible_by_explosion": False,
                   "minecraft:loot": "loot_tables/empty.json",
                   "minecraft:map_color": "#e98a25",
                   "minecraft:collision_box": {"origin": [-3, 0, -3], "size": [6, 11, 6]},
                   "minecraft:selection_box": {"origin": [-3, 0, -3], "size": [6, 11, 6]}},
    "permutations": perms}})

lang = {"entity.wilds:kindlesprite.name": "Kindlesprite", "item.spawn_egg.entity.wilds:kindlesprite.name": "Kindlesprite Spawn Egg",
        "tile.wilds:kindle_lantern.name": "Kindlesprite Lantern"}
for v in VARIANTS:
    for lit in (True, False):
        iid = f"wilds:kindle_lantern_{v}" + ("" if lit else "_empty")
        bwrite(f"items/kindle_lantern/kindle_lantern_{v}{'' if lit else '_empty'}.json", {"format_version": "1.21.90", "minecraft:item": {
            "description": {"identifier": iid, "menu_category": {"category": "items"}},
            "components": {"minecraft:icon": f"wilds_kindle_lantern_{v}_{'lit' if lit else 'empty'}",
                           "minecraft:display_name": {"value": f"item.{iid}.name"}, "minecraft:max_stack_size": 1,
                           "minecraft:block_placer": {"block": "wilds:kindle_lantern"},
                           "minecraft:tags": {"tags": ["wilds:kindle_lantern"]}}}})
        lang[f"item.{iid}.name"] = f"{NAMES[v]} Kindlesprite Lantern" + ("" if lit else " (empty)")
lp = f"{RP}/texts/en_US.lang"; lines = open(lp).read().splitlines(); keys = {l.split("=", 1)[0]: n for n, l in enumerate(lines) if "=" in l}
for k, val in lang.items():
    if k in keys: lines[keys[k]] = f"{k}={val}"
    else: lines.append(f"{k}={val}")
open(lp, "w").write("\n".join(lines) + "\n")
print("kindlesprite behaviour files written")
