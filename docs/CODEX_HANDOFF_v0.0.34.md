# THE WILDS v0.0.34 | Codex Asset Handoff — Phase II waves 1-6

1 December 2026. Repository michalskijoshua/The-Wilds, branch `ccr-e94890c9-kkkto4`, build 0.0.34. Existing consolidated
queue (still valid for its open items): https://docs.google.com/document/d/17QxIg6UVcvwgg1ngznasRHBXc_qd-8JkUMOmZ0dkLy4/edit
This document only lists what 0.0.34 needs. **No new models or clips are needed**: every creature and armour set uses
the delivered .bbmodel files and clips as they are. Claude does the gameplay and wiring; Codex delivers files only.

**0.0.36: DELIVERED and wired** (Drive Deliveries/v0.0.34: 78 sprites, 106 sounds, 3 particles). Next: `docs/CODEX_HANDOFF_v0.0.36.md`.

Status words: READY (asked now, the game uses an interim stand-in), BLOCKING (the feature can't work without it: none
this time), OPTIONAL (nice to have), DELIVERED / VERIFIED (filled in when they arrive and are checked).

**Evidence the assets don't exist yet:** the repository builds interim 16x16 pixel icons for these items
(`tools/armour_build.py`, `tools/wildlife_build.py`); a Drive search for scute, membrane, weave, plate, thornweave and
oni_heart PNGs found nothing; the library's Mob Inventory lists no sound files for the new creatures; the creatures use
vanilla sounds or none.

## How to deliver
- One Drive folder: `The Wilds - Models/Deliveries/v0.0.34` with the files below and a `mapping.json` (source name ->
  destination path), a contact sheet PNG, and for sounds an attribution/licence note.
- Inventory sprites: **32 x 32 RGBA PNG, transparent background, 1-2 px margin, readable at 16 x 16**, palette taken
  from the matching model texture (hex values below). File name = the item id without `wilds:`.
- Destination: `assets/armour/<set>/icons/<name>.png` (armour, its material) or `assets/items/<name>.png` (others).
  The build tools pick them up automatically (no code change), atlas keys stay `wilds_<name>`.

## 1. Armour inventory sprites (READY, 77 sprites)
For each set: helmet, chestplate, leggings, boots (+ its material where listed). Silhouettes like vanilla armour icons,
showing each set's own shapes (capes visible on the chestplate for the Tier IV sets, wings folded on Carapax).

| Set (ids `wilds:<set>_helmet/chestplate/leggings/boots`) | Material sprite | Main colours (from the texture) | Folder |
|---|---|---|---|
| carapax_original | carapex_scute_original | #507070 #307070 #303030 (navy, petrol teal) | assets/armour/carapax_original/icons |
| carapax_cloverwing | carapex_scute_cloverwing | #305030 #507050 #303030 | assets/armour/carapax_cloverwing/icons |
| carapax_duneglass | carapex_scute_duneglass | #907050 #B09070 #303030 | assets/armour/carapax_duneglass/icons |
| carapax_sunband | carapex_scute_sunband | #705030 #503030 #303030 | assets/armour/carapax_sunband/icons |
| carapax_moonwing | carapex_scute_moonwing | #303070 #5050B0 (indigo, violet) | assets/armour/carapax_moonwing/icons |
| carapax_emberback | carapex_scute_emberback | #703030 #903030 (wine, crimson) | assets/armour/carapax_emberback/icons |
| carapax_mossback | carapex_scute_mossback | #505030 #707030 (olive, brown) | assets/armour/carapax_mossback/icons |
| gloom_moth (Hood, Mantle, Leggings, Boots) | gloomwing_membrane | #503050 #303050 #503070 + pale glow | assets/armour/gloom_moth/icons |
| frost_lynx_silver | (fur icons exist) | #B09070 #D0D0D0 | assets/armour/frost_lynx_silver/icons |
| frost_lynx_snow_white | (fur icons exist) | #F0F0F0 #D0F0F0 | assets/armour/frost_lynx_snow_white/icons |
| frost_lynx_copperwood | (fur icons exist) | #F0D0B0 #503030 | assets/armour/frost_lynx_copperwood/icons |
| pilgrim | pilgrim_weave | #B09070 #505050 #503030 | assets/armour/pilgrim/icons |
| briarward | briar_plate | #505030 #305030 #707050 | assets/armour/briarward/icons |
| grave_sentinel | guardian_plate | #303030 #505050 + soul cyan #50DCE6 | assets/armour/grave_sentinel/icons |
| sunforged_paladin | sunforged_plate | #D0D0D0 #D09030 (silver, gold) | assets/armour/sunforged_paladin/icons |
| thorn_druid (Hood) | thornweave | #503030 #705030 #505030 + leaf green | assets/armour/thorn_druid/icons |

Acceptance: each PNG 32 x 32, transparent, named `<set>_<slot>.png` / `<material>.png`, recognisable at 16 x 16,
colours match the worn model. Total: 16 sets x 4 = 64 gear + 7 scutes + 6 other materials = 77.

## 2. Other item sprites (READY)
| Item | Id | Use | Colours | Path |
|---|---|---|---|---|
| Oni Heart | wilds:oni_heart | The one reward of the Oni Cairn trial; crafts Thornweave | cherry pink #E28FB0, stone #4A3F4F, a soft glow | assets/items/oni_heart.png |

## 3. Sounds (OPTIONAL; the game is complete without them)
OGG, original or properly licensed, mono for positional sounds, 2-3 variants each, about 0.3-2 s, with a suggested
volume/pitch/range. Event ids as listed (Claude adds `sound_definitions.json` and the calls).

| Creature | Events (wilds.<creature>.<event>) | Notes |
|---|---|---|
| Carapex | ambient (soft clicks), wings (buzz on takeoff), warn (hiss), bite, hurt, death | warning plays at the warning clip start |
| Gloom Moth | ambient (wing flutter), gust (whoosh at 0.8 s), hurt, death | quiet, night |
| Shelltortoise | ambient, tuck (shell knock), hurt, death | gentle |
| Tumbletusk | ambient (snort), hurt, death | herd |
| Cliffjaw | screech (warning), dive (whoosh), bite, hurt, death | carries far (range 32) |
| Sprucewarden | bellow (warning), swipe, bite, hurt, death | deep |
| Timberhorn | stomp (warning), charge (hooves), bark (peeling, at 1.9 s into strip_bark), hurt, death | |
| Vinecrawler / Broodling | awaken, threat, bite, slam (root impact), skitter, hurt, death | creepy, no screams |
| Oni Cairn | challenge (gong), sweep, slam impact, petals, defeat/bow | boss |
| Meadow Colossus | rumble (warning), smash impact | deep |

## 4. Particles (OPTIONAL)
| Id | Where | Look | Budget |
|---|---|---|---|
| wilds:oni_petals | Oni Cairn petal volley (towards each target) and petal ring (expanding circle, radius 6, 1.5 s) | cherry petals #F2A7D8 drifting | max 40 particles per burst, 1.5 s life |
| wilds:gloom_gust | Gloom Moth gust (cone 5 blocks in front) | pale violet dust #D0C0F0 | max 20, 0.8 s |
| wilds:colossus_dust | Colossus smash/kick impact | grass and dirt bits | max 24, 1 s |
Until then the game uses vanilla particles (crop growth sparkles, critical-hit stars).

## 5. Nothing else is missing
- All creature models (Carapex x7, Gloom Moth, Shelltortoise x8, Tumbletusk x12, Cliffjaw x4, Sprucewarden x2,
  Timberhorn, Vinecrawler, Broodling) and all their clips are used as delivered.
- All armour models (Carapax x7, Gloom Moth, Frost Lynx x3, Pilgrim, Briarward, Grave Sentinel, Sunforged Paladin, Thorn
  Druid) are used as delivered (capes and wings animate with their own clips).
- Not requested (Director has not approved them yet): Ossuary, Sunward, Moonbough, Frostglass and Stormbell armour,
  the 10 candidate weapons, Stormmantle / Tempest Leviathan, Wyvern, Ikran.
