# Codex handoff: Kindlesprite and the Bonded Lantern (The Wilds 0.0.25, 30 Nov 2026)

The Kindlesprite and its lantern are now playable with **interim art**. This lists what Codex should model and
animate so the interim pieces can be replaced. Claude owns gameplay and wiring; deliver files and clip names only.

## What is in the game now

| Piece | Status | Source |
|---|---|---|
| Kindlesprite models, 5 variants | **In use** (your models, unchanged) | `assets/kindlesprite/kindlesprite_<variant>.bbmodel` |
| Base + "Details" textures | In use; Details drawn as an emissive layer (`entity_emissive_alpha`) | same files |
| Clips: idle_float, float_bob, drift_travel, gather_light, protective_aura_pulse, friendly_greeting, startled_retreat, hurt, death_lights_out | In use | same files |
| Bonded lantern block (standing + hanging) | **Interim**: plain 6 x 9 x 6 box lantern, 16 x 16 textures | `tools/kindlesprite_build.py` |
| Lantern item icons (10) | **Interim**: shrunk block texture | PixelLab prompts already exist (Phase II doc) |

Variant order everywhere (`q.variant`): 0 **Hearth** (the "Original"), 1 Autumn, 2 Frost, 3 Verdant, 4 Umbral.
In-game scale is 0.5 of the Blockbench model (the full model, motes included, is about 3 blocks wide). Tell Claude if
another size is intended.

## 1. Bonded lantern block model (needed)

One shared geometry, five colourways, two states each.
- **Standing** and **hanging** versions (hanging hangs from a ceiling block by a short chain/loop). Fits inside one
  block; roughly vanilla lantern size or a little larger (6-8 px wide).
- **Lit** (sprite inside): the sprite or its flame clearly visible behind the glass; glass/flame pixels meant to glow.
- **Empty** (sprite out): same frame, dark glass, a small ember so the variant colour still reads.
- Colours: match each sprite's own palette (the PixelLab lantern prompts list hex guides per variant).
- Deliver: `kindle_lantern.geo.json`, `kindle_lantern_hanging.geo.json` (identifiers
  `geometry.wilds_kindle_lantern` / `geometry.wilds_kindle_lantern_hanging`), and 10 textures
  `kindle_lantern_<variant>_lit.png` / `kindle_lantern_<variant>_empty.png`, all the same UV layout.
  Optional: a separate glow texture per state if you want emissive pixels on the block.

## 2. Sprite animations (needed)

Existing clips stay. Add these to **all five** models (same bone names, so one set of clips works for all):

| Clip name | Length | Plays when | Notes |
|---|---|---|---|
| `enter_lantern` | 1.5-2 s, once | A wild sprite bonds with a lantern, or a sprite is called back | Shrinks and spirals down into a point about 0.6 blocks below and in front of its root; end fully scaled to ~0 |
| `exit_lantern` | 1-1.5 s, once | Released from its lantern | Reverse: pops out small, unfolds to full size |
| `follow_drift` | loop | Following the player holding its lantern | A tilted, eager version of drift_travel |
| `anchored_idle` | loop | Staying near its placed lantern | Slow lazy orbit/hover; lights dimmer than idle_float |
| `ability_hearth_ward` | ~1 s, once | Hearth pushes monsters away (every 2 s when monsters are near) | Can reuse protective_aura_pulse if you prefer; then just say so |
| `ability_autumn_harvest` | ~1.5 s, once | Autumn nudges nearby crops to grow | Leaves/sparks drifting down from its lamps |
| `ability_frost_chill` | ~1 s, once | Frost slows monsters | A cold exhale/flare outward |
| `ability_verdant_mend` | ~1.5 s, once | Verdant gives nearby players Regeneration | Soft open-armed glow |
| `ability_umbral_lure` | ~1.5 s, once | Umbral draws monsters in from 16 blocks | Dark beckoning pulse; it is *meant* to look ominous |

Mark a keyframe or tell Claude the time where the effect "lands" in each ability clip, so particles line up.

## 3. Optional polish

- **Sounds**: soft chime idle, entering/leaving the lantern, one cue per ability. Plain .ogg files are enough.
- **Particles**: abilities currently use vanilla particles (flames, crop growth, snowflakes, happy villager, soul).
  Custom particle files per variant would be a nice upgrade; name them `wilds:kindle_<variant>_<ability>`.
- **Selective glow test** (Phase II prototype A): the Details layer already renders emissive; please check it on a
  real client in a dark cave and report anything that glows that shouldn't.

## Delivery

Put files under `assets/kindlesprite/lantern/` and `assets/kindlesprite/clips/` (or updated .bbmodel files with the
new clips added), then hand back the clip names and lengths. Claude re-runs `tools/kindlesprite_build.py`.
No gameplay changes are needed from Codex; behaviour and abilities are in `TheWilds_BP/scripts/kindlesprite.js`.
