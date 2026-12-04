#!/bin/bash
# Builds dist/TheWilds_v<version>.mcaddon from TheWilds_BP and TheWilds_RP (version read from the BP manifest).
# Linux twin of package.ps1. Zip entries use forward slashes (Android and Switch need them).
cd "$(dirname "$0")/.." && python3 tools/check_pack.py | tail -1 && python3 -I - <<'EOF'
import json, os, zipfile
ver = ".".join(str(x) for x in json.load(open("TheWilds_BP/manifest.json"))["header"]["version"])
os.makedirs("dist", exist_ok=True)
out = f"dist/TheWilds_v{ver}.mcaddon"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for pack in ("TheWilds_BP", "TheWilds_RP"):
        for base, _, names in os.walk(pack):
            for n in sorted(names):
                p = os.path.join(base, n)
                z.write(p, p.replace(os.sep, "/"))
print(f"Built {out} ({os.path.getsize(out) // 1024} KB)")
EOF
