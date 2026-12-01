"""Shared helpers for The Wilds build tools (0.0.33).
Every tool writes JSON the same way (2-space indent, newline at the end) and updates the shared files
(en_US.lang, item_texture.json, terrain_texture.json) in place, so running any tool twice changes nothing.
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP = os.path.join(ROOT, "TheWilds_RP")
BP = os.path.join(ROOT, "TheWilds_BP")
LANG = os.path.join(RP, "texts", "en_US.lang")


def write_json(path, data, indent=2):
    """Writes JSON with a trailing newline, creating folders as needed."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(data, f, indent=indent)
        f.write("\n")


def merge_lang(entries, path=LANG):
    """Sets each key=value in the lang file: existing keys keep their line, new keys go at the end."""
    lines = open(path).read().splitlines() if os.path.exists(path) else []
    at = {l.split("=", 1)[0]: n for n, l in enumerate(lines) if "=" in l}
    for k, v in entries.items():
        if k in at: lines[at[k]] = f"{k}={v}"
        else: at[k] = len(lines); lines.append(f"{k}={v}")
    with open(path, "w") as f: f.write("\n".join(lines) + "\n")


def merge_atlas(kind, entries):
    """kind 'item' or 'terrain': adds or replaces texture_data entries in the matching atlas."""
    path = os.path.join(RP, "textures", f"{kind}_texture.json")
    data = json.load(open(path))
    data["texture_data"].update(entries)
    write_json(path, data)
