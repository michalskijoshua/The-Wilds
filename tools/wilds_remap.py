"""Moves every The Wilds content id from the `wilds:` namespace to the creator-unique `thewilds:` (0.0.43, Marketplace).

Rewrites the sources in place (pack files, build tools, tests), so every tool keeps writing the new ids.
Idempotent: `thewilds:` never matches again. Binary files are skipped.
KEPT as `wilds:` on purpose: the four script events that are a contract with Guilds+ (they listen for these names):
  wilds:guilds_hello  wilds:companions  wilds:recall  wilds:guilds_diplomacy
(Guilds+'s own replies are named guilds:wilds_hello / _companions / _recall and never matched `wilds:`.)
Usage: python3 tools/wilds_remap.py          (python3 tools/wilds_remap.py --check lists what is left)
"""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = ("guilds_hello", "companions", "recall", "guilds_diplomacy")
PAT = re.compile(r"(?<![A-Za-z0-9_])wilds:(?!(?:%s)(?![A-Za-z0-9_]))" % "|".join(KEEP))
SKIP_DIRS = {".git", "dist", "node_modules", "__scratch__", "__pycache__"}
TEXT = (".json", ".js", ".mjs", ".py", ".sh", ".ps1", ".lang", ".md", ".txt", ".mcfunction", ".material", ".bbmodel")
ROOTS = ["TheWilds_BP", "TheWilds_RP", "tools", "CLAUDE.md", "assets/phase_ii/asset_mapping.json"]


def files():
    for r in ROOTS:
        p = os.path.join(ROOT, r)
        if os.path.isfile(p): yield p; continue
        for base, dirs, names in os.walk(p):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for n in names:
                if n.endswith(TEXT) and os.path.join(base, n) != os.path.abspath(__file__): yield os.path.join(base, n)


def main(check=False):
    changed = left = 0
    for p in files():
        try: s = open(p, encoding="utf-8").read()
        except UnicodeDecodeError: continue
        n = PAT.sub("thewilds:", s)
        if check:
            left += len(PAT.findall(s))
        elif n != s:
            open(p, "w", encoding="utf-8").write(n); changed += 1
    print(f"wilds_remap: {left} left" if check else f"wilds_remap: {changed} file(s) rewritten")
    return 1 if (check and left) else 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv))
