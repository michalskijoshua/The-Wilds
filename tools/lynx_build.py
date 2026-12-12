"""Frost Lynx: converts the Director's Blockbench model and writes its client files.
Usage: python3 tools/lynx_build.py        (reads assets/frost_lynx/)
Coats (0.0.24): q.variant 0 Silver (the Animated model's skin), 1 Snow White, 2 Copperwood (same UV layout).
Android-safe: no q.attack_time, no entity properties. The pounce/bite and the tricks are started by the script
(Entity.playAnimation), so the client files only switch on vanilla queries (moving speed, hurt, alive, q.skin_id:
0 normal, 1 told to Stay, 2 knocked out, 3 injured wild lynx waiting for rescue).
Phase II clips (Codex, 1 Dec 2026, assets/frost_lynx/frost_lynx_phase_ii.animation.json): injured_rest / injured_limp
while injured, injured_recover when rescued; knocked_out_down, knocked_out_hold, knocked_out_recover for a knock-out.
"""
import json, os, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
from bbmodel_convert import convert_layers
from wilds_common import ROOT, RP, write_json
SRC = f"{ROOT}/assets/frost_lynx"
def out(rel): p = os.path.join(RP, rel); os.makedirs(os.path.dirname(p), exist_ok=True); return p
def write(rel, data, indent=2): write_json(out(rel), data, indent)

geos, anims, _ = convert_layers(f"{SRC}/Frost Lynx - Animated.bbmodel", "geometry.wilds_frost_lynx", "animation.wilds_frost_lynx", [out("textures/entity/frost_lynx/frost_lynx.png")], bounds=(2, 2, 0.7))
write("models/entity/frost_lynx.geo.json", geos[0])
anims["animation.wilds_frost_lynx.face_forward"] = {"loop": True, "bones": {"frost_lynx": {"rotation": [0, 180, 0]}}}   # Codex models face +Z
write("animations/frost_lynx.animation.json", {"format_version": "1.8.0", "animations": anims}, indent=1)
A = lambda n: f"animation.wilds_frost_lynx.{n}"
clips = ["curious_idle", "roam_walk", "flee_sprint", "follow_trot", "sit_down", "sit_idle", "stand_up", "hit_reaction", "death_collapse", "lying_dead", "stalk_prey"]
import base64, json as _j
for src, name in ((f"{SRC}/Frost Lynx - Snow White.bbmodel", "frost_lynx_snow_white"), (f"{SRC}/Frost Lynx - Copperwood.bbmodel", "frost_lynx_copperwood")):   # the other two coats' skins
    m = _j.load(open(src)); open(out(f"textures/entity/frost_lynx/{name}.png"), "wb").write(base64.b64decode(m["textures"][0]["source"].split(",", 1)[1]))
for c in clips: assert A(c) in anims, c
shutil.copy(f"{SRC}/frost_lynx_phase_ii.animation.json", out("animations/frost_lynx_phase_ii.animation.json"))   # as delivered
phase2 = json.load(open(f"{SRC}/frost_lynx_phase_ii.animation.json"))
clips2 = ["injured_rest", "injured_limp", "injured_recover", "knocked_out_down", "knocked_out_hold", "knocked_out_recover"]
for c in clips2: assert A(c) in phase2["animations"], c
entity = {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
    "identifier": "thewilds:frost_lynx", "materials": {"default": "entity_alphatest"},
    "textures": {"silver": "textures/entity/frost_lynx/frost_lynx", "snow_white": "textures/entity/frost_lynx/frost_lynx_snow_white", "copperwood": "textures/entity/frost_lynx/frost_lynx_copperwood"},
    "geometry": {"default": "geometry.wilds_frost_lynx"},
    "animations": {"face_forward": A("face_forward"), "move": "controller.animation.wilds.frost_lynx.move",
                   "hurt": "controller.animation.wilds.frost_lynx.hurt", **{c: A(c) for c in clips + clips2}},
    "scripts": {"animate": ["face_forward", "move", "hurt"]},
    "render_controllers": ["controller.render.wilds.frost_lynx"],
    "spawn_egg": {"base_color": "#d9e4ea", "overlay_color": "#6f8796"}}}}
write("entity/frost_lynx.entity.json", entity)
run, walk, still = "q.ground_speed > 5.5", "q.ground_speed > 0.4", "q.ground_speed <= 0.4"
DOWN, HURT, STAY = "q.skin_id == 2", "q.skin_id == 3", "q.skin_id == 1"
ANY = [{"dead": "!q.is_alive"}, {"down": DOWN}, {"injured": HURT}]                  # checked first from every normal state
ac = {"format_version": "1.10.0", "animation_controllers": {
  "controller.animation.wilds.frost_lynx.move": {"initial_state": "idle", "states": {
    "idle": {"animations": ["curious_idle"], "blend_transition": 0.2,
             "transitions": [*ANY, {"sit": STAY}, {"run": run}, {"walk": walk}]},
    "walk": {"animations": [{"follow_trot": "q.is_tamed"}, {"stalk_prey": "!q.is_tamed && q.has_target"}, {"roam_walk": "!q.is_tamed && !q.has_target"}], "blend_transition": 0.2,   # stalks prey it targets
             "transitions": [*ANY, {"sit": STAY}, {"run": run}, {"idle": still}]},
    "run": {"animations": ["flee_sprint"], "blend_transition": 0.2,
            "transitions": [*ANY, {"walk": f"!({run}) && {walk}"}, {"idle": still}]},
    "sit": {"animations": ["sit_down"], "blend_transition": 0.3,
            "transitions": [{"dead": "!q.is_alive"}, {"stand": f"!({STAY})"}, {"sitting": "q.all_animations_finished"}]},
    "sitting": {"animations": ["sit_idle"], "blend_transition": 0.2, "transitions": [*ANY, {"stand": f"!({STAY})"}]},
    "stand": {"animations": ["stand_up"], "transitions": [*ANY, {"idle": "q.all_animations_finished || q.ground_speed > 0.4"}]},
    "dead": {"animations": ["death_collapse"]},
    # injured wild lynx (Phase II rescue): rests, limps when it moves, gets up properly once rescued
    "injured": {"animations": [{"injured_rest": still}, {"injured_limp": f"!({still})"}], "blend_transition": 0.3,
                "transitions": [{"dead": "!q.is_alive"}, {"recover": f"!({HURT})"}]},
    "recover": {"animations": ["injured_recover"], "blend_transition": 0.2,
                "transitions": [{"dead": "!q.is_alive"}, {"injured": HURT}, {"idle": "q.all_animations_finished"}]},
    # knocked out (tamed, 0.0.21): goes down, stays down, gets up when helped
    "down": {"animations": ["knocked_out_down"], "transitions": [{"dead": "!q.is_alive"}, {"up": f"!({DOWN})"}, {"lying": "q.all_animations_finished"}]},
    "lying": {"animations": ["knocked_out_hold"], "blend_transition": 0.2, "transitions": [{"dead": "!q.is_alive"}, {"up": f"!({DOWN})"}]},
    "up": {"animations": ["knocked_out_recover"], "blend_transition": 0.2,
           "transitions": [{"dead": "!q.is_alive"}, {"down": DOWN}, {"idle": "q.all_animations_finished"}]}}},
  "controller.animation.wilds.frost_lynx.hurt": {"initial_state": "default", "states": {
    "default": {"transitions": [{"hurt": "q.hurt_time > 0 && q.is_alive"}]},
    "hurt": {"animations": ["hit_reaction"], "transitions": [{"default": "q.all_animations_finished"}]}}}}}
write("animation_controllers/frost_lynx.ac.json", ac)
for rel in ("entity/frost_lynx.entity.json", "animation_controllers/frost_lynx.ac.json"):
    assert "attack_time" not in open(out(rel)).read()
print("frost lynx written:", len(anims), "clips")
