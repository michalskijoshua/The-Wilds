"""Codex's Phase II sounds (v0.0.34 delivery, 2 Dec 2026) -> TheWilds_RP/sounds/sound_definitions.json and sounds.json.
Reads docs/codex/sound-cues.json (Codex's cue list: event id, files, volume, pitch, range). Idempotent: entries it owns are
rewritten, every other entry is kept as it is. Hurt, death, ambient and step sounds play by themselves (sounds.json
entity events); the rest are played by the scripts at their animation moments (scripts/core/fight.js `sfx` fields,
wildlife.js, landmarks/*.js).
"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP = os.path.join(ROOT, "TheWilds_RP")
CUES = json.load(open(os.path.join(ROOT, "docs", "codex", "sound-cues.json")))
HOSTILE = {"cliffjaw", "vinecrawler", "broodling", "oni_cairn"}
ENTITY = {"carapex": "thewilds:carapex", "gloom_moth": "thewilds:gloom_moth", "shelltortoise": "thewilds:shelltortoise", "tumbletusk": "thewilds:tumbletusk",
          "cliffjaw": "thewilds:cliffjaw", "sprucewarden": "thewilds:sprucewarden", "timberhorn": "thewilds:timberhorn", "vinecrawler": "thewilds:vinecrawler",
          "broodling": "thewilds:vinecrawler_broodling"}
AUTO = {"ambient": "ambient", "hurt": "hurt", "death": "death"}            # cue -> entity sound event
STEP = {"skitter": 0.5}                                                   # cue -> step event at this volume


def jload(p, dflt):
    return json.load(open(p)) if os.path.exists(p) else dflt


def jsave(p, d):
    txt = json.dumps(d, indent=2) + "\n"
    if not os.path.exists(p) or open(p).read() != txt:
        open(p, "w").write(txt)


defs_p = os.path.join(RP, "sounds", "sound_definitions.json")
defs = jload(defs_p, {"format_version": "1.20.20", "sound_definitions": {}})
sd = defs["sound_definitions"]
for cue, c in sorted(CUES.items()):
    sp = cue.split(".")[1]
    sd[cue] = {"category": "hostile" if sp in HOSTILE else "neutral", "max_distance": float(c["recommended_range_blocks"]), "min_distance": 1.0,
               "sounds": [{"name": f["sound_name"], "volume": round(c["recommended_volume"], 2), "pitch": 1.0} for f in c["files"]]}
# Codex's weapon sounds (v0.0.36 delivery, 2 Dec 2026): docs/codex/weapon-sound-cues.json; played by scripts/weapons.js
WCUES = jload(os.path.join(ROOT, "docs", "codex", "weapon-sound-cues.json"), {})
for cue, c in sorted(WCUES.items()):
    sd[cue] = {"category": "player", "max_distance": float(c.get("suggested_max_distance", 16)), "min_distance": 1.0,
               "sounds": [{"name": n, "volume": 0.8, "pitch": 1.0} for n in c["sounds"]]}
jsave(defs_p, defs)

snd_p = os.path.join(RP, "sounds.json")
snd = jload(snd_p, {"entity_sounds": {"entities": {}}})
ents = snd.setdefault("entity_sounds", {}).setdefault("entities", {})
for sp, eid in ENTITY.items():
    ev = {}
    for cue in CUES:
        s, kind = cue.split(".")[1], cue.split(".")[2]
        if s != sp: continue
        if kind in AUTO: ev[AUTO[kind]] = cue
        if kind in STEP: ev["step"] = {"sound": cue, "volume": STEP[kind]}
    if ev: ents[eid] = {"volume": 1.0, "pitch": [0.96, 1.04], "events": ev}
jsave(snd_p, snd)
print(f"{len(CUES)} creature cues, {len(WCUES)} weapon cues; entity sounds for {', '.join(ENTITY)}")
