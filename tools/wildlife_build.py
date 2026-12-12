"""Builds the Phase II wildlife (0.0.34) from Codex's models in assets/<species>/*.bbmodel:
Carapex (7 colours), Gloom Moth, Shelltortoise (8), Tumbletusk (12), Cliffjaw (4), Sprucewarden (plain + armoured),
Timberhorn, Vinecrawler and its Broodling.

For each species it writes:
  RP  models/entity/<sp>_<variant>.geo.json (+ _layer1 for a second texture), textures/entity/<sp>/<variant>[_layer1].png,
      animations/<sp>.animation.json (one set per distinct animation file: variants with identical clips share it),
      entity/<sp>.entity.json, animation_controllers/<sp>.ac.json, render controllers in wilds.rc.json
  BP  entities/<sp>.json, spawn_rules/<sp>.json, loot_tables/entities/<sp>[_<variant>].json
  scripts/wildlife_data.js: per species the animation set of each variant and each clip's length (for Entity.playAnimation)
Looks: the variant is minecraft:variant (q.variant, chosen from the biome tags when it spawns); a movement mode
(ground/air, perched, tucked, resting...) is minecraft:mark_variant (q.mark_variant). Never entity properties; no
q.attack_time. Codex's models face +Z: they are turned to face -Z (tools/armour_models.flipped).
Gameplay numbers come from the v0.0.33 handoff Part II section 2/5 (first-pass values) and are noted per species.
Usage: python3 tools/wildlife_build.py
"""
import hashlib, json, os, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
from bbmodel_convert import convert_layers
from armour_models import flipped
from wilds_common import ROOT, RP, BP, write_json, merge_lang

FMT = "1.21.90"
SCRATCH = os.path.join(ROOT, "tools", "__scratch_wild__")
wj = write_json
T = lambda tag: {"test": "has_biome_tag", "operator": "==", "value": tag}
NOT = lambda tag: {"test": "has_biome_tag", "operator": "!=", "value": tag}
ANY = lambda *tags: {"any_of": [T(t) for t in tags]}

# ---------------------------------------------------------------- species
# variants: (key, display name, file, biome filter for this look or None = default)
# clips: our name -> Blockbench clip (after lowercasing); "states" drive the animation controller:
#   idle/walk/run (ground, by speed), air_idle/air_move (mark_variant 1), hurt (+ hurt_air), death (+ death_air),
#   extra mode states: {mark value: (clip loop, enter clip or None, leave clip or None)}
SPECIES = {}

def species(key, **kw): SPECIES[key] = kw

species("carapex", name="Carapex", scale=0.3, box=(1.2, 0.9), health=24, speed=0.22, fly_speed=0.35,
    families=["wilds", "wilds_carapex", "arthropod", "mob"],
    variants=[("original", "Original", "carapex/original", ANY("forest", "birch")),
              ("cloverwing", "Cloverwing", "carapex/cloverwing", ANY("meadow", "flower_forest")),
              ("duneglass", "Duneglass", "carapex/duneglass", T("desert")),
              ("sunband", "Sunband", "carapex/sunband", T("savanna")),
              ("moonwing", "Moonwing", "carapex/moonwing", T("roofed")),
              ("emberback", "Emberback", "carapex/emberback", T("mesa")),
              ("mossback", "Mossback", "carapex/mossback", T("taiga"))],
    order=["cloverwing", "moonwing", "emberback", "duneglass", "sunband", "mossback", "original"],
    clips=dict(idle="idle", walk="walk", run="scuttle", air_idle="fly", air_move="fly", hurt="hurt_ground", hurt_air="hurt_air",
               death="death_ground", death_air="death_air", takeoff="takeoff", land="land",
               warning="warning", attack="attack_ground", attack_air="attack_air", groom="groom"),
    flyer=True, spawn=dict(pop="animal", weight=3, herd=(1, 2), density=3, light=(0, 15),
        biomes=ANY("forest", "birch", "meadow", "flower_forest", "desert", "savanna", "roofed", "mesa", "taiga")),
    loot=lambda v: [("thewilds:carapex_scute_" + v, 2, 4)])

species("gloom_moth", name="Gloom Moth", scale=0.35, box=(1.0, 1.0), health=16, speed=0.2, fly_speed=0.3,
    families=["wilds", "wilds_gloom_moth", "mob"],
    variants=[("gloom_moth", "Gloom Moth", "gloom_moth/gloom_moth", None)], layer_material="glow",
    clips=dict(air_idle="hypnotic_hover", air_move="gentle_drift", hurt_air="hit_reaction", death_air="death_spiral_and_fall",
               curious="curious_turn", retreat="startled_retreat", perch_in="settle_on_perch", perched="perched_idle",
               lift="lift_off", gust="gust_attack"),
    always_air=True, modes={1: ("perched", "perch_in", "lift")},
    spawn=dict(pop="animal", weight=3, herd=(1, 2), density=3, light=(0, 7), underground=True,
        biomes=ANY("roofed", "swamp", "mangrove_swamp", "lush_caves")),
    loot=lambda v: [("thewilds:gloomwing_membrane", 2, 4)])

SHELL = [("original", "Shelltortoise", "shelltortoise/original", ANY("plains")), ("canopyback", "Canopyback", "shelltortoise/canopyback", T("jungle")),
         ("claycrest", "Claycrest", "shelltortoise/claycrest", T("river")), ("cragback", "Cragback", "shelltortoise/cragback", ANY("extreme_hills", "stony_peaks", "jagged_peaks")),
         ("duneback", "Duneback", "shelltortoise/duneback", T("desert")), ("petalcap", "Petalcap", "shelltortoise/petalcap", T("meadow")),
         ("snowcap", "Snowcap", "shelltortoise/snowcap", T("frozen")), ("sporeback", "Sporeback", "shelltortoise/sporeback", ANY("mushroom_island", "roofed"))]
species("shelltortoise", name="Shelltortoise", scale=2.0, box=(0.8, 0.7), health=12, speed=0.12,
    families=["wilds", "wilds_shelltortoise", "mob"], variants=SHELL,
    order=["snowcap", "sporeback", "canopyback", "duneback", "petalcap", "cragback", "claycrest", "original"],
    clips=dict(idle="idle", walk="walk", hurt="hurt", death="death", graze="graze", tuck_in="retreat", tucked="tucked", emerge="emerge", death_mode="death_tucked"),
    modes={1: ("tucked", "tuck_in", "emerge")},
    spawn=dict(pop="animal", weight=4, herd=(1, 3), density=6, light=(7, 15),
        biomes=ANY("plains", "jungle", "river", "extreme_hills", "stony_peaks", "jagged_peaks", "desert", "meadow", "frozen", "mushroom_island", "roofed"),
        exclude=["ocean", "beach"]),
    loot=None)

TUSK = [("original", "Tumbletusk", "tumbletusk/original", T("plains")), ("acaciathorn", "Acaciathorn", "tumbletusk/acaciathorn", T("savanna")),
        ("boglight", "Boglight", "tumbletusk/boglight", T("swamp")), ("cloverback", "Cloverback", "tumbletusk/cloverback", T("meadow")),
        ("frostglass", "Frostglass", "tumbletusk/frostglass", ANY("snowy_slopes", "frozen_peaks", "jagged_peaks", "grove")),
        ("lichenback", "Lichenback", "tumbletusk/lichenback", ANY("extreme_hills", "stony_peaks")), ("patchsnout", "Patchsnout", "tumbletusk/patchsnout", ANY("birch", "forest")),
        ("pinecone", "Pinecone", "tumbletusk/pinecone", T("taiga")), ("red_mesa", "Red Mesa", "tumbletusk/red_mesa", T("mesa")),
        ("snowdrift", "Snowdrift", "tumbletusk/snowdrift", T("frozen")), ("sporecap", "Sporecap", "tumbletusk/sporecap", ANY("mushroom_island", "roofed")),
        ("sunstripe", "Sunstripe", "tumbletusk/sunstripe", ANY("savanna_plateau", "warm"))]
species("tumbletusk", name="Tumbletusk", scale=1.8, box=(0.9, 1.0), health=16, speed=0.2,
    families=["wilds", "wilds_tumbletusk", "mob"], variants=TUSK,
    order=["boglight", "sporecap", "frostglass", "snowdrift", "red_mesa", "lichenback", "pinecone", "cloverback", "acaciathorn", "patchsnout", "sunstripe", "original"],
    clips=dict(idle="idle", walk="walk", run="run", hurt="hurt", death="death", forage="forage",
               rest_in="lie_down", rest="rest", rest_out="get_up", hurt_mode="hurt_resting", death_mode="death_resting"),
    modes={1: ("rest", "rest_in", "rest_out")}, panic=True,
    spawn=dict(pop="animal", weight=4, herd=(2, 3), density=6, light=(7, 15),
        biomes=ANY("plains", "savanna", "swamp", "meadow", "snowy_slopes", "frozen_peaks", "jagged_peaks", "grove", "extreme_hills", "stony_peaks", "birch", "forest", "taiga", "mesa", "frozen", "mushroom_island", "roofed"),
        exclude=["ocean", "beach", "river"]),
    loot=None)

species("cliffjaw", name="Cliffjaw", scale=0.45, box=(1.6, 1.2), health=28, speed=0.25, fly_speed=0.45,
    families=["wilds", "wilds_cliffjaw", "monster", "mob"],
    variants=[("original", "Cliffjaw", "cliffjaw/original", ANY("extreme_hills", "stony_peaks", "jagged_peaks")),
              ("acaciacrest", "Acaciacrest", "cliffjaw/acaciacrest", T("savanna")),
              ("cinderback", "Cinderback", "cliffjaw/cinderback", T("mesa")),
              ("sandveil", "Sandveil", "cliffjaw/sandveil", T("desert"))],
    order=["cinderback", "sandveil", "acaciacrest", "original"],
    clips=dict(idle="idle", walk="walk", run="run", air_idle="glide", air_move="fly", hurt="hurt_ground", hurt_air="hurt_air",
               death="death_ground", death_air="death_air", takeoff="takeoff", land="land", warning="warning",
               attack="attack_ground", attack_air="attack_air", launch="cliff_launch"),
    flyer=True, spawn=dict(pop="monster", weight=2, herd=(1, 1), density=2, light=(0, 15),
        biomes=ANY("extreme_hills", "stony_peaks", "jagged_peaks", "savanna_plateau", "mesa", "desert")),
    loot=None)

species("sprucewarden", name="Sprucewarden", scale=0.8, box=(1.6, 2.2), health=40, speed=0.22,
    families=["wilds", "wilds_sprucewarden", "mob"],
    variants=[("sprucewarden", "Sprucewarden", "sprucewarden/original", None), ("armoured", "Armoured Sprucewarden", "sprucewarden/armoured", None)],
    random_variant=[4, 1], layer_material="default",
    clips=dict(idle="idle", walk="walk", run="hunt_trot", hurt="hit_reaction", death="death_collapse", sniff="snow_sniff",
               rest="resting", wake="wake", warning="threat_bellow", swipe="paw_swipe", bite="hunt_bite"),
    spawn=dict(pop="animal", weight=2, herd=(1, 1), density=2, light=(0, 15), biomes=ANY("taiga")),
    loot=None)

species("timberhorn", name="Timberhorn", scale=0.8, box=(1.3, 1.9), health=36, speed=0.22,
    families=["wilds", "wilds_timberhorn", "mob"],
    variants=[("timberhorn", "Timberhorn", "timberhorn/timberhorn", None)],
    clips=dict(idle="idle", walk="roam_walk", run="charge_gallop", hurt="hit_reaction", death="death_collapse", look="look_around",
               graze="graze", strip="strip_bark", warning="warning_stomp", windup="charge_windup", charge="charge_gallop", brake="charge_brake"),
    spawn=dict(pop="animal", weight=2, herd=(1, 2), density=3, light=(0, 15), biomes=ANY("taiga", "forest")),
    loot=None)

species("vinecrawler", name="Vinecrawler", scale=0.45, box=(2.2, 1.4), health=40, speed=0.24,
    families=["wilds", "wilds_vinecrawler", "monster", "mob"],
    variants=[("vinecrawler", "Vinecrawler", "vinecrawler/vinecrawler", None)], layer_material="default",
    clips=dict(idle="idle", walk="stalking_walk", hurt="hit_reaction", death="death_collapse", awaken="awakening",
               warning="threat_display", bite="bite_lunge", slam="root_slam"),
    spawn=dict(pop="monster", weight=8, herd=(1, 1), density=1, light=(0, 15), biomes=ANY("jungle", "bamboo")),
    loot=None)

species("vinecrawler_broodling", name="Vinecrawler Broodling", scale=1.0, box=(0.8, 0.5), health=12, speed=0.3,
    families=["wilds", "wilds_vinecrawler_broodling", "monster", "mob"],
    variants=[("broodling", "Broodling", "vinecrawler/broodling", None)], climb=True,
    clips=dict(idle="canopy_idle", walk="canopy_skitter", run="canopy_skitter", hurt="hit_reaction", death="wilt_collapse",
               freeze="freeze", resume="resume_stalk", pounce="canopy_pounce", bite="bite_snap"),
    spawn=None, loot=None)

ONLY = set(sys.argv[1:]) or set(SPECIES)

# Items that belong to the wildlife and landmark encounters (interim 16x16 icons until Codex's art; see the Codex handoff)
ITEMS = {"oni_heart": dict(name="Oni Heart", stack=1, pal=dict(o=(40, 10, 20), d=(120, 20, 50), m=(200, 50, 90), l=(250, 130, 170), c=(255, 210, 230)),
         mask=["................", "................", "....oo....oo....", "...odmo..odmo...", "..odmmmooommmo..", "..dmmlmmmmmmmdo.", "..dmlclmmmmmmdo.",
               "..dmmlmmmmmmmdo.", "...dmmmmmmmmdo..", "....dmmmmmmdo...", ".....dmmmmdo....", "......dmmdo.....", ".......ddo......", "........o.......",
               "................", "................"])}


def build_items():
    from PIL import Image
    lang, atlas = {}, {}
    for k, it in ITEMS.items():
        own = os.path.join(ROOT, "assets", "items", f"{k}.png"); dst = out(f"textures/items/wilds/{k}.png")
        if os.path.exists(own): shutil.copy(own, dst)
        else:
            im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
            for y, row in enumerate(it["mask"]):
                for x, ch in enumerate(row):
                    if ch in it["pal"]: im.putpixel((x, y), (*it["pal"][ch], 255))
            im.save(dst)
        atlas[f"wilds_{k}"] = {"textures": f"textures/items/wilds/{k}"}
        wj(os.path.join(BP, "items", f"{k}.json"), {"format_version": FMT, "minecraft:item": {"description": {"identifier": f"thewilds:{k}", "menu_category": {"category": "items"}},
           "components": {"minecraft:icon": f"wilds_{k}", "minecraft:display_name": {"value": f"item.thewilds:{k}.name"}, "minecraft:max_stack_size": it["stack"]}}})
        lang[f"item.thewilds:{k}.name"] = it["name"]
    from wilds_common import merge_atlas
    merge_atlas("item", atlas)
    return lang
CLIENT_MAT = {"default": "entity_alphatest", "glow": "entity_emissive_alpha"}


# ---------------------------------------------------------------- resource pack
def out(rel): p = os.path.join(RP, rel); os.makedirs(os.path.dirname(p), exist_ok=True); return p


def build_rp(key, sp):
    anims, sets, lengths, layer = {}, {}, {}, False
    hashes = {}
    for vk, _, f, _ in sp["variants"]:
        src = os.path.join(SCRATCH, f"{key}_{vk}.bbmodel")
        json.dump(flipped(json.load(open(os.path.join(ROOT, "assets", f + ".bbmodel")))), open(src, "w"))
        tex = [out(f"textures/entity/{key}/{vk}.png"), out(f"textures/entity/{key}/{vk}_layer1.png")]
        geos, an, _ = convert_layers(src, f"geometry.wilds_{key}_{vk}", "animation.x", tex)
        cubes = [c for g in geos for b in g["minecraft:geometry"][0]["bones"] for c in b["cubes"]]
        span = max(max(abs(c["origin"][i]), abs(c["origin"][i] + c["size"][i])) for c in cubes for i in (0, 2)) / 8 + 1
        top = max(c["origin"][1] + c["size"][1] for c in cubes) / 16 + 1
        for g in geos: g["minecraft:geometry"][0]["description"].update({"visible_bounds_width": round(span, 1), "visible_bounds_height": round(top, 1), "visible_bounds_offset": [0, round(top / 2, 1), 0]})
        wj(out(f"models/entity/{key}_{vk}.geo.json"), geos[0])
        if len(geos) > 1 and any(b["cubes"] for b in geos[1]["minecraft:geometry"][0]["bones"]):
            wj(out(f"models/entity/{key}_{vk}_layer1.geo.json"), geos[1]); layer = True
        elif os.path.exists(tex[1]): os.remove(tex[1])
        clips = {k.split(".")[-1]: v for k, v in an.items()}
        need = set(sp["clips"].values()); miss = need - set(clips)
        assert not miss, f"{key}/{vk}: missing clips {miss}"
        h = hashlib.md5(json.dumps({c: clips[c] for c in sorted(need)}, sort_keys=True).encode()).hexdigest()
        if h not in hashes:
            hashes[h] = vk
            for c in sorted(need): anims[f"animation.wilds_{key}.{vk}.{c}"] = clips[c]
        sets[vk] = hashes[h]
        for c in need: lengths[c] = round(clips[c]["animation_length"], 3)
    wj(out(f"animations/{key}.animation.json"), {"format_version": "1.8.0", "animations": anims}, indent=1)
    V = [v[0] for v in sp["variants"]]
    used = sorted(set(sets.values()))
    desc = {"identifier": f"thewilds:{key}", "materials": CLIENT_MAT,
            "textures": {vk: f"textures/entity/{key}/{vk}" for vk in V}, "geometry": {vk: f"geometry.wilds_{key}_{vk}" for vk in V},
            "animations": {**{f"{s}.{c}": f"animation.wilds_{key}.{s}.{bb}" for s in used for c, bb in sp["clips"].items()},
                           "ctrl": f"controller.animation.wilds.{key}"},
            "scripts": {"scale": str(sp["scale"]), "animate": ["ctrl"]},
            "render_controllers": [f"controller.render.wilds.{key}"], "spawn_egg": egg_colours(key)}
    if layer:
        for vk in V:
            if os.path.exists(out(f"models/entity/{key}_{vk}_layer1.geo.json")):
                desc["textures"][f"{vk}_l"] = f"textures/entity/{key}/{vk}_layer1"; desc["geometry"][f"{vk}_l"] = f"geometry.wilds_{key}_{vk}_layer1"
        # 0.0.39: the layer is only drawn for looks that have one (the plain Sprucewarden has none: device content log)
        withl = [i for i, vk in enumerate(V) if f"{vk}_l" in desc["geometry"]]
        desc["render_controllers"].append({f"controller.render.wilds.{key}_layer": " || ".join(f"q.variant == {i}" for i in withl)})
    wj(out(f"entity/{key}.entity.json"), {"format_version": "1.10.0", "minecraft:client_entity": {"description": desc}})
    # render controllers
    rcp = out("render_controllers/wilds.rc.json"); rc = json.load(open(rcp))
    rc["render_controllers"][f"controller.render.wilds.{key}"] = {"geometry": "Array.g[q.variant]", "materials": [{"*": "Material.default"}],
        "textures": ["Array.t[q.variant]"], "arrays": {"geometries": {"Array.g": [f"Geometry.{vk}" for vk in V]}, "textures": {"Array.t": [f"Texture.{vk}" for vk in V]}}}
    if layer:
        first = next(vk for vk in V if f"{vk}_l" in desc["geometry"])          # a look without a layer never reaches this
        lv = [vk if f"{vk}_l" in desc["geometry"] else first for vk in V]
        rc["render_controllers"][f"controller.render.wilds.{key}_layer"] = {"geometry": "Array.g[q.variant]", "materials": [{"*": f"Material.{sp.get('layer_material', 'glow')}"}],
            "textures": ["Array.t[q.variant]"], "arrays": {"geometries": {"Array.g": [f"Geometry.{vk}_l" for vk in lv]}, "textures": {"Array.t": [f"Texture.{vk}_l" for vk in lv]}}}
    wj(rcp, rc)
    # animation controller
    pick = lambda clip: [{f"{sets[vk]}.{clip}": f"q.variant == {i}"} for i, vk in enumerate(V)] if clip in sp["clips"] else []
    c = sp["clips"]; st = {}
    dead = [{"dead": "!q.is_alive"}]
    if not sp.get("always_air"):
        move = "q.modified_move_speed > 0.05"
        st["idle"] = {"animations": pick("idle"), "blend_transition": 0.25, "transitions": dead + [{"hurt": "q.hurt_time > 0"}] + ([{"takeoff": "q.mark_variant == 1"}] if sp.get("flyer") else []) +
                      [{f"mode{m}_in": f"q.mark_variant == {m}"} for m in sp.get("modes", {})] + [{"walk": move}]}
        st["walk"] = {"animations": pick("walk"), "blend_transition": 0.25, "transitions": dead + [{"hurt": "q.hurt_time > 0"}] + ([{"takeoff": "q.mark_variant == 1"}] if sp.get("flyer") else []) +
                      [{f"mode{m}_in": f"q.mark_variant == {m}"} for m in sp.get("modes", {})] + ([{"run": "q.modified_move_speed > 0.6"}] if "run" in c else []) + [{"idle": "!(" + move + ")"}]}
        if "run" in c: st["run"] = {"animations": pick("run"), "blend_transition": 0.2, "transitions": dead + [{"hurt": "q.hurt_time > 0"}, {"walk": "q.modified_move_speed <= 0.6"}]}
        st["hurt"] = {"animations": pick("hurt"), "transitions": dead + [{"idle": "q.all_animations_finished || q.hurt_time <= 0"}]}
        st["dead"] = {"animations": pick("death")}
    if sp.get("flyer") or sp.get("always_air"):
        back = "idle" if not sp.get("always_air") else None
        st["air"] = {"animations": [*pick("air_idle")], "blend_transition": 0.3,
                     "transitions": [{"dead_air": "!q.is_alive"}, {"hurt_air": "q.hurt_time > 0"}] + ([{"land": "q.mark_variant == 0"}] if back else []) +
                     [{f"mode{m}_in": f"q.mark_variant == {m}"} for m in sp.get("modes", {})] + [{"air_move": "q.modified_move_speed > 0.08"}]}
        st["air_move"] = {"animations": [*pick("air_move")], "blend_transition": 0.3,
                          "transitions": [{"dead_air": "!q.is_alive"}, {"hurt_air": "q.hurt_time > 0"}] + ([{"land": "q.mark_variant == 0"}] if back else []) +
                          [{f"mode{m}_in": f"q.mark_variant == {m}"} for m in sp.get("modes", {})] + [{"air": "q.modified_move_speed <= 0.08"}]}
        st["hurt_air"] = {"animations": pick("hurt_air"), "transitions": [{"dead_air": "!q.is_alive"}, {"air": "q.all_animations_finished || q.hurt_time <= 0"}]}
        st["dead_air"] = {"animations": pick("death_air")}
        if back:
            st["takeoff"] = {"animations": pick("takeoff"), "transitions": [{"dead_air": "!q.is_alive"}, {"air": "q.all_animations_finished"}]}
            st["land"] = {"animations": pick("land"), "transitions": [{"dead": "!q.is_alive"}, {"idle": "q.all_animations_finished"}]}
    home = "air" if sp.get("always_air") else "idle"
    for m, (loop, enter, leave) in sp.get("modes", {}).items():
        st[f"mode{m}_in"] = {"animations": pick(enter) if enter else [], "transitions": [{f"mode{m}": "q.all_animations_finished"}, {f"mode{m}_out": f"q.mark_variant != {m}"}]}
        st[f"mode{m}"] = {"animations": pick(loop), "blend_transition": 0.2,
                          "transitions": [{"dead_mode": "!q.is_alive"}] + ([{"hurt_mode": "q.hurt_time > 0"}] if "hurt_mode" in c else []) + [{f"mode{m}_out": f"q.mark_variant != {m}"}]}
        st[f"mode{m}_out"] = {"animations": pick(leave) if leave else [], "transitions": [{home: "q.all_animations_finished"}]}
        if "hurt_mode" in c: st["hurt_mode"] = {"animations": pick("hurt_mode"), "transitions": [{f"mode{m}": "q.all_animations_finished"}]}
        st["dead_mode"] = {"animations": pick("death_mode") or pick("death") or pick("death_air")}
    ac = {"initial_state": home, "states": st}
    wj(out(f"animation_controllers/{key}.ac.json"), {"format_version": "1.10.0", "animation_controllers": {f"controller.animation.wilds.{key}": ac}})
    for rel in (f"entity/{key}.entity.json", f"animation_controllers/{key}.ac.json"):
        assert "attack_time" not in open(out(rel)).read()
    return {"sets": [sets[vk] for vk in V], "lengths": lengths, "variants": V}


def egg_colours(key):
    h = hashlib.md5(key.encode()).digest()
    return {"base_color": "#%02x%02x%02x" % (h[0] // 2 + 40, h[1] // 2 + 40, h[2] // 2 + 40), "overlay_color": "#%02x%02x%02x" % (h[3] // 2 + 120, h[4] // 2 + 120, h[5] // 2 + 120)}


# ---------------------------------------------------------------- behavior pack
def build_bp(key, sp):
    V = sp["variants"]
    groups, events = {}, {}
    for i, (vk, *_ ) in enumerate(V):
        g = {"minecraft:variant": {"value": i}}
        if sp.get("loot"): g["minecraft:loot"] = {"table": f"loot_tables/entities/{key}_{vk}.json"}
        groups[f"thewilds:var_{vk}"] = g
        events[f"thewilds:var_{vk}"] = {"remove": {"component_groups": [f"thewilds:var_{x[0]}" for x in V if x[0] != vk]}, "add": {"component_groups": [f"thewilds:var_{vk}"]}}
    groups["thewilds:wild"] = {"minecraft:despawn": {"despawn_from_distance": {"min_distance": 40, "max_distance": 96}, "filters": {"test": "has_nametag", "value": False}}}
    groups["thewilds:keep"] = {"minecraft:persistent": {}}
    events["thewilds:keep"] = {"remove": {"component_groups": ["thewilds:wild"]}, "add": {"component_groups": ["thewilds:keep"]}}
    base = {
        "minecraft:type_family": {"family": sp["families"]},
        "minecraft:collision_box": {"width": sp["box"][0], "height": sp["box"][1]},
        "minecraft:health": {"value": sp["health"], "max": sp["health"]},
        "minecraft:jump.static": {},
        "minecraft:pushable": {"is_pushable": True, "is_pushable_by_piston": True},
        "minecraft:nameable": {},
        "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0},
        "minecraft:conditional_bandwidth_optimization": {},
        "minecraft:behavior.look_at_player": {"priority": 8, "look_distance": 6, "probability": 0.02},
        "minecraft:behavior.random_look_around": {"priority": 9},
    }
    if sp.get("panic"): base["minecraft:behavior.panic"] = {"priority": 1, "speed_multiplier": 1.4}
    # every mode group carries the whole movement set (removing a group strips its components outright)
    walk = lambda m: {"minecraft:mark_variant": {"value": m}, "minecraft:physics": {"has_gravity": True}, "minecraft:movement": {"value": sp["speed"]},
                      "minecraft:movement.basic": {},
                      **({"minecraft:navigation.climb": {"can_path_over_water": False, "avoid_water": True, "avoid_damage_blocks": True}, "minecraft:can_climb": {}} if sp.get("climb")
                         else {"minecraft:navigation.walk": {"can_path_over_water": False, "avoid_water": True, "avoid_damage_blocks": True}}),
                      "minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 1.0, "xz_dist": 8, "interval": 120},
                      "minecraft:behavior.float": {"priority": 0}}
    still = lambda m: {"minecraft:mark_variant": {"value": m}, "minecraft:physics": {"has_gravity": True}, "minecraft:movement.basic": {}, "minecraft:movement": {"value": 0},
                       "minecraft:navigation.walk": {}, "minecraft:behavior.float": {"priority": 0}}
    fly = lambda m: {"minecraft:mark_variant": {"value": m}, "minecraft:physics": {"has_gravity": False}, "minecraft:can_fly": {}, "minecraft:movement": {"value": sp["speed"]},
                     "minecraft:movement.hover": {}, "minecraft:flying_speed": {"value": sp.get("fly_speed", 0.3)},
                     "minecraft:navigation.hover": {"can_path_over_water": True, "can_sink": False, "can_pass_doors": False, "avoid_damage_blocks": True},
                     "minecraft:behavior.random_hover": {"priority": 6, "xz_dist": 8, "y_dist": 4, "y_offset": -1, "interval": 1, "hover_height": [1, 4]}}
    perch = lambda m: {"minecraft:mark_variant": {"value": m}, "minecraft:physics": {"has_gravity": False}, "minecraft:can_fly": {},
                       "minecraft:movement.hover": {}, "minecraft:flying_speed": {"value": 0}, "minecraft:movement": {"value": 0}, "minecraft:navigation.hover": {}}
    MODE_KEYS = ["thewilds:ground", "thewilds:air"] + [f"thewilds:mode_{m}" for m in sp.get("modes", {})]
    if sp.get("always_air"):
        groups["thewilds:air"] = fly(0)
        for m in sp.get("modes", {}): groups[f"thewilds:mode_{m}"] = perch(m)
    else:
        groups["thewilds:ground"] = walk(0)
        if sp.get("flyer"): groups["thewilds:air"] = fly(1)
        for m in sp.get("modes", {}): groups[f"thewilds:mode_{m}"] = still(m)
    for g in MODE_KEYS:
        if g in groups: events[g] = {"remove": {"component_groups": [x for x in MODE_KEYS if x != g and x in groups]}, "add": {"component_groups": [g]}}
    start = "thewilds:air" if sp.get("always_air") else "thewilds:ground"
    # look from the biome: first matching filter in `order` (each entry also excludes the earlier ones)
    seq, earlier = [], []
    order = sp.get("order") or [v[0] for v in V]
    byk = {v[0]: v for v in V}
    if sp.get("random_variant"):
        seq.append({"randomize": [{"weight": w, "add": {"component_groups": [f"thewilds:var_{V[i][0]}"]}} for i, w in enumerate(sp["random_variant"])]})
    else:
        for vk in order:
            f = byk[vk][3]
            if f is None: continue
            cond = {"all_of": [f] + [{"none_of": [e]} for e in earlier]} if earlier else f
            seq.append({"filters": cond, "add": {"component_groups": [f"thewilds:var_{vk}"]}}); earlier.append(f)
        seq.append({"filters": {"none_of": earlier} if earlier else {"test": "is_family", "value": "wilds"}, "add": {"component_groups": [f"thewilds:var_{order[-1]}" if earlier else f"thewilds:var_{V[0][0]}"]}})
    seq.append({"add": {"component_groups": ["thewilds:wild", start]}})
    events["minecraft:entity_spawned"] = {"sequence": seq}
    # spawned by a script at a chosen look: thewilds:spawn_<variant> (no biome pick, kept)
    for vk, *_ in V:
        events[f"thewilds:spawn_{vk}"] = {"add": {"component_groups": [f"thewilds:var_{vk}", "thewilds:keep", start]}}
    ent = {"format_version": FMT, "minecraft:entity": {"description": {"identifier": f"thewilds:{key}", "is_spawnable": True, "is_summonable": True},
           "component_groups": groups, "components": base, "events": events}}
    wj(os.path.join(BP, "entities", f"{key}.json"), ent)
    if sp.get("spawn"):
        s = sp["spawn"]
        bf = s["biomes"]
        if s.get("exclude"): bf = {"all_of": [bf] + [NOT(t) for t in s["exclude"]]}
        cond = {"minecraft:spawns_on_surface": {}, "minecraft:brightness_filter": {"min": s["light"][0], "max": s["light"][1], "adjust_for_weather": True},
                "minecraft:weight": {"default": s["weight"]}, "minecraft:herd": {"min_size": s["herd"][0], "max_size": s["herd"][1]},
                "minecraft:density_limit": {"surface": s["density"]}, "minecraft:biome_filter": bf}
        conds = [cond]
        if s.get("underground"):
            u = {k: v for k, v in cond.items() if k != "minecraft:spawns_on_surface"}; u["minecraft:spawns_underground"] = {}
            u["minecraft:density_limit"] = {"underground": s["density"]}; conds.append(u)
        wj(os.path.join(BP, "spawn_rules", f"{key}.json"), {"format_version": "1.8.0", "minecraft:spawn_rules": {
            "description": {"identifier": f"thewilds:{key}", "population_control": s["pop"]}, "conditions": conds}})
    if sp.get("loot"):
        for vk, *_ in V:
            pools = [{"rolls": 1, "conditions": [{"condition": "killed_by_player"}], "entries": [{"type": "item", "name": i, "weight": 1,
                      "functions": [{"function": "set_count", "count": {"min": a, "max": b}}]}]} for i, a, b in sp["loot"](vk)]
            wj(os.path.join(BP, "loot_tables", "entities", f"{key}_{vk}.json"), {"pools": pools})
    lang = {f"entity.thewilds:{key}.name": sp["name"], f"item.spawn_egg.entity.thewilds:{key}.name": f"{sp['name']} Spawn Egg"}
    return lang


if __name__ == "__main__":
    os.makedirs(SCRATCH, exist_ok=True)
    data_p = os.path.join(BP, "scripts", "wildlife_data.js")
    data = {}
    if os.path.exists(data_p):
        txt = open(data_p).read(); data = json.loads(txt[txt.index("{"):txt.rindex("}") + 1])
    lang = {}
    for key, sp in SPECIES.items():
        if key not in ONLY: continue
        info = build_rp(key, sp)
        lang.update(build_bp(key, sp))
        data[key] = {**info, "names": [v[1] for v in sp["variants"]], "clips": sp["clips"]}
        print(f"{key}: {len(sp['variants'])} look(s), {len(set(info['sets']))} animation set(s)")
    lang.update(build_items())
    merge_lang(lang)
    with open(data_p, "w") as f:
        f.write("// Generated by tools/wildlife_build.py: per species, each variant's animation set and the clip lengths (s).\n")
        f.write("export const WILD = " + json.dumps(dict(sorted(data.items())), indent=1, sort_keys=True) + ";\n")
    shutil.rmtree(SCRATCH, ignore_errors=True)
