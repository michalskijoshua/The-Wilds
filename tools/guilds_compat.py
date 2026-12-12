"""Static compatibility check: The Wilds next to a Guilds+ build (0.0.33).
Usage: python3 tools/guilds_compat.py <Guilds+ build folder holding BP/ and RP/>
       (Guilds+: NO_PACKAGE=1 python3 tools/combine.py writes build/BP and build/RP)
Checks, and exits 1 if any problem is found:
  1. the same identifier defined by both packs (entities, items, blocks, recipes, spawn rules, client entities,
     attachables, geometry, animations, animation/render controllers, particles, sound events)
  2. the same file path in both packs (one pack's file would hide the other's), except files Bedrock merges
  3. crafting recipes that take exactly the same ingredients (the game keeps both and shows either)
  4. the same vanilla definition overridden by both packs
  5. lang keys both packs set to different text
  6. every Guilds+ name The Wilds relies on still exists (guard ids, families and stop event, crop blocks)
"""
import glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WILDS = {"BP": f"{ROOT}/TheWilds_BP", "RP": f"{ROOT}/TheWilds_RP"}
MERGED = {"manifest.json", "pack_icon.png", "texts/en_US.lang", "texts/languages.json", "textures/item_texture.json",
          "textures/terrain_texture.json", "textures/flipbook_textures.json", "sounds.json", "sounds/sound_definitions.json",
          "blocks.json", "biomes_client.json", "loot_tables/empty.json"}


def load(path):
    try:
        with open(path, encoding="utf-8-sig") as f: return json.load(f)
    except Exception:
        try:   # Bedrock allows // comments
            with open(path, encoding="utf-8-sig") as f: return json.loads(re.sub(r"^\s*//.*$", "", f.read(), flags=re.M))
        except Exception: return None


def files(base):
    return {os.path.relpath(p, base).replace(os.sep, "/") for p in glob.glob(f"{base}/**/*", recursive=True) if os.path.isfile(p)}


def ids(base, kind):
    """identifier -> file, for one kind of definition."""
    out = {}
    for rel in files(base):
        if not rel.endswith(".json"): continue
        d = load(f"{base}/{rel}")
        if not isinstance(d, dict): continue
        for key, body in d.items():
            if not isinstance(body, dict): continue
            if kind == "def" and key in ("minecraft:entity", "minecraft:item", "minecraft:block", "minecraft:spawn_rules",
                                         "minecraft:client_entity", "minecraft:attachable", "particle_effect"):
                i = body.get("description", {}).get("identifier")
                if i: out.setdefault((key, i), rel)
            elif kind == "def" and key.startswith("minecraft:recipe"):
                i = body.get("description", {}).get("identifier")
                if i: out.setdefault(("recipe", i), rel)
            elif kind == "def" and key == "minecraft:geometry" and isinstance(body, list):
                pass
            elif kind == "def" and key in ("animations", "animation_controllers", "render_controllers"):
                for i in body: out.setdefault((key, i), rel)
        if kind == "def" and isinstance(d.get("minecraft:geometry"), list):
            for g in d["minecraft:geometry"]:
                i = g.get("description", {}).get("identifier")
                if i: out.setdefault(("geometry", i), rel)
        if kind == "def" and rel == "sounds/sound_definitions.json":
            for i in d.get("sound_definitions", {}): out.setdefault(("sound", i), rel)
    return out


def recipes(base):
    out = []
    for rel in files(base):
        if not rel.endswith(".json"): continue
        d = load(f"{base}/{rel}")
        if not isinstance(d, dict): continue
        for key, r in d.items():
            if not key.startswith("minecraft:recipe_") or not isinstance(r, dict): continue
            if "crafting_table" not in r.get("tags", []): continue
            name = r.get("description", {}).get("identifier", rel)
            item = lambda x: x.get("item") or f"tag:{x.get('tag')}" if isinstance(x, dict) else str(x)
            if key == "minecraft:recipe_shapeless":
                sig = ("shapeless", tuple(sorted(f"{item(x)}x{x.get('count', 1) if isinstance(x, dict) else 1}" for x in r.get("ingredients", []))))
            elif key == "minecraft:recipe_shaped":
                keys = {k: item(v) for k, v in r.get("key", {}).items()}
                rows = [row for row in r.get("pattern", [])]
                sig = ("shaped", tuple("".join(keys.get(c, c) + "|" for c in row) for row in rows))
            else: continue
            out.append((sig, name))
    return out


def lang(base):
    p = f"{base}/texts/en_US.lang"
    if not os.path.exists(p): return {}
    out = {}
    for l in open(p, encoding="utf-8-sig").read().splitlines():
        l = l.split("\t#", 1)[0].strip()
        if "=" in l and not l.startswith("#"): k, v = l.split("=", 1); out[k] = v
    return out


def main(gdir):
    guilds = {"BP": f"{gdir}/BP", "RP": f"{gdir}/RP"}
    for k, v in guilds.items():
        if not os.path.isdir(v): sys.exit(f"no {v} (build Guilds+ first: NO_PACKAGE=1 python3 tools/combine.py)")
    problems, notes = [], []
    for side in ("BP", "RP"):
        w, g = ids(WILDS[side], "def"), ids(guilds[side], "def")
        for k in sorted(set(w) & set(g)):
            (notes if k[1].startswith("minecraft:") else problems).append(f"{side} {k[0]} {k[1]}: Wilds {w[k]} / Guilds+ {g[k]}")
        for rel in sorted((files(WILDS[side]) & files(guilds[side])) - MERGED):
            if rel.startswith("scripts/"): continue                       # each pack's scripts are its own modules
            problems.append(f"{side} same file path {rel}: one pack hides the other's")
    wr, gr = recipes(WILDS["BP"]), recipes(guilds["BP"])
    gsig = {}
    for sig, n in gr: gsig.setdefault(sig, []).append(n)
    for sig, n in wr:
        if sig in gsig: problems.append(f"recipe {n} takes the same ingredients as Guilds+ {', '.join(gsig[sig])}")
    wl, gl = lang(WILDS["RP"]), lang(guilds["RP"])
    for k in sorted(set(wl) & set(gl)):
        if wl[k] != gl[k]: problems.append(f"lang {k}: Wilds '{wl[k]}' / Guilds+ '{gl[k]}'")
    # 6. the Guilds+ names The Wilds relies on (scripts/core/integration.js, tusk/*, core/crops.js)
    gbp = ids(guilds["BP"], "def")
    # 0.0.43: Guilds+ 0.9.46 moved to one namespace (guildsplus:); The Wilds accepts the old names (0.9.45 and older) and the new.
    ns = next((n for n in ("guildsplus", "guilds") if ("minecraft:entity", f"{n}:merc_archer") in gbp), None)
    crop = next((c for c in ("guildsplus:crop_corn", "guilds_farming:crop_corn") if ("minecraft:block", c) in gbp), None)
    if not ns: problems.append("Guilds+ defines neither guildsplus:merc_archer nor guilds:merc_archer (The Wilds uses it)")
    if not crop: problems.append("Guilds+ defines neither guildsplus:crop_corn nor guilds_farming:crop_corn (The Wilds uses it)")
    for m in ("merc_archer", "merc_crossbowman"):
        if not ns: break
        rel = gbp.get(("minecraft:entity", f"{ns}:{m}"))
        if not rel: problems.append(f"Guilds+ no longer defines {ns}:{m} (The Wilds uses it)"); continue
        text = open(f"{guilds['BP']}/{rel}").read()
        if f'"{ns}:stop"' not in text: problems.append(f"{ns}:{m} has no {ns}:stop event (howdah crew uses it)")
        if '"ironhome_mercenary"' not in text: problems.append(f"{ns}:{m} lost the ironhome_mercenary family (crew checks use it)")
    if crop:
        age = crop.split(":")[0] + ":age"
        if age not in open(f"{guilds['BP']}/{gbp[('minecraft:block', crop)]}").read(): problems.append(f"{crop} has no {age} growth state (Kindlesprites use it)")
    print(f"Guilds+ names in use: {ns}:merc_*, {crop}")
    scripts = " ".join(open(p, encoding="utf-8", errors="ignore").read() for p in glob.glob(f"{guilds['BP']}/scripts/**/*.js", recursive=True))
    for tag in ("ih_merc:", "guilds_member:"):
        if tag not in scripts: problems.append(f"Guilds+ scripts no longer write the {tag}<id> tag (The Wilds reads it)")
    print(f"Guilds+ build: {gdir}")
    for n in notes: print(f"  note (both override a vanilla definition): {n}")
    for p in problems: print(f"  PROBLEM {p}")
    print(f"{len(problems)} problem(s), {len(notes)} note(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "/home/user/GuildsPlus/build"))
