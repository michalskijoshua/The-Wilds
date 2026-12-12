# Changelog

## 0.0.43 (12 Dec 2026): Marketplace readiness, armour arms and legs, one namespace

- **Armour arms and legs follow the player** (Director's P1): 28 geometries had their arm and leg parts under `body`, so only the chest moved.
  `tools/armour_models.py` now hangs each assigned arm/leg part from `rightArm`/`leftArm`/`rightLeg`/`leftLeg`. `check_pack.py` stops the build if any piece lacks its player bones. Fixed in files; device test pending.
- **Namespace `wilds:` -> `thewilds:`** (Claude's call, delegated): `tools/wilds_remap.py` rewrote the sources. The four Guilds+ contract events keep `wilds:` (guilds_hello, companions, recall, guilds_diplomacy). Existing worlds lose Wilds content: use the `pre-thewilds-rename` tag build for old worlds.
- **Guilds+ 0.9.46 names** accepted next to the old ones (`guildsplus:merc_*`, `guildsplus:stop`, `guildsplus:crop_*`/`:age`); `tools/guilds_compat.py` check 6 accepts either.
- **Pack icons**: `tools/pack_icon_build.py` writes 256x256 `pack_icon.png` into both packs from Codex's existing icons (interim art; swap in key art any time).
- **Size**: package JSON is written compact (46 MB -> 19.2 MB unpacked). RP manifest: `pack_scope: world` and a dependency on the BP. `check_pack.py`: 80-character path limit, manifest rules.

## 0.0.42 (5 Dec 2026): Vinecrawlers easier to find

- Director's call: the Vinecrawler's spawn weight goes from 2 to 8 (about 4x more often; spiders and zombies are ~100).
  Still one at a time in the loaded area, jungle and bamboo jungle only, never on Peaceful.

## 0.0.41 (5 Dec 2026): Vibrant Visuals on Realms

- The RP manifest now declares `"capabilities": ["pbr"]`. Found by the Director (with ChatGPT): Vibrant Visuals worked
  from the main menu but was off on the Realm; Everlight declared PBR, The Wilds and Guilds+ didn't. Bedrock only turns
  Vibrant Visuals on when every resource pack in the world declares it ([Microsoft: Vibrant Visuals resource packs](https://learn.microsoft.com/en-us/minecraft/creator/documents/vibrantvisuals/vvresourcepacks)).
- `tools/set_version.py` writes it on every bump; `tools/check_pack.py` refuses a package without it.
- Guilds+ needs the same line (its RP manifest): proposal part 7 in `GUILDS_PATCH_PROPOSAL.md`.
- Not device-tested: needs the Director's Realm with Everlight + Guilds+ (patched) + The Wilds.

## 0.0.40 (4 Dec 2026): last device content-log error (Tuskbeast)

- The 0.0.39 device log was clean except the Tuskbeast's `armor_offset.default_neck` clash (savanna and badlands vs
  tundra). The game builds that marker from the bone named "body" (the player's cape hangs from it), and the three
  Tuskbeast kinds' bodies sit 61/65/63 px high. The bone is renamed "torso" in all six models and their animations
  (rename only; `tools/tusk_looks.py`). `tools/check_pack.py` now also checks that one creature's looks agree on "body".

## 0.0.39 (4 Dec 2026): device content-log fixes

From the Director's content log (The Wilds + Guilds+ + Everlight):
- **Armour and weapons "geometry not found":** their geometry sat in `models/attachables/`, a folder the game doesn't
  read. Moved to `models/entity/attachables/` (armour_build, weapon_build). Every worn set and held weapon was affected.
- **Tuskbeast and Bloomling "locator armor_offset.default_neck":** the marker our tools added to every look clashed
  between looks; removed (creatures without it, e.g. Shelltortoise and Cliffjaw, were already clean).
- **Sprucewarden render error:** the second texture layer is only drawn for the armoured look (the plain one has none).
- New `tools/check_pack.py` (run by `package.sh`) checks these three things in the resource pack; it found 95 problems
  in 0.0.38 and none now.

## 0.0.38 (2 Dec 2026): Codex's rebuilt armour, new icons and weapon sounds

- **Ossuary, Sunward, Moonbough, Frostglass, Stormbell:** Codex's rebuilt models (Drive "Armour Blockbench Assets.zip"),
  used as Codex exported them (per-piece Bedrock geometry, opaque atlas; `tools/armour_build.py`). The Stormbell helmet
  plays Codex's lightning arc with sparks at the rod (`wilds:stormbell_spark`). Set powers unchanged.
- **Icons (Drive Deliveries/v0.0.36):** 25 armour icons and 9 weapon icons replace the interim ones.
- **Weapon sounds:** Gloomlantern Staff hum when it lights, Ridgeback Maul heavy impact, Petaljaw petal burst
  (`docs/codex/weapon-sound-cues.json` via `tools/sound_build.py`).
- Note: Codex's armour README lists different set powers (old proposal wording); the game keeps the approved ones
  (`docs/PROPOSALS_v0.0.35.md`) until the Director says otherwise.

## 0.0.37 (2 Dec 2026): QA TW36 release stabilization

Drive: "THE WILDS v0.0.36 | Claude Handoff — Release Stabilization & Player Acceptance". No new content. Ticket detail:
`AUDIT_TRACKER.md`; player tests: Drive "THE WILDS v0.0.37 | Player Acceptance Testing".
- **Damage:** one pipeline decides every hit in a fixed order (who may hit, then every bonus, then knockouts and the Oni's
  defeat), so a Sunforged or Mooneye bonus can't kill a protected pet or skip the Oni Heart; heals, slows, thorns and the
  Cleaver's splash only happen after a hit that landed.
- **Howdah:** arrows keep the Howdah's rules even if the guard gets off; seated guards' own arrows give way to the tower;
  guards climb on and off only onto safe ground; the mode switch needs you nearby; a notice says when other guilds can't
  be targeted yet. Re-seating after a reload uses the same rules as boarding.
- **Weapons:** the staff's light is always cleaned up (also after a crash or in unloaded places) and the staff works in
  the off hand; one durability rule; Mooneye arrows decided when loosed; the Sickle replants with a seed from your bag.
- **Other:** Whistle recall never puts a pet on the surface far above you; cave Mimics, Bloomling groups and Withered
  zombies appear near you, not on the surface above; Moonbough never removes a potion's Night Vision; moths stop following
  a light that went out; a Colossus hit mid-blessing grows no flowers; Field Guide shows tiers, damage, uses and repairs.

## 0.0.36 (2 Dec 2026): Codex's sounds, sprites and particles; five armour sets and nine creature weapons

- **Codex delivery (Drive Deliveries/v0.0.34):** 78 inventory sprites replace the interim icons; 106 sounds (53 cues):
  hurt, death, idle and footstep sounds play by themselves, warnings, bites, swipes, slams, charges, dives, bark peeling,
  shell tucks, Oni challenge/sweep/slam/petals/defeat and Colossus rumble/smash play at their animation moments
  (`tools/sound_build.py`); Oni petals, Gloom Moth gust and Colossus dust particles replace the vanilla stand-ins.
- **Armour (Director: "up to you"):** Ossuary (no Wither effect), Sunward (heals in sunlight), Moonbough (sees in the
  dark), Frostglass (slows melee attackers), Stormbell (no lightning damage, faster in rain). Interim icons.
- **Weapons:** Carapex Saber, Crag Cleaver, Gloomlantern Staff (a light that follows you), Hoarfrost Axe, Mandible War
  Pick, Mooneye Recurve (bow), Petaljaw Morning Star, Ridgeback Maul, Thornvine Sickle (`tools/weapon_build.py`,
  `scripts/weapons.js`). Field Guide "Weapons" page. Icons rendered from Codex's models until Codex's sprites arrive.
- Tested next to Guilds+ 0.9.42: its hello switches on membership and the Companions list at the Guild Table.
- Decisions: Sunforged keeps its +3 (Director); villagers rule explained in `docs/DECISIONS_v0.0.35.md`.

## 0.0.35 (2 Dec 2026): QA TW34 stabilization, universal Last Stand, Howdah modes

Drive: "THE WILDS v0.0.34 | Claude Handoff — Phase II Stabilization & Regression QA" (TW34-01 to 30 plus two Director
directions). Calls Claude made: `docs/DECISIONS_v0.0.35.md`. Ticket by ticket: `AUDIT_TRACKER.md`. Clean install.
- **Companions:** owned companions show in the Whistle and Guilds+ again (a comment had swallowed owner and name);
  a recall goes to where you are when it arrives; a Lynx reloaded mid-hide gets up; Kindlesprite names stick; lantern
  looks follow their sprite; Autumn grows only crops where the sprite is now.
- **Fights:** a queued blow never lands in a newer fight or behind a wall; species keep their pace between attacks;
  hurt Broodlings run home; Gloom Moth gust really waits 5 s; Carapex and Cliffjaw choose air or ground first.
- **Meadow Colossus:** one saved defence routine: can't get stuck curled or mid-blow; its blow needs a clear line.
- **Oni Cairn:** only participants inside the arena can hurt it; an unwatched trial resets; the Oni Heart is never
  dropped (kept until there is room).
- **Wildlife:** Timberhorn only peels logs it can reach; Broodlings appear under jungle canopy; perched moths fly on
  after a reload; Carapex plants only after a finished visit; fewer repeated searches.
- **Armour (Director):** Grave Sentinel cuts every kind of damage by 60% x (1 - health)^2; Sunforged hits anything up
  to +100% the same way; Briarward pricks any melee attacker; Gloom Moth names its creatures (not the Wither); Thorn
  Druid only lengthens the food you just ate; Frost Lynx never weakens a stronger potion; Carapax only cuts the hit.
- **Howdah (Director):** Defensive (hostile mobs) and Attack (also enemies) modes in its menu; one rule for the tower,
  the guards' own arrows and the bolt bonus; villagers and farm animals in towns are always safe. Guilds+ relations:
  `GUILDS_PATCH_PROPOSAL.md` part 6. Stomp and charge check walls and riders at impact.
- **Proposals:** revised armour and weapon designs in `docs/PROPOSALS_v0.0.35.md` (not in the game).

## 0.0.34 (1 Dec 2026): QA TW33 stabilization and every model-backed Phase II wave

Drive: "THE WILDS v0.0.33 | Claude Handoff — Stabilization & Regression QA" (33 tickets + Part II mandate). The
Director delegated the open design questions and filler decisions to Claude (1 Dec 2026); every call is in
`docs/DECISIONS_v0.0.34.md`. Codex's missing art and sound: Drive "THE WILDS v0.0.34 | Codex Asset Handoff — Phase II".
Clean install on a new world (no migration).

**Wave 1: stabilization (TW33-01 to 33, see `AUDIT_TRACKER.md`).**
- Kindlesprite: a lantern brings its sprite back from anywhere (far, unloaded, another dimension: the bond pulls it
  home, never a duplicate); a held lantern's sprite catches up after portals; the bond lives in an item property (no
  more "bond:" lore); lantern gifts work (whoever holds it looks after the sprite); recapture never overwrites another
  item; lures are claimed one at a time, survive restarts (placed: 20 minutes, tapped: until a sprite comes); a fallen
  or pushed lantern is recovered; release needs room; ability stacking capped (one effect per target, nearest
  Hearth/Umbral wins); Autumn uses the shared crop list (Guilds+ crops and berries, 25%, at most 3).
- Stormmantle removed (no planning, no placeholder entity). Landmark and Tuskbeast-square checks only count misses in
  the right dimension, once per pass, 25 s apart.
- Tuskbeast: kneel never sticks after a reload; guards boarding together all stay in the crew record; "Climb aboard"
  without Guilds+. Colossus remembers its curl through a save (and can walk again after curling: group fix).
- Roost menus, Bloomling group cap, breeding parents (no guessed pairs), cage release room, Lynx hide trick, Lynx ally
  filters, Whistle (coat names, nearby/away, recall goes to where you are now), Basalt and campfires, Withered torches.

**Wave 2: Carapex, Gloom Moth, Frost Lynx armour.** Carapex (7 colours by biome, flower visits, warning then bite or
aerial strike, scutes); Gloom Moth (night, lantern attraction, perching, one defensive gust, membranes); Carapax
(7 colourways, wing flutter), Gloom Moth and Frost Lynx (3 coats, Tier III kept) armour with their set powers.
**Wave 3:** Grave Sentinel and Sunforged Paladin (Tier IV, animated capes, Last Stand), Pilgrim and Briarward (Tier I).
**Wave 4:** Oni Cairn trial (amethyst shard, join, three phases, reset, dormant, one Oni Heart), Thorn Druid armour,
Meadow Colossus defence. **Wave 5:** Shelltortoise (8), Tumbletusk (12), Cliffjaw (4), Sprucewarden (+armoured),
Timberhorn (bark stripping), Vinecrawler + Broodlings. **Wave 6:** Field Guide pages for everything, armour recipes, and
per-player "Seen" markers.

Tools: `tools/wildlife_build.py` (all new creatures), `tools/armour_models.py` (whole-body armour models into pieces),
`tools/armour_build.py` (18 sets), `tools/landmark_build.py` (Oni states). Scripts: `core/fight.js`, `wildlife.js`,
`landmarks/oni.js`, `armour.js` (one evaluator for every family), `bestiary.js`.
Tested on BDS 1.26.65.1 with Guilds+ 0.9.38: see `AUDIT_TRACKER.md` "QA TW33 and Phase II (0.0.34)".

## 0.0.33 (1 Dec 2026): Codex's Phase II art wired in, Guilds+ 0.9.38 check, clean-up

Drive: "THE WILDS v0.0.32 | Phase II Claude Implementation Handoff" and Codex's "Phase II Asset Pack v0.0.32" (kept in
`assets/phase_ii`: README, mapping, timings, emissive masks, contact sheet).
- **Bonded lantern:** Codex's standing and hanging models, 10 colour atlases and 10 icons replace the interim box
  lantern (same block, item and atlas ids). Click/stand boxes fit the new 7.75 px body. The emissive masks are stored
  for later (the lantern already gives light 15 lit / 10 empty, so no extra glow pass yet).
- **Kindlesprite clips** (`kindlesprite_phase_ii.animation.json`): a mode on each sprite (`minecraft:mark_variant`,
  events `wilds:mode_*`) picks the clip: **follow_drift** while its lantern is held, **anchored_idle** while its lantern
  is placed, **exit_lantern** when it comes out (spawned already in exit mode, still and unhurt for 1.32 s),
  **enter_lantern** when it goes in (bonding, calling it back, a lethal hit): it is held still and removed at lantern
  contact (1.68 s); the clip holds its last frame so it can't pop back. It is placed so the clip ends at the lantern.
  Each **ability** plays its own clip, and the effect lands on Codex's cue (ward 0.38 s, harvest 0.68 s, chill 0.38 s,
  mend 0.65 s, lure 0.69 s).
- **Frost Lynx clips** (`frost_lynx_phase_ii.animation.json`, all three coats): injured wild lynx **injured_rest** /
  **injured_limp**, then **injured_recover** when rescued; knock-out **knocked_out_down**, **knocked_out_hold**,
  **knocked_out_recover** when helped up (replacing death_collapse / lying_dead / stand_up for knock-outs).
- **21 inventory icons** (Basalt, Tuskbeast, lanterns, Field Guide): Codex's 32 x 32 art, through the existing ids.
- **Guilds+ fix:** the Field Guide recipe (book + feather) was the same as Guilds+'s Huntsman manual. It is now
  **book + wheat seeds**. New `tools/guilds_compat.py` checks both packs for shared ids, hidden files, identical
  recipes, clashing names and the Guilds+ hooks The Wilds uses; 0 problems with Guilds+ 0.9.38.
- **Clean-up:** server test hooks moved from `main.js` to `scripts/dev/tests.js` (duplicate `lynx_info` merged);
  build tools share `tools/wilds_common.py`, so running any tool twice changes nothing (the lang file kept being
  reshuffled); unused imports removed; Python caches no longer committed; `tools/set_version.py` and
  `tools/package.sh` (Linux twin of `package.ps1`); packs renamed "The Wilds (BP|RP) 0.0.33" (no more "P0").
- Tested on BDS 1.26.65.1 with Guilds+ 0.9.38: see `AUDIT_TRACKER.md`, "Phase II art (0.0.33)".

## 0.0.32 (30 Nov 2026): Tuskbeast armour (Tier II)

- `wilds:tuskbeast_hide`: wild Tuskbeasts drop 6-10 (Looting +0-2); tamed ones drop nothing (no reason to kill a mount).
- `wilds:tuskbeast_helmet|chestplate|leggings|boots`: standard armour shapes from hide (24 a set). Tier II: protection
  3/7/6/3 (19), durability 275/400/375/325, enchantability 10, repair with hide (+25%).
- Full set: immune to freezing damage only (powder snow, freezing). Ivory: not added (no use approved yet).
- Codex's Tuskbeast armour models as attachables (`fit_*` bones mapped to the player skeleton, pivots matched).
  Interim icons until PixelLab art. Field Guide updated.
- Tested on BDS: loads with no errors; a killed wild Tuskbeast dropped Tuskbeast Hide.

## 0.0.31 (30 Nov 2026): landmark creatures, hiding trick

- **Oni Cairn, Meadow Colossus, Serpentwreath**: Codex's models and animations (assets/landmarks, built by
  `tools/landmark_build.py`) replace the placeholder markers; the landmark planner places them as before.
  - Oni Cairn (scale 0.6): paces slowly within 10 blocks of where it appeared; warning gesture to players within 10
    blocks (every 20 s at most). Can't be hurt: its boss fight isn't designed yet (Phase II: OPEN).
  - Meadow Colossus (scale 0.5, ~12 blocks tall): wanders slowly; sometimes a "meadow blessing" grows up to 6 flowers
    on grass around it; when hurt it curls into a boulder (can't be hurt) for 30 s, then uncurls. Never attacks.
  - Serpentwreath (scale 0.6): circles 24 blocks around where it appeared, high up, can't be hurt.
  - Stormmantle keeps the placeholder marker (no model yet).
- Frost Lynx: **hiding is a trick** (slip into hiding, stay hidden ~3 s, pop out), alongside spin, paw and listen.
- Field Guide: "Wonders" page.
- Codex's coat furs: Silver, Snow White and Copperwood Frost Lynx Fur (each coat drops its own, set per coat
  group's loot table). Oni Cairn's glow texture drawn as an emissive layer.
- Codex handoffs consolidated into one Drive doc: "THE WILDS v0.0.31 | Codex Asset Queue (consolidated)".
- Tested on BDS: all three load without content-log warnings; Oni took no damage and paced; Colossus curled on
  being hit; Serpentwreath circled. Test hook: `beings`.

## 0.0.30 (30 Nov 2026): QA Patch C, batch 3

`AUDIT_TRACKER.md`: TW-78, 88, 91, 92 and the Phase II Lynx rescue.
- Tuskbeast: grazes, shakes at half health, trumpets, kneels while its menu is open, charges and rams players who
  hit a wild one, and the driver stomps with the jump button.
- Frost Lynx: injured wild lynxes to rescue with raw meat (they bond with their rescuer); stalks prey; listens and peeks.
- Wilds Field Guide (book + feather): a page for every creature and the handy items.
- `tools/lynx_build.py` now builds all three coats and the new states from the Codex models (assets/frost_lynx).

## 0.0.29 (30 Nov 2026): QA Patch C, batch 2

`AUDIT_TRACKER.md`: TW-67, 84, 85, 86.
- Aetherseed Roost: Codex's Empty / Original / Bloom looks; choose which nearby Aetherseed moves in.
- Companion Whistle: full manager (status, last place, call, dismiss a dead one's record).
- Cages show name, health, age and the Aetherseed withering warning.
- Bloomling babies inherit a parent's look natively.

## 0.0.28 (30 Nov 2026): QA Patch C, batch 1

`AUDIT_TRACKER.md`: TW-66, 79, 80, 81, 82, 83, 87.
- Roosts: 8 blocks apart horizontally (no stacking).
- Baby Mimics: feeding uses exactly one cobblestone, and only then speeds growth.
- Pickaxes recognised by the `minecraft:is_pickaxe` tag (custom pickaxes that use it work).
- Name tags update the Whistle list straight away. A recalled companion follows you and forgets its old Wander home.
- `doMobSpawning false` stops every scripted natural spawn; Peaceful stops Withered zombie summons.

## 0.0.27 (30 Nov 2026): QA Patch B, persistence and spawning

Per-ticket status: `AUDIT_TRACKER.md` (TW-62, 63, 68, 69, 72). Clean installs only from here on.
- Companion and Roost registries: one save record each (`core/store.js`), no size ceiling.
- Several lethal hits in one tick knock a companion out exactly once.
- Square creatures and landmarks: exact last spot on unload, searched by tag before counting a miss; crashed
  landmark reservations are released after 60 s.
- Removed old-world code: pre-0.0.19 square records and Tuskbeast tags, the 0.0.12 Aetherseed light clean-up,
  the pre-0.0.21 companion settling, the pre-0.0.26 lynx fix-up.
- Unit tests: `tools/tests/run.sh` (22 checks). Test hooks: `comp_double`, `lm_fake_reserve`, `lm_check`.

## 0.0.26 (30 Nov 2026): QA Patch A, item conservation and multiplayer authority

Per-ticket status and tests: `AUDIT_TRACKER.md` (TW-58, 59, 60, 61, 64, 65, 70, 71, 90).
- Exchanges refund exactly what they took, once; items for a player who left are delivered when they return.
- Cage catches can no longer duplicate a creature; Roost refunds can't be lost; the howdah is charged once and
  refunded if it fails to appear.
- Frost Lynx owner = the game's own recorded tamer (never the nearest player).
- Roosts keep an unloaded occupant; recalls are locked per companion, bounded, never overwrite other changes, and
  clean up their ticking areas. Guilds+ events are only accepted from another pack and only bring a pet to its owner.
- `tools/tests/run.sh`: unit tests for the exchange helper (mock `@minecraft/server`).
- Test hooks: `lynx_own <owner>`, `lynx_tame_unknown`.

## 0.0.25 (30 Nov 2026): Kindlesprite and the Bonded Lantern

- **Kindlesprite** (`wilds:kindlesprite`): the five Codex models, base + emissive "details" layer, their 9 clips.
  Drifts at dusk and night (native spawn rule, ambient, 1-2 at a time) in forest, taiga, birch/dark forest, jungle,
  swamp, grove, cherry grove, snowy land and the Pale Garden. Variant from the biome: **Umbral** in the Pale Garden,
  **Frost** in snow, **Verdant** in jungle/swamp, **Autumn** in birch/dark forest, **Hearth** everywhere else.
  Wild ones despawn far from players, greet a sneaking player, start at others. No fire/lava/fall damage.
- **Bonding**: place a lantern (or tap one with an empty hand); the closest wild sprite within 6 blocks drifts to it,
  gathers light and flies in. The lantern becomes a lit Kindlesprite Lantern in its colour (block
  `wilds:kindle_lantern`, states variant/lit/hanging; light 15 lit, 10 empty). Held lanterns and cages never capture.
- **Using it**: break it to carry it (the item keeps the bond in its lore). Use the lit lantern in the air = the sprite
  comes out. Hold its lantern = it follows you (teleports along past 24 blocks and across dimensions). Place or hang
  the lantern = it stays within 12 blocks. Use the lantern on the sprite, or in the air within 8 blocks = back in.
  Tap a placed lantern with an empty hand = let out / call in. Whoever holds the lantern controls the sprite.
- **Abilities (released only)**, with particles: Hearth *Ward* (monsters within 6 pushed away, flame ring, every 2 s);
  Autumn *Harvest Glow* (crops within 3 may grow a stage, every 8 s); Frost *Chill* (monsters within 6 get Slowness II
  3 s, snowflakes); Verdant *Mending Glow* (players within 5 get Regeneration I 5 s, every 6 s); Umbral *Dread Lure*
  (monsters within 16 are drawn toward it, soul wisps, every 1.5 s).
- A bonded sprite never dies: lethal damage sends it back into its lantern. One record per bond (`wilds:ks:<id>`) is
  the truth; a duplicate bonded sprite that loads is removed. Lantern blocks can't be blown up.
- Interim lantern art (plain box lantern, 10 textures, icons) until Codex delivers (Drive: "THE WILDS v0.0.31 | Codex Asset Queue (consolidated)").
- `tools/kindlesprite_build.py` regenerates every Kindlesprite file (client and behaviour).
- **Tested on BDS 1.26.66.1**: no content-log errors; variants by biome correct in 6 biomes (18 summons); a wild
  sprite 4 blocks from a placed lantern flew in within ~3 s and the lantern became a lit Hearth lantern; the bond
  survived a restart; release dims the lantern; Ward fired on a zombie; a lethal hit sent it back in; release and
  recapture repeat cleanly. Not testable headless: item use, follow, placing/breaking by a player, how it looks.
  Console hooks: `ks_info`, `ks_lure`, `ks_release <bond>`, `ks_recapture <bond>`.

## 0.0.24 (29 Nov 2026): Frost Lynx coats and natural spawning

Director update: big patches allowed; IDs and saves need not be preserved.
- **Three coats** (`minecraft:variant`, picked at spawn from the biome):
  - 0 Silver (the original tan coat): snowy and snow-free biomes.
  - 1 Snow White: snowy biomes only (tags `frozen`, `cold`, `grove`, `snowy_slopes`); 70% of snowy spawns.
  - 2 Copperwood (summer coat): snow-free biomes only, never in snow; 65% of snow-free spawns.
  - Lynxes from before 0.0.24 show as Silver. Taming keeps the coat.
- **Native spawning replaces the one-per-500-block-square spawner** (`spawn_rules/frost_lynx.json`): taiga (all
  kinds, incl. old growth), snowy taiga, grove, snowy plains and other frozen land, windswept forest. Weight 6,
  1-2 at a time, at most 3 near each other, daylight, on grass/podzol/dirt/snow/moss. Works in explored chunks.
- Skins: the Codex Snow White and Copperwood skins, extracted from their .bbmodel files (same 512 x 512 UV layout
  as the original, which is the Silver coat).
- New render controller `controller.render.wilds.frost_lynx` (`Array.skins[q.variant]`).
- Test hook: `/scriptevent wilds:lynx_coat silver|snow|copper` (nearest lynx); `lynx_info` shows the coat.
  `lynx_visit` removed.
- Status: **tested on Bedrock Dedicated Server 1.26.66.1**: pack loads with no content-log errors; 48 summons
  in 8 biomes: snowy (cold_taiga, grove, ice_plains) gave only Snow White/Silver, snow-free (taiga, mega_taiga,
  redwood_taiga_mutated, extreme_hills_plus_trees, plains) only Copperwood/Silver. Natural spawn rate needs a
  player in game (not testable headless). Console hook: `/scriptevent wilds:test lynx_info x y z`.

### Basalt armour (Tier III), first specialty armour set

- New: `wilds:tempered_basalt_plate` (shapeless: 4 polished basalt + 1 magma cream + 1 obsidian -> 2) and
  `wilds:basalt_helmet|chestplate|leggings|boots` (standard armour shapes, 24 plates a set).
- Tier III stats: protection 3/8/6/3 (20), durability 363/528/495/429, enchantability 10, repairs with a plate
  (+25%), non-stackable, tagged `minecraft:is_armor`.
- Full set: no fire/burning damage, lava damage halved, never left burning (`scripts/armour.js`; not Fire Resistance).
- Looks: Codex models (assets/armour/basalt) as player attachables; anchor bones renamed to the player skeleton.
- Icons: **interim 16 x 16 pixel icons** until PixelLab art lands in `assets/armour/basalt/icons/`.
- `tools/armour_build.py` builds any set from a short spec (items, recipes, attachables, icons, names); Carapax,
  Gloom Moth and Tuskbeast can be added there once their materials are set.
- Tested on BDS: items and recipes load with no errors, pieces equip into armour slots. Fire/lava effect needs a
  player in game. Console hook: `/scriptevent wilds:test armour 0 0 0`.

## 0.0.23 (25 Nov 2026): Aetherseed Roost model

- The Roost's placeholder look is replaced by the real model: a carved oak pedestal with a woven, mossy nest
  (`geometry.wilds_aetherseed_roost`, 128 x 128 texture, 1.5 blocks tall). Collision and selection stay 1 x 1 x 1.
- New 16 x 16 inventory icon (`wilds:aetherseed_roost` item that places the block; same id, recipe unchanged).
- Companion Whistle: its own icon (was the vanilla bone).
- Blockbench source and preview: `assets/aetherseed_roost/`.

## 0.0.22 (25 Nov 2026): Checkpoint D, architecture and expansion readiness (v0.0.18 audit)

Statuses and test details per issue: `AUDIT_TRACKER.md`. All four checkpoints of the v0.0.18 audit are done.
- Landmarks (TW-42 to TW-45): plans differ per world (world seed); room checks per species; never closer than 40-64
  blocks to a player; per-species return time and role.
- Performance (TW-46 to TW-54): staggered pulses, sunflower cache, pruned maps, light clean-up that stops when done,
  filtered death listeners, debug log off by default (`/scriptevent wilds:log on|off`), per-creature error isolation
  with rate-limited reports.
- Integration (TW-55 to TW-57): `core/integration.js` (features detected one by one; Guilds+ can announce more);
  the guild-member tag only counts if Guilds+ says it exists; guards at a quarter health or less don't man the howdah.
- Test hooks: `caps`, `lm_plan`, `lm_room`, `lm_why`.

## 0.0.21 (25 Nov 2026): Checkpoint C, the companion system (v0.0.18 audit)

Statuses and test details per issue: `AUDIT_TRACKER.md`.
- New `scripts/companions.js` (reusable for later pets): tamed companions are knocked out instead of dying, rescued
  from lava, fire, water, suffocation and the void, kept in a world registry, and can be recalled.
- Frost Lynx: knocked-out state and look; owner assist; Wander keeps a 12-block home; healing with raw meat while
  knocked out (no trick); purring only when up.
- **Companion Whistle** (`wilds:companion_whistle`, shapeless: bone + iron nugget): lists your companions and calls one.
- Guilds+ link by script events (hello, list, recall); Guild Table menu proposed in `GUILDS_PATCH_PROPOSAL.md` part 5.
- `core/util.js`: `entityById` (a lookup that never throws).
- Test hooks: `comp_hit`, `comp_feed`, `comp_list`, `comp_recall`, `comp_recall_other`.

## 0.0.20 (25 Nov 2026): Checkpoint B, existing creature gameplay (v0.0.18 audit)

Statuses and test details per issue: `AUDIT_TRACKER.md`.
- TW-02, TW-18: Pebble Mimics spawn naturally (stone-family ground, caves), breed with cobblestone, have babies that
  roll their own affinity (same odds) and grow up small or large in 20 minutes.
- TW-19, TW-27: the **Aetherseed Roost** (new block, placeholder look; recipe: moss block on top, 2 sticks and a
  plank in the middle row, 3 planks at the bottom). Tap it to give the nearest Original or Bloom seed a home or let
  it go. Homed seeds stay within 2 blocks; Roosts 8 apart; breaking it frees the seed.
- TW-20: floating creatures glide step by step with a wall check (torch-following, coming home).
- TW-25: crop registry (`core/crops.js`) with Guilds+'s 21 crops.
- TW-36, TW-37, TW-39/40: Bloomling groups spawn member by member on checked spots; babies take a real parent's look;
  cages keep name, baby, growth and rest (shared `core/lifecycle.js`, ready for later creatures).
- New `core/clock.js`: a play clock that keeps running with the daylight cycle off (fixes the frozen wilting timer).
- `CODEX_HANDOFF_ROOST.md`: the Roost model brief.
- Test hooks: `roost_*`, `crop`, `crop_stage`, `mimic_visit`, `mimic_babies`, `mimic_ages`, `baby`, `fed`, `grow_all`,
  `who`, `clock`.

## 0.0.19 (25 Nov 2026): Checkpoint A, critical stabilization (v0.0.18 audit)

Statuses and test details per issue: `AUDIT_TRACKER.md`.
- TW-01: APIs checked against Mojang's 2.6.0 packages; `BiomeTypes` removed; `min_engine_version` 1.26.10.
- TW-03: new `core/txn.js` (re-check, pay first, refund, one exchange per creature): cage catch/release, Aetherseed bone
  meal, Frost Lynx treats.
- TW-04: the Frost Lynx's owner is the player who fed it (recorded at the feeding), saved as a player id.
- TW-05 (+ TW-49, TW-52): spawn records with id, dimension, spot, times and misses; failed spawns and lost creatures
  free their square; unloaded is never dead; records written only on change; the Tuskbeast moved onto the shared
  spawner with its old records carried over.
- TW-09, TW-10: a Tuskbeast only ignores damage from its own riders; other riders and guards hurt it normally.
- TW-12, TW-13, TW-15: owners send down every guard, invited riders only their own; sent-down guards leave the crew at
  once; re-seat after a load only 10 s and within 4 blocks; menus re-check before acting.
- TW-22: summoned zombies vanish only when their seed's spell has ended (death, cage, healing), not when it's unloaded.
- TW-24: pulse deduplication keyed by dimension; new flowers count as touched.
- Test hooks: `tusk_hit`, `senddown`, `txn`, `sq_check`, `sq_remove`, `sq_fake`, `sq_legacy`, `zombies`.

## 0.0.18 (24 Nov 2026): Codex's icons and sounds

- **13 inventory icons** (`TheWilds_RP/textures/items/wilds/`): the empty Cage, 3 caged Aetherseeds, 8 caged Bloomlings,
  Frost Lynx Fur. They replace the iron-bars and rabbit-hide placeholders.
- **49 sounds** (`TheWilds_RP/sounds/wilds/`), 27 events in `sounds/sound_definitions.json` (`wilds.<creature>.<name>`,
  every numbered take a variation).
  - Built in (`TheWilds_RP/sounds.json`): Bloomling idle, hurt, death, hop (as steps); Frost Lynx idle, hurt, death.
  - By script (the Aetherseed's sounds depend on its form, which the built-in events can't): Aetherseed idle every 8-22 s,
    hurt and death per form; each form's pulse; the Withered torch snuff and zombie call; Bloomling nibbling a flower;
    Frost Lynx hiss as a wild one bolts from a player (at most every 12 s), purr near its owner every 15-35 s, eating raw
    meat (taming and treats), a happy chirp after a trick, the pounce/bite.
- `CODEX_HANDOFF_ASSETS.md` marked delivered. Server: every sound and icon file found, 0 errors. Sounds and icons
  can only be seen and heard on a device.

## 0.0.17 (24 Nov 2026): Pebble Mimic drops

Director's design: a Mimic killed by a player swinging **any pickaxe** drops what it looks like; killed any other way,
nothing (`scripts/mimic/drops.js`).
- Large: stone 15 cobblestone, mossy 15 mossy cobblestone, sand 15 sand, clay 15 clay balls, coal 15 coal.
  Small: half (8). Copper, iron, gold, diamond: 1 of that ore; netherite: 1 Ancient Debris (any size).
- Test hook `mimic_drops`. Server test, 0 errors: the table is right for all 10 forms, large and small, with a pickaxe;
  nothing with a sword; 15 cobblestone really drop; a Mimic killed by a command drops nothing. A real pickaxe kill needs
  a player: check on Android.

## 0.0.16 (24 Nov 2026): spawn eggs, one per look

- **24 eggs** (`wilds:egg_<creature>_<look>`, `tools/egg_build.py`): Tuskbeast x3 kinds, Aetherseed x3 forms,
  Bloomling x8 looks, Pebble Mimic x10 forms. Listed with the spawn eggs in Creative (`menu_category` group
  `minecraft:itemGroup.name.mobEgg`, no experimental toggle; loaded with no content-log warnings on the server).
- **Icons:** Minecraft's egg template coloured from each look's own texture (most common colour = shell, a lively,
  different one = spots). No Codex sprites.
- **Hatching** (`scripts/eggs.js`): tap the ground; the creature comes out in that look. Tuskbeast eggs give the chosen
  kind (wild ones still follow the biome); Mimics come out large, in the chosen form, and keep it (it counts as their one
  change; their affinity is raised to allow that form). Used up as normal except in Creative.
- The engine's single egg for the Tuskbeast, Aetherseed, Bloomling and Mimic is hidden; the Frost Lynx keeps its own.
- Test hook: `eggs` (hatches all 24 in a row). Server test: all 24 came out in the right look and form, Mimics large,
  Tuskbeast kinds kept after the biome check, 0 errors.

## 0.0.15 (24 Nov 2026): Batch D, the Bloomling

- **Model:** Codex's 8 Bedrock looks (`tools/bloomling_build.py`): original, Ember Tulip, Sunbonnet, Moonbell, Froststar,
  Poppy Patch, Clover Puff, Dusk Orchid, picked by `q.mark_variant`; clips idle, hop, graze, hurt, death; turned 180°;
  the same `armor_offset.default_neck` marker on every model.
- **Behaviour** (`wilds:bloomling`, `scripts/bloomling.js`): passive, 3 health, rabbit-sized. Flees players who
  don't sneak (6 blocks), wolves, foxes, cats, ocelots, lynxes and zombies; panics when hurt. Eats small flowers (the
  flower block is removed; the graze move plays). Fed any small flower it breeds; the baby takes one parent's look at
  random (script); babies grow up in 20 minutes. Drops what a rabbit drops. Can't be tamed. Can be caged
  (`wilds:cage_bloomling_<look>`, 8 items, placeholder icons); a caged baby comes out grown.
- **Spawning** (script, not light-level rules): every 20 s per player, while fewer than 8 are within 48 blocks, a 6 in
  10 chance of a group of 2-4 of one look, 20-40 blocks away, from the looks allowed there and then:
  Original (plains, forest, mountains, spruce; day), Ember Tulip (plains, savanna; night), Sunbonnet (within 6 blocks
  of a sunflower any time; savanna any time), Moonbell (cherry grove, dappled forest; night), Froststar (on snow, any
  time), Poppy Patch (spruce, dappled forest; day), Clover Puff (birch, forest, spruce; night), Dusk Orchid (spruce,
  jungle, plains, swamp; night). No daytime Bloomlings in jungle, cherry grove or swamp. Day = in-game 0-12000.
  Wild ones fade away when far, like rabbits; released, bred and spawn-egg ones stay.
- Test hooks: `bloom_looks`, `bloom_spawn`, `bloom_visit`, `bloom_breed`, `bloom_list`.
- Server test, 0 errors: 11 babies from Moonbell x Clover Puff came out 5 Moonbell / 6 Clover Puff, never anything
  else; a caged Froststar came out a Froststar with its health; 4 Bloomlings on poppies grazed 7 times in 60 s; a lynx
  caught a Moonbell at night; real biomes at noon and midnight gave exactly the allowed looks (plains: original by
  day, Ember Tulip / Dusk Orchid by night; snowy plains: Froststar; savanna: Sunbonnet, plus Ember Tulip at night); a
  sunflower placed in an ocean area allowed Sunbonnets; a night spawn try made 2 Clover Puffs in a forest.

## 0.0.14 (24 Nov 2026): Batch C, the Frost Lynx

- **Model:** the Director's Frost Lynx (23 clips) converted by `tools/lynx_build.py` (turned 180°, scale 1.3).
  Client switches use vanilla queries only (ground speed, hurt, alive, `q.is_tamed`, and `q.skin_id == 1` = told to
  Stay); the bite, the pounce, sniffing food, the taming nuzzle and the tricks are started by the script
  (`Entity.playAnimation`).
- **Wild** (`scripts/lynx.js`, entity `wilds:frost_lynx`): snowy spruce (`cold_taiga`, `cold_taiga_hills`,
  `cold_taiga_mutated`), one per 500 x 500 square, back 1 real day after it dies or is tamed. Flees players at 11 blocks
  (4 when they sneak; a sneaking player holding raw meat is not feared, and the meat tempts it). Never fights back.
  Hunts rabbits, chickens and Bloomlings at dusk and night only.
- **Taming:** raw beef, porkchop, mutton, chicken or rabbit, about 1 in 3 per feed (vanilla `tameable`). The tamer owns it.
- **Tamed:** 20 health; tap with an empty hand (owner) for **Follow / Stay / Wander**; defends its owner; never hunts;
  raw meat from the owner = a random trick (spin, offer paw, listen and peek) and +4 health.
  Stay = speed 0 and the sit moves. Each mode group carries its own speed, so swapping modes never strips movement.
- **Fur** (`wilds:fur`, "Frost Lynx Fur", placeholder icon: rabbit hide): 1-2 per lynx (+1 with Looting), wild or tamed.
- Not cageable. Test hooks: `lynx_visit`, `lynx_info`, `lynx_tame`, `lynx_mode`, `lynx_trick`.
- Server test, 0 errors: at night it killed a rabbit and a chicken within 20 s (pounce played 3 times); at noon a rabbit
  lived; tamed: Follow / Stay (speed 0) / Wander / Follow all switched; a trick played; a tamed lynx at night left two
  rabbits alone; the cage refused it; it dropped Fur; a real `cold_taiga` square got one lynx, a second visit none.
  Not testable without a player: fleeing, sneaking up, taming by feeding, the menu.

## 0.0.13 (24 Nov 2026): Batch B, the cage; seeds stop glowing; a Mimic changes once

Director's decisions after 0.0.12: the Kindlesprite is the creature that lights up, so **no Aetherseed glows** (the
Withered one stays as built); **a Pebble Mimic keeps its first change forever**; the Batch A numbers are kept.
- **Cage** (`scripts/cage.js`): an empty Cage (`wilds:cage`, stacks to 16; 8 iron bars around 1 string) used on an
  Aetherseed puts it inside and becomes a full cage of that look (`wilds:cage_aetherseed_original|bloom|withered`, its own
  item for its own icon), remembering health and the play time it was caught (item dynamic properties; health also in
  the item's lore). Tap the ground with a full cage: the creature comes out with the same look and health, and you get
  the empty cage back. **Wilting:** an Original or Bloom kept more than 30 minutes of play time comes out Withered
  (compared only on release). Caging a Withered seed sends its zombies away; caging frees its home square for a new one.
  Not cageable (message "That creature won't fit in a cage."): Tuskbeast, Pebble Mimic, and later the Frost Lynx and the
  giants. Icons: placeholder iron bars until Codex delivers (`wilds_cage_empty`, `wilds_cage_<kind>_<look>` in
  `TheWilds_RP/textures/item_texture.json`).
- **No glow:** the travelling light is switched off; the clean-up stays, so lights left by 0.0.12 are removed.
- **Mimic:** after its first change of form it never changes again (`wilds:changed`).
- Test hooks: `cage_catch`, `cage_release [minutes kept]`.
- Server test, 0 errors: no light around an Original seed; a hurt Original (7/12) caught and released at 7/12, still
  Original; after 29 minutes still Original, after 31 minutes Withered; caging a Withered with 2 zombies sent them away;
  the Tuskbeast was refused; two Mimics turned to sand on sandstone and stayed sand after 12 s on coal.

## 0.0.12 (24 Nov 2026): Batch A, the Aetherseed's life in the wild

Approved design from the planning chat's build handoff (24 Nov).
- **Wild spawning** (new `core/spawner.js`: a reusable one-per-square spawner, the Tuskbeast's idea made general):
  Original in `dappled_forest`, Bloom in `cherry_grove`, Withered in `roofed_forest(_mutated)`, `swampland(_mutated)`,
  `mangrove_swamp`. Squares of 320 blocks, 7 in 10 fitting squares get one, back 1 real day after it dies (proposals).
- **Withered near villages:** checked every minute per player; with 3+ villagers within 64 blocks, a 1 in 20 chance,
  at most one per village area per real day, 28-40 blocks out from the village, never in `deep_dark`.
- **Bone meal:** Withered -> Original or Bloom (50/50); Original <-> Bloom. Used up as normal (not in Creative).
- **Glow:** Original and Bloom carry an invisible light block (level 10). Every light is recorded on the seed and in a
  world list and removed when the seed dies, turns Withered, unloads or the world reloads; a sweep every 5 s and after
  each load removes any light whose seed no longer holds it.
- **Withered:** purple specks (`obsidian_glow_dust_particle`), no light; follows players holding a torch (main or off
  hand) within 16 blocks; pops placed torches within 4 blocks (they drop as items; lanterns stay); summons a zombie every
  2-4 min (first after 1-2 min), at most 2, and they vanish when it dies or is healed; never attacks.
- Sounds: still the vanilla stand-ins (bone meal, composter) until Codex delivers.
- Test hooks: `seed_spawn`, `seed_visit`, `seed_age`, `seed_light`, `seed_bonemeal`, `seed_zombie`, `seed_snuff`,
  `seed_village`.
- Server test (BDS 1.26.65.1, with Guilds+ 0.9.18), 0 errors: the light followed a moving seed (always exactly 1 block),
  went out when it turned Withered, came back after bone meal, survived a real restart as 1 block, and was removed when
  the seed died or was carried into an unloaded area; 3 placed torches popped off, the lantern stayed; zombies stopped at
  2 and vanished when the seed died; village spawn refused by chance, then spawned, then refused as "already one";
  real biomes: Bloom in a cherry grove, Withered in a dark forest, Original (lit) in a dappled forest.

## 0.0.11 (24 Nov 2026): Mimic luck, the neck warning (third try)

- **Pebble Mimic luck** (Director): 10 % can reach gold or better. Weights 700/200/50/45/5: common 70 %, uncommon 20 %,
  rare (gold) 5 %, diamond 4.5 %, netherite 0.5 %. Server census of 400: 69.0 / 20.8 / 5.8 / 3.8 / 0.8 %.
- **`armor_offset.default_neck`:** still reported on Android in 0.0.10 with no "neck" bone left, so Minecraft makes it
  on every model. Each of the six Tuskbeast models now carries the same one on its root bone (`tools/tusk_looks.py`).
  Harmless either way (it only places vanilla horse-style armour); to be checked on Android.

## 0.0.10 (24 Nov 2026): hovering Aetherseed, Mimic sizes, the neck warning

Director's Android test of 0.0.9.
- **Aetherseed hovers** 1-2 blocks up and glides over crops (allay-style flight: `can_fly`, `navigation.hover`,
  `behavior.random_hover`, no gravity, no fall damage), and is smaller (scale 0.25, was 0.5). Its pulse reaches 3 blocks
  down (was 2). Server test: hovering 1.4 blocks up, one pulse grew 3 wheat.
- **Pebble Mimic:** small = half a large one (scale 0.25, was 0.13). Large unchanged (0.5).
- **The `armor_offset.default_neck` warning, second try:** Minecraft matches any bone with "neck" in its name, so
  `neck_badlands` still clashed. The neck bone is now called `nape` in all six builds (`tools/tusk_looks.py`).
  No shapes changed. Only visible on a device: to be checked on Android.
- The Spanish, Russian, Chinese etc. "Invalid lang file format" warnings come from another pack, not from The Wilds.

## 0.0.9 (24 Nov 2026): Director's first look at the real models

- **Howdah costs 20 emeralds only**, the same in Creative (it was free in Creative, and the 5-item list was cut off).
- **Steps up through snow:** `minecraft:variable_max_auto_step` 1.5625 (also when ridden). Server test: pushed forward,
  it climbed a block topped with snow.
- **Content-log warnings gone** (seen on Android): the archer-stand markers are removed from the models (unused; seats
  come from the entity file), and the Badlands and Tundra neck bones are renamed `neck_badlands` / `neck_tundra` in
  their model and moves files (Minecraft makes a marker from any bone called neck; the kinds' necks sit 1 px apart).
  No shapes changed. Done by `tools/tusk_looks.py`.
- Text: "Tap sneak to get off" (was `action.hint.exit.wilds:tuskbeast`); the beast is called "Tuskbeast" (all kinds).

## 0.0.8 (24 Nov 2026): the real models (Tuskbeast x 6, Pebble Mimic x 10, Aetherseed x 3)

The Director shared the model folders (Codex's v2.0 Tuskbeasts with the kneel and Wounded clips, and the Blockbench
Mimic and Aetherseed).
- **Tuskbeast: one beast, six looks.** Kind by biome (Savanna, Badlands, Tundra; `q.mark_variant`), and build by howdah
  (unarmoured while wild or tamed, armoured with a howdah; `q.variant`). Wounded plays `wounded_idle` / `wounded_walk`
  (`q.skin_id`). Generated by `tools/tusk_looks.py`. All three kinds share one skeleton; all face +Z (turned in game).
- Wild Tuskbeasts appear in savanna, badlands and snowy plains / ice spikes, and take that kind; spawn eggs too.
- **Bug fix: biome names.** Bedrock calls badlands `mesa`, snowy plains `ice_plains`, windswept hills `extreme_hills`.
  The Badlands and Tundra lists and the Stormmantle's list used Java names and would never have matched.
- **Pebble Mimic:** the 10 form models replace the cube (`tools/wilds_models.py`, using a copy of Guilds+'s
  `bbmodel_convert.py`). Clips: standing idle, slow crawl, hit, death. Small = the size of Codex's Mini model (0.13), large =
  half the full model (0.5): proposal, to confirm.
- **Aetherseed:** the 3 form models (original, bloom, withered) with their glow layer. Clips: idle hover, gentle wander,
  hit, death.
- **Android-safe looks:** Mimic and Aetherseed forms now pick their look with `q.mark_variant` (kept in step with
  `wilds:form` by events), no longer with an entity property.
- Server test: 43 Mimics and Aetherseeds, every look matching its form, also after a Mimic turned gold and a seed
  bloomed; Tuskbeast kind and Wounded switch by event; 0 errors.

## 0.0.7 (24 Nov 2026): wild Tuskbeasts, taming, the Tuskbeast menu and the howdah upgrade

Director's decisions of 24 Nov 2026.
- **Wild and rare:** the overworld is cut into 750 x 750 squares; each holds at most one wild Tuskbeast. It appears the
  first time a player is in savanna in that square, 32-40 blocks away. Tamed or dead: a new one may come after 3 real
  days (`tusk/wild.js`). Tuskbeast herds are gone from the landmark list.
- **Taming, borrowed from the horse** (`minecraft:tamemount`): ride it until it stops throwing you off, or feed it
  (hay bale +15, golden apple +10, golden carrot +5, wheat/apple/sugar +3). The rider who tames it owns it (`tusk/tame.js`).
- **The Tuskbeast menu** replaces the Howdah Flag (removed, with its recipe): sneak + tap your beast with an empty hand
  (`tusk/menu.js`). Owner: Build a Howdah, Climb aboard with my guards, Send guards down, Riders (invite/remove).
  Invited players: Climb aboard with my guards. A wild beast gives a taming hint.
- **The howdah is an upgrade:** 10 emeralds, 8 leather, 6 iron ingots, 32 planks (any wood), 8 string (free in
  Creative). Until then the beast has only the neck seat, no chest and no tower. The howdah is hidden on beasts without one
  (`controller.render.wilds.tuskbeast`, by `q.variant`), until the unarmoured model arrives.
- **Felled wonders return after 3 real days** (`landmarks/cells.js`).
- Guild friends: ready for a Guilds+ member tag (`GUILDS_PATCH_PROPOSAL.md`, part 4). Idle until Guilds+ adds it.
- Server test: wild beasts refuse guards; tamed beasts with no howdah too; the howdah refuses a player without the
  materials and builds in Creative (5 seats, 16-slot chest, survives a restart); the tower fired 10 shots, 4 bolt
  bonuses, 2 of 2 zombies killed; wild spawning in a real savanna: 1 beast, no duplicates on repeat visits; killed or
  tamed empties the square; still empty at 71 hours, a new one at 73 hours.

## 0.0.6 (24 Nov 2026): guards never drive

Director (Android, 0.0.5 "works really well"): after he got off to fill the chest, a guard slid into the driver's seat.
Minecraft moves every rider forward one seat when the first one leaves.
- New invisible `wilds:seat_keeper` holds the driver's seat whenever only guards are aboard. It steps aside the moment a
  player climbs on, and a keeper that is not on a beast is removed (checked every half second).
- Crew put back in order no longer drop off the crew list for that split second.
- Server test: 3 forced knock-offs in a row, the keeper is back each time, 4 guards kept, 1 keeper; the tower still fires
  (16 shots, 5 bolt bonuses in 10 s); the Horn-style dismount clears everyone, keeper included.

## 0.0.5 (24 Nov 2026): the beast faces forward, driver on the neck, the howdah tower

Director's Android test of 0.0.4: the beast looked like it walked tail-first, the driver sat in the howdah and couldn't see, the archers sat at the front.
- **Faces forward:** the model was built with its head on the side Minecraft treats as the back. It is now turned 180°
  when drawn (`animation.wilds.tuskbeast.face_forward` on the root bone). The model file itself is unchanged.
- **Seats:** the driver sits on the neck just behind the head (`[0, 6.6, 2.0]`). 4 passenger seats in the howdah's
  corners (`[±0.9, 6.6, 0.55]`, `[±0.9, 6.6, -2.2]`), for archers, crossbowmen or invited players. Guards sit
  (Guilds+ plays Mojang's riding pose).
- **The howdah tower** replaces Path A/B: each seated archer adds 1 arrow every 1.5 s, each crossbowman 1 bolt every 2.5 s
  (faster flight, +2 damage half a second after the hit). Shots leave from the roof at the nearest hostile mob in sight
  (24 blocks) and come from the Howdah chest. The guards' own attacks are untouched. `wilds:archers` is gone.
- **Owner and invites:** the first player aboard owns the beast. The owner taps a player with the Howdah Flag to invite
  them (tap again to remove), or types `/wilds:invite <name>`, `/wilds:uninvite <name>`, `/wilds:invites` (no cheats
  needed). Anyone else who climbs on is put down. New `tusk/owners.js`.
- Only archers and crossbowmen board.

## 0.0.4 (23 Nov 2026): works with Guilds+ 0.9.7's Horn

- Crew re-seating now only happens in the first 30 s after a Tuskbeast loads (when a reload can drop riders). A crew
  member who gets off later, for example from the Guilds+ Commander's Horn "Return to posts", leaves the crew instead
  of being pulled back up within 2 s. (`tusk/seats.js`)
- Retested with Guilds+ 0.9.7: Wilds arrows no longer use up guard arrows or bows, and no walk markers appear around
  seated guards. Results in `PHASE0_REPORT.md`.

## 23 Nov 2026: Linux server retest (packs unchanged, still 0.0.3)

- No pack changes, so the build stays 0.0.3.
- New Linux tools, twins of the PowerShell ones: `tools/bds_install.sh` (install packs into a server world; `-n` for
  Guilds+ alone, `-f` for a fresh world), `tools/bds_run.sh` (headless server; commands through `wilds_cmd.txt`; log
  in `wilds_server.log`), `tools/bds_send.sh` (send commands and print the new log lines).
- Retest with the newest Guilds+ (0.9.6, branch `claude/quirky-euler-ga1ln8`): Guilds+ loads, 1 error instead of 728,
  The Wilds still adds 0. Path B fires with Guilds+ running. Guilds+ charges its guards for Wilds-fired arrows. Results
  are in `PHASE0_REPORT.md`; the proposed Guilds+ fix is part 3 of `GUILDS_PATCH_PROPOSAL.md`.

## 0.0.3 (23 Nov 2026): server-tested, Path B default

- Archer mode now defaults to **B** (Wilds fires for seated crew): on BDS 1.26.65, Path A did not fire.
- Server test hooks: `/scriptevent wilds:test <cmd> x y z [args]` from the console. Commands: `seat`, `move`, `mode`,
  `report`, `mimic_*`, `durability`, `visit`, `audit`, `seed`, `garden`, `garden_state`. Operator-only and harmless in
  normal play.
- `landmarks/cells.js`: the per-player check is now `visit(p)`, so tests can call it.
- Tools: `bds_install.ps1` (install packs into a server world; `-NoWilds` for a baseline), `bds_run.ps1` (headless
  server; commands through `wilds_cmd.txt`), `bds_send.ps1` (send commands and print the new log lines).
- `test_logs/`: server logs for Guilds+ alone and for Guilds+ with The Wilds.

## 0.0.2 (23 Nov 2026): standing archers, no friendly fire

- Decision (owner): archers **stand** on the howdah. Guilds+ mercenaries have no sitting animation, so they already
  render standing. Archer seats moved down to the deck: `[±1.0, 6.95, -1.75]` (deck top y 111 = 6.94 blocks). The
  driver seat moved to the seat surface: `[0, 7.3, 0.56]`.
- New `scripts/tusk/crewguard.js`:
  - Arrows shot by crew standing on a Tuskbeast no longer hurt players. If the game supports
    `beforeEvents.entityHurt`, the hit is cancelled; otherwise the health is given back the same tick.
  - Mounted crew get Guilds+'s own `guilds:stop` event every 2 s, so they don't try to patrol.
- Path B: never fires if a player is in the line of fire.
- `wilds:status` shows friendly-fire blocks and refunds.
- New docs: `CODEX_HANDOFF_TUSKBEAST_MODELS.md` (standing anchors, kneel and Wounded clips) and
  `GUILDS_PATCH_PROPOSAL.md` (one-line Guilds+ change, not applied).

## 0.0.1 (23 Nov 2026): Phase 0 prototypes

New pack pair: The Wilds BP/RP. BP header `30ecdda1-935a-4d7b-a91a-5d24a0daf938`, RP header `eb9b2d9f-8189-4f9b-a3e4-7f95d0e78436`.
Requires @minecraft/server 2.6.0 and min engine 1.21.90, the same as Guilds+ 0.9.6. No experimental toggles.

- `wilds:tuskbeast`: Savanna armoured model, 3 seats, Wounded state (P0-2, P0-3). The model, animation and texture are
  copied unchanged from the owner's Savanna Tuskbeast/Armored folder.
- `wilds:howdah_flag`: a one-tap board/dismount item, with a shapeless recipe of stick, string and any planks.
- `wilds:pebble_mimic`: affinity rolled at birth, 10 forms, 2 sizes, placeholder cube (P0-4).
- `wilds:landmark_marker`: 1,500-block cell placement with persistent records, placeholder marker (P0-5).
- `wilds:aetherseed`: 3 forms with 45 s targeted pulses, placeholder cube (P0-6).
- Scripts: `core/util.js`, `tusk/seats.js`, `tusk/durability.js`, `mimic/affinity.js`, `landmarks/cells.js`,
  `aether/pulse.js`, `main.js` (test commands).
- Tools: `tools/check_collisions.ps1` (P0-1 static check), `tools/package.ps1` (builds `dist/*.mcaddon`).
