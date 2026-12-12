"""Sets The Wilds version everywhere it is written (0.0.33): both manifests (header, modules, the BP's dependency on
the RP) and VERSION in scripts/core/util.js.  Usage: python3 tools/set_version.py 0.0.33
"""
import json, re, sys
from wilds_common import BP, RP, write_json

ver = sys.argv[1]
v = [int(x) for x in ver.split(".")]
assert len(v) == 3, "version like 0.0.33"
rp_uuid = json.load(open(f"{RP}/manifest.json"))["header"]["uuid"]
bp_uuid = json.load(open(f"{BP}/manifest.json"))["header"]["uuid"]
for pack, kind in ((BP, "BP"), (RP, "RP")):
    m = json.load(open(f"{pack}/manifest.json"))
    m["header"]["version"] = v
    m["header"]["name"] = f"The Wilds ({kind}) {ver}"
    m["header"]["description"] = "The Wilds: creatures, companions and wonders. Works alone; Guilds+ support is optional."
    for mod in m.get("modules", []): mod["version"] = v
    if kind == "RP":
        m["capabilities"] = ["pbr"]     # Vibrant Visuals: without it a Realm/world turns VV off (0.0.41)
        m["header"]["pack_scope"] = "world"                       # 0.0.43: Marketplace guideline
        m["dependencies"] = [{"uuid": bp_uuid, "version": v}]     # each pack depends on the other (0.0.43)
    for dep in m.get("dependencies", []):
        if dep.get("uuid") == rp_uuid: dep["version"] = v
    write_json(f"{pack}/manifest.json", m)
p = f"{BP}/scripts/core/util.js"
s = open(p).read()
s = re.sub(r'export const VERSION = "[^"]*";', f'export const VERSION = "{ver}";', s)
open(p, "w").write(s)
print(f"The Wilds {ver}")
