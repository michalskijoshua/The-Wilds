"""Landmark creatures (0.0.31): converts Codex's Oni Cairn, Meadow Colossus and Serpentwreath models
(assets/landmarks/*.bbmodel) and writes their client and behaviour files. The placeholder marker is retired.
Usage: python3 tools/landmark_build.py
Roles (Phase II master + QA handoff): Oni Cairn = rare solitary cherry-grove guardian (0.0.34: the guardian trial,
handoff Part II section 4: calm/trial/dormant states, skin_id 0/1/2; scripts/landmarks/oni.js); Meadow Colossus = peaceful moving giant (curls into a boulder when attacked);
Serpentwreath = non-combat sky spectacle. Behaviour scripts: TheWilds_BP/scripts/landmarks/beings.js.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from bbmodel_convert import convert_layers
from wilds_common import ROOT, RP, BP, write_json, merge_lang


def write(base, rel, data, indent=2):
    write_json(os.path.join(base, rel), data, indent)


# key: (scale, collision w, h, idle clip, move clip, hurt clip, death clip, spawn-egg colours, health, flying)
BEINGS = {
    "oni_cairn": dict(scale=0.6, w=3.5, h=4.5, idle="orchard_idle", move="orchard_walk", hurt="hurt", death="death",
                      egg=("#4a3f4f", "#e28fb0"), health=240, flying=False, bounds=(10, 8, 3)),
    "meadow_colossus": dict(scale=0.5, w=5, h=11, idle="idle", move="walk", hurt="hurt", death="death",
                            egg=("#6c8a4a", "#c9b27c"), health=400, flying=False, bounds=(24, 14, 6)),
    "serpentwreath": dict(scale=0.6, w=3, h=3, idle="flying", move="flying", hurt="taking_damage_in_air", death="dying_on_ground_impact",
                          egg=("#2f6f8f", "#f2d27a"), health=200, flying=True, bounds=(16, 8, 3)),
}

for key, b in BEINGS.items():
    n_tex = len(json.load(open(f"{ROOT}/assets/landmarks/{key}.bbmodel"))["textures"])
    outs = [f"{RP}/textures/entity/landmarks/{key}.png"] + [f"{RP}/textures/entity/landmarks/{key}_layer{i}.png" for i in range(1, n_tex)]
    for o in outs: os.makedirs(os.path.dirname(o), exist_ok=True)
    geos, anims, _ = convert_layers(f"{ROOT}/assets/landmarks/{key}.bbmodel", f"geometry.wilds_{key}", f"animation.wilds_{key}", outs, bounds=b["bounds"])
    # clip names: Codex names some clips with their own full id ("animation.oni_cairn.idle"), some plainly ("Flying")
    clean = {}
    for k, a in anims.items():
        short = k.rsplit(".", 1)[1].replace("-", "_").replace("__", "_")
        clean[f"animation.wilds_{key}.{short}"] = a
    root = json.load(open(f"{ROOT}/assets/landmarks/{key}.bbmodel"))["outliner"][0]["name"].replace(" ", "_").lower()
    clean[f"animation.wilds_{key}.face_forward"] = {"loop": True, "bones": {root: {"rotation": [0, 180, 0]}}}
    write(RP, f"animations/{key}.animation.json", {"format_version": "1.8.0", "animations": clean}, indent=1)
    for i, g in enumerate(geos): write(RP, f"models/entity/{key}{'' if i == 0 else f'_layer{i}'}.geo.json", g)
    clips = sorted(c.rsplit(".", 1)[1] for c in clean)
    A = lambda c: f"animation.wilds_{key}.{c}"
    for c in (b["idle"], b["move"], b["hurt"], b["death"]): assert c in clips, (key, c, clips)
    glow = f"{ROOT}/assets/landmarks/{key}_emissive.png"                 # optional glow texture on the same UV layout
    if os.path.exists(glow):
        import shutil; shutil.copy(glow, f"{RP}/textures/entity/landmarks/{key}_emissive.png")
    rcs = [f"controller.render.wilds.{key}"] + [f"controller.render.wilds.{key}_layer{i}" for i in range(1, len(geos))]
    desc = {"identifier": f"thewilds:{key}",
            "materials": {"default": "entity_alphatest", "glow": "entity_emissive_alpha"},
            "textures": {"default": f"textures/entity/landmarks/{key}", **{f"layer{i}": f"textures/entity/landmarks/{key}_layer{i}" for i in range(1, len(geos))}},
            "geometry": {"default": f"geometry.wilds_{key}", **{f"layer{i}": f"geometry.wilds_{key}_layer{i}" for i in range(1, len(geos))}},
            "animations": {"face_forward": A("face_forward"), "move": f"controller.animation.wilds.{key}.move", "hurt_ac": f"controller.animation.wilds.{key}.hurt", **{c: A(c) for c in clips if c != "face_forward"}},
            "scripts": {"animate": ["face_forward", "move", "hurt_ac"]},
            "render_controllers": rcs, "spawn_egg": {"base_color": b["egg"][0], "overlay_color": b["egg"][1]}}
    if os.path.exists(glow):
        desc["textures"]["emissive"] = f"textures/entity/landmarks/{key}_emissive"; desc["render_controllers"].append(f"controller.render.wilds.{key}_emissive")
    write(RP, f"entity/{key}.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": desc}})
    rc_path = f"{RP}/render_controllers/wilds.rc.json"; rc = json.load(open(rc_path))
    rc["render_controllers"][f"controller.render.wilds.{key}"] = {"geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]}
    for i in range(1, len(geos)):
        rc["render_controllers"][f"controller.render.wilds.{key}_layer{i}"] = {"geometry": f"Geometry.layer{i}", "materials": [{"*": "Material.glow"}], "textures": [f"Texture.layer{i}"]}
    if os.path.exists(glow):
        rc["render_controllers"][f"controller.render.wilds.{key}_emissive"] = {"geometry": "Geometry.default", "materials": [{"*": "Material.glow"}], "textures": ["Texture.emissive"]}
    write(RP, "render_controllers/wilds.rc.json", rc)
    moving = "q.is_moving" if b["flying"] else "q.ground_speed > 0.2"
    # skin_id 1 = curled boulder (Colossus): boulder_idle; the script plays curl/uncurl.
    idle_anims = [b["idle"]] if key != "meadow_colossus" else [{"idle": "q.skin_id != 1"}, {"boulder_idle": "q.skin_id == 1"}]
    move_anims, hurt_anims, death_anims = [b["move"]], [b["hurt"]], [b["death"]]
    if key == "oni_cairn":                     # skin_id 1 = the trial (kanabo drawn): guard clips
        idle_anims = [{"orchard_idle": "q.skin_id != 1"}, {"guard_idle": "q.skin_id == 1"}]
        move_anims = [{"orchard_walk": "q.skin_id != 1"}, {"guard_walk": "q.skin_id == 1"}]
        hurt_anims = [{"hurt": "q.skin_id != 1"}, {"hurt_armed": "q.skin_id == 1"}]
        death_anims = [{"death": "q.skin_id != 1"}, {"death_armed": "q.skin_id == 1"}]
    write(RP, f"animation_controllers/{key}.ac.json", {"format_version": "1.10.0", "animation_controllers": {
        f"controller.animation.wilds.{key}.move": {"initial_state": "idle", "states": {
            "idle": {"animations": idle_anims, "blend_transition": 0.3, "transitions": [{"dead": "!q.is_alive"}, {"move": f"{moving} && (q.skin_id != 1 || {str(key != 'meadow_colossus').lower()})"}]},
            "move": {"animations": move_anims, "blend_transition": 0.3, "transitions": [{"dead": "!q.is_alive"}, {"idle": f"!({moving}) || (q.skin_id == 1 && {str(key == 'meadow_colossus').lower()})"}]},
            "dead": {"animations": death_anims}}},
        f"controller.animation.wilds.{key}.hurt": {"initial_state": "ok", "states": {
            "ok": {"transitions": [{"hurt": "q.hurt_time > 0 && q.is_alive"}]},
            "hurt": {"animations": (hurt_anims if key != "meadow_colossus" else [{"hurt": "q.skin_id != 1"}]) + ([{"hurt_curled": "q.skin_id == 1"}] if key == "meadow_colossus" else []),
                     "transitions": [{"ok": "q.all_animations_finished"}]}}}}})

    # ---- behaviour
    comps = {
        "minecraft:type_family": {"family": ["wilds", "wilds_landmark", key, "mob"]},
        "minecraft:health": {"value": b["health"], "max": b["health"]},
        "minecraft:scale": {"value": b["scale"]},
        "minecraft:collision_box": {"width": b["w"], "height": b["h"]},
        "minecraft:knockback_resistance": {"value": 1.0},
        "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
        "minecraft:persistent": {}, "minecraft:nameable": {},
        "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0, "breathes_water": True},
        "minecraft:fire_immune": {},
        "minecraft:loot": {"table": "loot_tables/empty.json"},
        "minecraft:behavior.look_at_player": {"priority": 8, "look_distance": 16, "probability": 0.02},
    }
    groups, events = {}, {}
    if key == "oni_cairn":
        # calm (0): paces under its trees, can't be hurt. trial (1): kanabo drawn, boss bar, the script fights. dormant (2):
        # sheathed for good, can't be hurt, doesn't wander. Every group carries the whole movement and damage set.
        comps.update({"minecraft:physics": {}, "minecraft:movement.basic": {}, "minecraft:navigation.walk": {"avoid_water": True}, "minecraft:jump.static": {}})
        no_dmg = {"triggers": [{"cause": "all", "deals_damage": "no"}]}
        groups = {
            "thewilds:calm": {"minecraft:skin_id": {"value": 0}, "minecraft:movement": {"value": 0.12}, "minecraft:damage_sensor": no_dmg,
                           "minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.6, "xz_dist": 6, "interval": 400},
                           "minecraft:home": {"restriction_radius": 10, "restriction_type": "random_movement"}, "minecraft:behavior.move_towards_home_restriction": {"priority": 5}},
            "thewilds:trial": {"minecraft:skin_id": {"value": 1}, "minecraft:movement": {"value": 0.16},
                            "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}, {"cause": "suffocation", "deals_damage": "no"}, {"cause": "drowning", "deals_damage": "no"}]},
                            "minecraft:boss": {"name": "Oni Cairn", "should_darken_sky": False, "hud_range": 32}},
            "thewilds:dormant": {"minecraft:skin_id": {"value": 2}, "minecraft:movement": {"value": 0}, "minecraft:damage_sensor": no_dmg},
        }
        ALL = ["thewilds:calm", "thewilds:trial", "thewilds:dormant"]
        events = {"minecraft:entity_spawned": {"add": {"component_groups": ["thewilds:calm"]}},
                  **{f"thewilds:{g.split(':')[1]}": {"remove": {"component_groups": [x for x in ALL if x != g]}, "add": {"component_groups": [g]}} for g in ALL}}
    elif key == "meadow_colossus":
        comps.update({"minecraft:physics": {}, "minecraft:movement": {"value": 0.1}, "minecraft:movement.basic": {},
                      "minecraft:navigation.walk": {"avoid_water": True}, "minecraft:jump.static": {},
                      "minecraft:variable_max_auto_step": {"base_value": 2.0, "controlled_value": 2.0, "jump_prevented_value": 1.1},
                      "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}]},
                      "minecraft:skin_id": {"value": 0}})
        # 0.0.34: both groups carry movement, skin and damage sensor (removing a group strips its components outright;
        # before, a Colossus that had curled once had no movement left)
        comps.pop("minecraft:movement"); comps.pop("minecraft:damage_sensor"); comps.pop("minecraft:skin_id")
        groups = {"thewilds:walking": {"minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.8, "xz_dist": 16, "interval": 200}, "minecraft:skin_id": {"value": 0},
                                    "minecraft:movement": {"value": 0.1}, "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}]}},
                  "thewilds:curled": {"minecraft:movement": {"value": 0}, "minecraft:skin_id": {"value": 1},
                                   "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]}}}
        events = {"minecraft:entity_spawned": {"add": {"component_groups": ["thewilds:walking"]}},
                  "thewilds:curl": {"remove": {"component_groups": ["thewilds:walking"]}, "add": {"component_groups": ["thewilds:curled"]}},
                  "thewilds:uncurl": {"sequence": [{"remove": {"component_groups": ["thewilds:curled"]}},
                                                {"add": {"component_groups": ["thewilds:walking"]}}]}}
    else:   # serpentwreath: script flies it in wide circles around its anchor
        comps.update({"minecraft:physics": {"has_gravity": False, "has_collision": False}, "minecraft:movement": {"value": 0.3},
                      "minecraft:can_fly": {}, "minecraft:flying_speed": {"value": 0.2},
                      "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]}})
    write(BP, f"entities/{key}.json", {"format_version": "1.21.90", "minecraft:entity": {
        "description": {"identifier": f"thewilds:{key}", "is_spawnable": True, "is_summonable": True},
        "component_groups": groups, "events": events, "components": comps}})

lang = {}
for key, name in (("oni_cairn", "Oni Cairn"), ("meadow_colossus", "Meadow Colossus"), ("serpentwreath", "Serpentwreath")):
    lang[f"entity.thewilds:{key}.name"] = name; lang[f"item.spawn_egg.entity.thewilds:{key}.name"] = f"{name} Spawn Egg"
merge_lang(lang)
print("landmarks built:", ", ".join(BEINGS))
