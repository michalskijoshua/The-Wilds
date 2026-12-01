# THE WILDS v0.0.34 | Claude Implementation Report — QA TW33 and Phase II waves 1-6

1 December 2026. Build: `dist/TheWilds_v0.0.34.mcaddon`, repository branch `ccr-e94890c9-kkkto4` (not merged).
Answers: "THE WILDS v0.0.33 | Claude Handoff — Stabilization & Regression QA" (33 tickets and the Part II mandate).
Tested on Bedrock Dedicated Server 1.26.65.1, alone and next to Guilds+ 0.9.38. Server-tested is not device-tested:
nothing was looked at on a screen, and the test server has no real players.

## What is done
| Wave | Content | State |
|---|---|---|
| 1 | All 33 TW33 tickets (Kindlesprite recovery, bond ids, lures, stacking cap, Stormmantle removed, landmark checks, mounts, Roost, breeding, cage, Lynx, Whistle, Basalt, Withered torches) | Done; server-tested where no player is needed |
| 2 | Carapex (7 colours), Gloom Moth, Carapax (7), Gloom Moth and Frost Lynx (3) armour | Done; creatures server-tested |
| 3 | Grave Sentinel, Sunforged Paladin (Tier IV, animated capes), Pilgrim, Briarward | Done; effects need a device |
| 4 | Oni Cairn trial, Oni Heart, Thorn Druid armour, Meadow Colossus defence | Done; server-tested with a stand-in |
| 5 | Shelltortoise (8), Tumbletusk (12), Cliffjaw (4), Sprucewarden (2), Timberhorn, Vinecrawler + Broodlings | Done; server-tested |
| 6 | Field Guide pages for everything, armour recipes, per-player Seen markers; model matrix; Codex handoff | Done |

Every active modeled row is in the game. Not in the game, on purpose: the five unapproved armour builds, ten candidate
weapons (both need the Director: they would be designed from scratch), Stormmantle / Tempest Leviathan, Wyvern, Ikran.

## Decisions Claude made (the Director delegated them)
- Lanterns can be given away; whoever holds one controls the sprite.
- Autumn Kindlesprite grows Guilds+ crops and berries too (25%, at most 3 per pulse).
- Campfires count as fire for Basalt armour; magma still hurts.
- A placed lantern calls for 20 minutes; a tapped one keeps calling until a sprite comes.
- Withered Aetherseeds snuff ordinary, soul and copper torches, never redstone torches.
- Frost Lynx armour stays Tier III; sprint +20% is Speed I while sprinting; jump is Jump Boost I.
- Gloom Moth armour: 25% less damage from zombies and skeletons.
Full list with sizes, biome looks and spawn caps: `docs/DECISIONS_v0.0.34.md` in the repository.

## Needs the Director
1. Five extra armour builds (Ossuary, Sunward, Moonbough, Frostglass, Stormbell): proposal in the decisions file.
2. Ten candidate weapons (Carapex Saber, Crag Cleaver, Gloomlantern Staff, Hoarfrost Axe, Ivory Tusk Lance, Mandible War
   Pick, Mooneye Recurve, Petaljaw Morning Star, Ridgeback Maul, Thornvine Sickle): roles and recipes.
3. Riding Sprucewarden or Timberhorn (they have mount clips): not done.

## Codex
One handoff: "THE WILDS v0.0.34 | Codex Asset Handoff — Phase II waves 1-6" (78 inventory sprites READY; sounds and
three particle effects OPTIONAL; no new models or clips needed).

## Player test checklist
1. Kindlesprite: place a lantern at night; tap another; release, travel through a portal holding the lantern; drop the
   lantern, walk away, use it; give a lit lantern to a family member; break a hanging lantern's support.
2. New creatures: find (or spawn-egg) each one; hit a Carapex (warning, then bite or swoop); hit a Gloom Moth up close.
3. Armour: craft each set from the Field Guide "Armour" page; test each power; look at capes and Carapax wings.
4. Oni Cairn: challenge with an amethyst shard, a friend joins, win the heart; or leave for 30 s and see it reset.
5. Meadow Colossus: hit once, wait 30 s, hit again: one knock-back.
6. Field Guide: "Seen" counts go up as you meet creatures.
7. Turn on the Content Log (Settings, Creator) and screenshot any red lines.
