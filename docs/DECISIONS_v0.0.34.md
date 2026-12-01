# The Wilds 0.0.34: decisions made by Claude (1 Dec 2026)

The Director delegated the open questions and filler decisions ("Decisions waiting on me: your call... The only thing I
need approval for is if you're designing something from scratch"). Everything below can be changed by the Director;
each is a single number or rule in the code. Anything designed from scratch is in the last section and is NOT enabled.

## The five questions from the v0.0.33 handoff
| Ticket | Question | Decision | Why |
|---|---|---|---|
| TW33-03 | Can a lantern be given away? | Yes. Whoever holds the lantern controls the sprite. The finder stays on record; the last holder gets the messages. | Matches what players expect from an item; no new ownership system. |
| TW33-08 | Should Autumn grow Guilds+ crops? | Yes, every registered crop, plus sweet berries. 25% per crop, at most 3 per pulse. | The shared crop list already exists; berries were already supported. |
| TW33-22 | Do campfires count as fire for Basalt? | Yes (campfire and soul campfire). Magma blocks still hurt; lava still does half. | "Fire can't hurt you" should include campfires; magma is a hot floor, not fire. |
| TW33-30 | How long does a lantern call? | Placing: 20 minutes. Tapping with an empty hand: until a sprite comes or the lantern is broken. Both survive a restart. | Decorative lanterns don't call forever; a deliberate tap does. |
| TW33-33 | Should Withered seeds snuff redstone torches? | No. Ordinary, soul and copper torches only. | Wrecking redstone circuits feels like a bug, not a story. |

## Filler decisions (gaps inside approved designs)
- **Sizes (client scale):** Carapex 0.3 (about 2.4 blocks long), Gloom Moth 0.35, Cliffjaw 0.45 (4.4-block wingspan),
  Vinecrawler 0.45, Sprucewarden 0.8, Timberhorn 0.8, Shelltortoise 2.0 (0.8 blocks), Tumbletusk 1.8, Broodling 1.0.
- **Looks by biome** (biome tags, first match wins): Carapex as in §18.2 (Duneglass desert, Emberback badlands, Mossback
  taiga). Shelltortoise: Original plains, Canopyback jungle, Claycrest river, Cragback mountains, Duneback desert,
  Petalcap meadow, Snowcap snowy, Sporeback mushroom fields and dark forest. Tumbletusk: Original plains, Acaciathorn
  savanna, Boglight swamp, Cloverback meadow, Frostglass snowy slopes/peaks/grove, Lichenback rocky hills, Patchsnout
  birch and forest, Pinecone taiga, Red Mesa badlands, Snowdrift snowy plains, Sporecap mushroom/dark forest, Sunstripe
  warm plains and savanna plateaus. Cliffjaw as in §19.2. Sprucewarden: 1 in 5 wears its armour (same stats).
- **Spawning:** native spawn rules (existing chunks, no new terrain) plus a local cap check after each natural spawn
  (Carapex 3/48, Gloom Moth 3/48, Shelltortoise 6/48, Tumbletusk 6/48, Cliffjaw 2/64, Sprucewarden 2/64, Timberhorn
  3/48, Vinecrawler 1/64). Hostile ones (Cliffjaw, Vinecrawler) use the monster spawn group, so none in Peaceful.
  Wild ones despawn when far away unless named.
- **Fights** (one shared controller, `core/fight.js`): warning first, one hit per attack, cooldowns from the handoff,
  impact about halfway through each attack clip. Carapex strikes from the air when its attacker is above it or 1 time
  in 3. Cliffjaw only picks players out in the open (sky above them): it never chases into caves or houses.
- **Frost Lynx armour:** Tier III kept (the Director approved III; II was only a proposal). The +20% sprint is Speed I
  only while sprinting. The higher jump is Jump Boost I (about 1.8 blocks; the lowest step the game has, the 1.5-block
  target is not possible exactly).
- **Gloom Moth armour:** the 25% damage cut from zombies and skeletons (the §18.3 fallback); halving their detection
  range would need edits to vanilla mobs, which the rules forbid.
- **Carapax armour:** 25% of a hit's push is taken back the next tick (players can't get knockback resistance from
  custom armour). Its wings flutter while you fall (Codex's clip).
- **Grave Sentinel shield:** "shield raised" = sneaking with a shield in either hand.
- **Thorn Druid:** "good food effects last longer" counts effects that start while you finish eating food (golden
  apples and the like), never potions.
- **Oni Cairn:** friends join by tapping it and confirming. The heart goes to the challenger if online, else the first
  participant who hurt it; offline: delivered when they next join. Vanilla particles show the petals until Codex's
  petal effect arrives.
- **Piece names:** Gloom Moth Hood/Mantle/Leggings/Boots, Thorn Druid Hood, otherwise Helmet/Chestplate/Leggings/Boots.
  "Carapex" is the creature, "Carapax" the armour (as in the master design).
- **Icons:** interim 16x16 pixel icons for the 78 new items until Codex's art arrives (Codex handoff).

## Needs the Director (designed from scratch: NOT enabled)
1. **Five extra armour models** (Ossuary, Sunward, Moonbough, Frostglass, Stormbell; all in Drive Armour/briarforge).
   They convert cleanly with the same tool. Proposal, if wanted: Ossuary (Tier II, bone blocks + soul sand: 25% less
   damage from wither skeletons), Sunward (Tier II, gold + honeycomb: half a heart back every 10 s in daylight),
   Moonbough (Tier I, birch logs + amethyst: night vision at night), Frostglass (Tier II, packed ice + iron: walk on
   powder snow), Stormbell (Tier III, copper + lightning rod: no lightning damage). Say yes, no, or change any of them.
2. **Ten candidate weapons** in Drive Weapons/Mob-Inspired Weapons (10 .bbmodel files found, not the 27 the charter
   mentions): Carapex Saber, Crag Cleaver, Gloomlantern Staff, Hoarfrost Axe, Ivory Tusk Lance, Mandible War Pick,
   Mooneye Recurve, Petaljaw Morning Star, Ridgeback Maul, Thornvine Sickle. They would need recipes and roles. Ivory
   (Tuskbeast) is still deferred; the Ivory Tusk Lance is its only proposed use.
3. **Riding** the Sprucewarden or Timberhorn (they have mount clips): not done; the design keeps them wild.
