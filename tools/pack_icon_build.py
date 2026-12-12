"""Builds the two pack icons (0.0.43): TheWilds_RP/pack_icon.png and TheWilds_BP/pack_icon.png (256 x 256, the Marketplace
listing size). Composed only from Codex's existing item icons (scaled with nearest-neighbour, never redrawn) on a generated
dusk-forest backdrop, with "THE WILDS" in a small built-in pixel font (no system fonts needed). Deterministic: running it
twice changes nothing. Interim art: swap in Codex's own key art (same file names) whenever it exists.
Usage: python3 tools/pack_icon_build.py
"""
import os
from PIL import Image, ImageDraw, ImageFilter
from wilds_common import ROOT, RP, BP

ICONS = f"{RP}/textures/items/wilds"
GLYPH = {  # 5 x 7
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "I": ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
}


def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def text(img, s, x, y, px, col, shadow):
    d = ImageDraw.Draw(img)
    for pass_, c, off in ((0, shadow, px), (1, col, 0)):
        cx = x
        for ch in s:
            if ch == " ": cx += 3 * px; continue
            for r, row in enumerate(GLYPH[ch]):
                for q, bit in enumerate(row):
                    if bit == "1": d.rectangle([cx + q * px + off, y + r * px + off, cx + (q + 1) * px - 1 + off, y + (r + 1) * px - 1 + off], fill=c)
            cx += 6 * px


def build():
    S = 256
    img = Image.new("RGB", (S, S))
    px = img.load()
    for y in range(S):                                   # dusk sky: deep teal at the top to warm amber at the horizon
        t = y / 170
        c = lerp((14, 30, 38), (214, 140, 70), min(1, t) ** 1.6) if y < 170 else (20, 38, 26)
        for x in range(S): px[x, y] = c
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))       # a warm halo behind the lantern
    ImageDraw.Draw(glow).ellipse([48, 40, 208, 200], fill=(255, 190, 90, 120))
    img = Image.alpha_composite(img.convert("RGBA"), glow.filter(ImageFilter.GaussianBlur(26)))
    d = ImageDraw.Draw(img)
    for base, col, h in ((176, (22, 52, 36), 40), (192, (14, 36, 26), 34)):   # two ridges of pines
        for x in range(0, S, 10):
            top = base - h + ((x * 37) % 23)
            d.polygon([(x - 9, base + 8), (x + 5, top), (x + 19, base + 8)], fill=col)
        d.rectangle([0, base + 6, S, S], fill=col)
    def put(name, size, x, y):
        im = Image.open(f"{ICONS}/{name}").convert("RGBA")
        im = im.resize((im.width * size // im.width * (size // im.width) if False else size, size), Image.NEAREST)
        sh = Image.new("RGBA", im.size, (0, 0, 0, 0)); sh.paste((0, 0, 0, 110), mask=im.split()[3])
        img.alpha_composite(sh, (x + 4, y + 5)); img.alpha_composite(im, (x, y))
    put("armour/frost_lynx_silver_helmet.png", 96, 14, 96)      # a Frost Lynx helm, a lit Hearth lantern, a Thorn Druid hood
    put("armour/thorn_druid_helmet.png", 96, 146, 96)
    put("kindle_lantern_hearth_lit.png", 128, 64, 52)
    text(img, "THE WILDS", 25, 210, 4, (252, 232, 170, 255), (30, 20, 10, 255))
    return img.convert("RGB")


if __name__ == "__main__":
    out = build()
    for pack in (RP, BP):
        out.save(f"{pack}/pack_icon.png", optimize=False, compress_level=9)
    print("pack icons: 256x256 written to both packs")
