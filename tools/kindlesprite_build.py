"""Kindlesprite: converts the five Codex models and writes the client and behaviour files.
Usage: python3 tools/kindlesprite_build.py
Reads assets/kindlesprite/kindlesprite_<variant>.bbmodel (models, base clips), kindlesprite_phase_ii.animation.json (Codex's
Phase II clips, 1 Dec 2026) and lantern/ (bonded lantern models, atlases, icons).
Variant order (minecraft:variant / q.variant): 0 hearth, 1 autumn, 2 frost, 3 verdant, 4 umbral.
Each model has a base texture and a "details" texture (flames, motes, light streaks) drawn as an emissive layer.
Mode (minecraft:mark_variant / q.mark_variant, set by scripts/kindlesprite.js through thewilds:mode_* events):
  0 free (wild, or released with its lantern neither held nor placed), 1 follow (its lantern is held), 2 anchored (its
  lantern is placed), 3 exit (leaving its lantern: exit_lantern, held still), 4 enter (going into its lantern:
  enter_lantern, held still, removed at lantern contact). Abilities play their clip from the script (Entity.playAnimation).
"""
import json, os, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
from bbmodel_convert import convert_layers
from wilds_common import ROOT, RP, BP, write_json, merge_lang, merge_atlas

VARIANTS = ["hearth", "autumn", "frost", "verdant", "umbral"]
MODES = ["free", "follow", "anchored", "exit", "enter"]
A = lambda n: f"animation.wilds_kindlesprite.{n}"


def out(rel):
    p = os.path.join(RP, rel); os.makedirs(os.path.dirname(p), exist_ok=True); return p


def write(rel, data, indent=2):
    write_json(out(rel), data, indent)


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

# Phase II clips, copied as delivered except one setting: enter_lantern holds its last frame (the sprite is shrunk
# inside the lantern), so it can't pop back to its default pose before the script removes it.
phase2 = json.load(open(f"{ROOT}/assets/kindlesprite/kindlesprite_phase_ii.animation.json"))
phase2["animations"][A("enter_lantern")]["loop"] = "hold_on_last_frame"
write("animations/kindlesprite_phase_ii.animation.json", phase2, indent=1)
ABILITIES = ["ability_hearth_ward", "ability_autumn_harvest", "ability_frost_chill", "ability_verdant_mend", "ability_umbral_lure"]
clips2 = ["enter_lantern", "exit_lantern", "follow_drift", "anchored_idle", *ABILITIES]
for c in clips2: assert A(c) in phase2["animations"], c

desc = {
    "identifier": "thewilds:kindlesprite",
    "materials": {"default": "entity_alphatest", "glow": "entity_emissive_alpha"},
    "textures": {**{v: f"textures/entity/kindlesprite/{v}" for v in VARIANTS},
                 **{f"{v}_details": f"textures/entity/kindlesprite/{v}_details" for v in VARIANTS}},
    "geometry": {**{v: f"geometry.wilds_kindlesprite_{v}" for v in VARIANTS},
                 **{f"{v}_details": f"geometry.wilds_kindlesprite_{v}_layer1" for v in VARIANTS}},
    "animations": {"face_forward": A("face_forward"), "move": "controller.animation.wilds.kindlesprite.move",
                   "hurt_ac": "controller.animation.wilds.kindlesprite.hurt", **{c: A(c) for c in clips + clips2}},
    # a sprite leaving its lantern is invisible for its first frames (the clip starts shrunk inside the lantern anyway)
    "scripts": {"scale": "(q.mark_variant == 3 && q.life_time < 0.15) ? 0.0 : 1.0", "animate": ["face_forward", "move", "hurt_ac"]},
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

M = lambda n: f"q.mark_variant == {MODES.index(n)}"
TO_LANTERN = [{"dead": "!q.is_alive"}, {"exit": M("exit")}, {"enter": M("enter")}]
write("animation_controllers/kindlesprite.ac.json", {"format_version": "1.10.0", "animation_controllers": {
    "controller.animation.wilds.kindlesprite.move": {"initial_state": "start", "states": {
        "start": {"transitions": [*TO_LANTERN, {"idle": "1.0"}]},                           # no blend: straight into exit
        "idle": {"animations": ["idle_float", "float_bob"], "blend_transition": 0.3,
                 "transitions": [*TO_LANTERN, {"follow": M("follow")}, {"anchored": M("anchored")},
                                 {"drift": "q.modified_move_speed > 0.1 || q.is_moving"}]},
        "drift": {"animations": ["drift_travel"], "blend_transition": 0.3,
                  "transitions": [*TO_LANTERN, {"follow": M("follow")}, {"anchored": M("anchored")}, {"idle": "!q.is_moving"}]},
        "follow": {"animations": ["follow_drift"], "blend_transition": 0.3,
                   "transitions": [*TO_LANTERN, {"idle": f"!({M('follow')})"}]},
        "anchored": {"animations": ["anchored_idle"], "blend_transition": 0.3,
                     "transitions": [*TO_LANTERN, {"idle": f"!({M('anchored')})"}]},
        "exit": {"animations": ["exit_lantern"], "blend_transition": 0.2,
                 "transitions": [{"dead": "!q.is_alive"}, {"enter": M("enter")}, {"idle": f"!({M('exit')}) && q.all_animations_finished"}]},
        "enter": {"animations": ["enter_lantern"],
                  "transitions": [{"idle": f"!({M('enter')})"}]},                        # only if the entry was called off
        "dead": {"animations": ["death_lights_out"]}}},
    "controller.animation.wilds.kindlesprite.hurt": {"initial_state": "ok", "states": {
        "ok": {"transitions": [{"hurt": "q.hurt_time > 0 && q.is_alive"}]},
        "hurt": {"animations": ["hurt"], "transitions": [{"ok": "q.all_animations_finished"}]}}}}})

# ---- the bonded lantern: Codex's Phase II models, colour atlases and icons (assets/kindlesprite/lantern, delivered
# 1 Dec 2026; source projects and emissive masks in assets/phase_ii). Copied as they are: ids and atlas keys unchanged.
LANTERN = f"{ROOT}/assets/kindlesprite/lantern"
for g in ("kindle_lantern", "kindle_lantern_hanging"):
    shutil.copy(f"{LANTERN}/{g}.geo.json", out(f"models/blocks/{g}.geo.json"))
terrain, items = {}, {}
for v in VARIANTS:
    for state in ("lit", "empty"):
        n = f"kindle_lantern_{v}_{state}"
        shutil.copy(f"{LANTERN}/blocks/{n}.png", out(f"textures/blocks/wilds/{n}.png"))
        shutil.copy(f"{LANTERN}/items/{n}.png", out(f"textures/items/wilds/{n}.png"))
        terrain[f"wilds_{n}"] = {"textures": f"textures/blocks/wilds/{n}"}
        items[f"wilds_{n}"] = {"textures": f"textures/items/wilds/{n}"}
merge_atlas("terrain", terrain); merge_atlas("item", items)
print("kindlesprite client files written:", ", ".join(VARIANTS))

# ======================================================================= behaviour pack
def bwrite(rel, data):
    write_json(os.path.join(BP, rel), data)


NAMES = {"hearth": "Hearth", "autumn": "Autumn", "frost": "Frost", "verdant": "Verdant", "umbral": "Umbral"}
bt = lambda v: {"test": "has_biome_tag", "value": v}
# variant by biome at spawn (first match wins): Umbral in the Pale Garden, Frost in snow, Verdant in jungle/swamp,
# Autumn in birch and dark forest, Hearth everywhere else.
PICK = [("umbral", {"any_of": [bt("pale_garden")]}),
        ("frost", {"any_of": [bt("frozen"), bt("cold")]}),
        ("verdant", {"any_of": [bt("jungle"), bt("swamp"), bt("mangrove_swamp")]}),
        ("autumn", {"any_of": [bt("birch"), bt("roofed")]})]
seq = [{"add": {"component_groups": ["thewilds:wild"]}}]
done = []
for v, f in PICK:
    cond = {"all_of": [f] + [{"none_of": d["any_of"]} for d in done]} if done else f
    seq.append({"filters": cond, "add": {"component_groups": [f"thewilds:var_{v}"]}}); done.append(f)
seq.append({"filters": {"none_of": [x for d in done for x in d["any_of"]]}, "add": {"component_groups": ["thewilds:var_hearth"]}})

groups = {f"thewilds:var_{v}": {"minecraft:variant": {"value": i}} for i, v in enumerate(VARIANTS)}
# Mode groups (see the top of this file). Every one carries the same four components: removing a group strips its
# components outright, so the next mode must bring them all back. Exit and enter hold the sprite still and unhurt.
SENSOR = {"triggers": [{"cause": c, "deals_damage": "no"} for c in ("fall", "fire", "fire_tick", "lava")]}
for i, m in enumerate(MODES):
    still = m in ("exit", "enter")
    groups[f"thewilds:mode_{m}"] = {"minecraft:mark_variant": {"value": i},
                                 "minecraft:movement": {"value": 0 if still else 0.25},
                                 "minecraft:flying_speed": {"value": 0 if still else 0.08},
                                 "minecraft:damage_sensor": {"triggers": {"cause": "all", "deals_damage": "no"}} if still else SENSOR}
groups["thewilds:wild"] = {
    "minecraft:despawn": {"despawn_from_distance": {"min_distance": 48, "max_distance": 96}},
    "minecraft:type_family": {"family": ["wilds_kindlesprite", "wilds", "kindlesprite", "mob", "wild_kindlesprite"]}}
# server tests only: a wild sprite that doesn't despawn with no player near (the test server has none)
groups["thewilds:test_keep"] = {"minecraft:type_family": groups["thewilds:wild"]["minecraft:type_family"]}
groups["thewilds:bonded"] = {
    "minecraft:persistent": {},
    "minecraft:type_family": {"family": ["wilds_kindlesprite", "wilds", "kindlesprite", "mob", "bonded_kindlesprite"]}}
events = {"minecraft:entity_spawned": {"sequence": seq},
          "thewilds:test_keep": {"remove": {"component_groups": ["thewilds:wild"]}, "add": {"component_groups": ["thewilds:test_keep"]}},
          "thewilds:bond": {"remove": {"component_groups": ["thewilds:wild"]}, "add": {"component_groups": ["thewilds:bonded"]}},
          **{f"thewilds:var_{v}": {"remove": {"component_groups": [f"thewilds:var_{x}" for x in VARIANTS]},
                                "add": {"component_groups": [f"thewilds:var_{v}"]}} for v in VARIANTS},
          **{f"thewilds:mode_{m}": {"remove": {"component_groups": [f"thewilds:mode_{x}" for x in MODES]},
                                 "add": {"component_groups": [f"thewilds:mode_{m}"]}} for m in MODES},
          # spawn event of a bonded sprite leaving its lantern: colour, bond and exit mode from its very first frame
          **{f"thewilds:emerge_{v}": {"add": {"component_groups": [f"thewilds:var_{v}", "thewilds:bonded", "thewilds:mode_exit"]}} for v in VARIANTS}}
bwrite("entities/kindlesprite.json", {"format_version": "1.21.90", "minecraft:entity": {
    "description": {"identifier": "thewilds:kindlesprite", "is_spawnable": True, "is_summonable": True},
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
        "minecraft:damage_sensor": SENSOR, "minecraft:mark_variant": {"value": 0},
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
    "description": {"identifier": "thewilds:kindlesprite", "population_control": "ambient"},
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

# the bonded lantern: one block, five colours; lit = the sprite is inside. Boxes fit Codex's models (7.75 px wide;
# standing 0-11.33 px tall, hanging 3.25-16 px).
BOX, BOX_HANG = {"origin": [-4, 0, -4], "size": [8, 11.5, 8]}, {"origin": [-4, 3, -4], "size": [8, 13, 8]}
perms = []
for i, v in enumerate(VARIANTS):
    for lit in (True, False):
        for hang in (False, True):
            perms.append({"condition": f"q.block_state('thewilds:variant') == {i} && q.block_state('thewilds:lit') == {str(lit).lower()} && q.block_state('thewilds:hanging') == {str(hang).lower()}",
                          "components": {"minecraft:material_instances": {"*": {"texture": f"wilds_kindle_lantern_{v}_{'lit' if lit else 'empty'}", "render_method": "alpha_test"}},
                                         "minecraft:light_emission": 15 if lit else 10,
                                         "minecraft:geometry": "geometry.wilds_kindle_lantern_hanging" if hang else "geometry.wilds_kindle_lantern",
                                         "minecraft:collision_box": BOX_HANG if hang else BOX,
                                         "minecraft:selection_box": BOX_HANG if hang else BOX}})
bwrite("blocks/kindle_lantern.json", {"format_version": "1.21.90", "minecraft:block": {
    "description": {"identifier": "thewilds:kindle_lantern", "menu_category": {"category": "none"},
                    "states": {"thewilds:variant": [0, 1, 2, 3, 4], "thewilds:lit": [True, False], "thewilds:hanging": [False, True]}},
    "components": {"minecraft:display_name": "tile.thewilds:kindle_lantern.name",
                   "minecraft:geometry": "geometry.wilds_kindle_lantern",
                   "minecraft:material_instances": {"*": {"texture": "wilds_kindle_lantern_hearth_lit", "render_method": "alpha_test"}},
                   "minecraft:light_emission": 15, "minecraft:light_dampening": 0,
                   "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.5},
                   "minecraft:destructible_by_explosion": False,
                   "minecraft:loot": "loot_tables/empty.json",
                   "minecraft:map_color": "#e98a25",
                   "minecraft:collision_box": BOX, "minecraft:selection_box": BOX},
    "permutations": perms}})

lang = {"entity.thewilds:kindlesprite.name": "Kindlesprite", "item.spawn_egg.entity.thewilds:kindlesprite.name": "Kindlesprite Spawn Egg",
        "tile.thewilds:kindle_lantern.name": "Kindlesprite Lantern"}
for v in VARIANTS:
    for lit in (True, False):
        iid = f"thewilds:kindle_lantern_{v}" + ("" if lit else "_empty")
        bwrite(f"items/kindle_lantern/kindle_lantern_{v}{'' if lit else '_empty'}.json", {"format_version": "1.21.90", "minecraft:item": {
            "description": {"identifier": iid, "menu_category": {"category": "items"}},
            "components": {"minecraft:icon": f"wilds_kindle_lantern_{v}_{'lit' if lit else 'empty'}",
                           "minecraft:display_name": {"value": f"item.{iid}.name"}, "minecraft:max_stack_size": 1,
                           "minecraft:block_placer": {"block": "thewilds:kindle_lantern"},
                           "minecraft:tags": {"tags": ["thewilds:kindle_lantern"]}}}})
        lang[f"item.{iid}.name"] = f"{NAMES[v]} Kindlesprite Lantern" + ("" if lit else " (empty)")
merge_lang(lang)
print("kindlesprite behaviour files written")
