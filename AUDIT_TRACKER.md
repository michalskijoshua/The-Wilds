# The Wilds: audit tracker (v0.0.18 audit, development handoff of 24-25 Nov 2026)

Status words (from the handoff):
- **Fixed and tested**: built and checked on the Linux Bedrock Dedicated Server (1.26.65.1) with Guilds+ 0.9.18. Still
  needs an Android check where marked.
- **Implemented, awaiting runtime test**: built and syntax-checked, not exercised on a server.
- **Partially implemented** / **Blocked by API limitations** / **Deferred by design** / **Not started**.

"Server-tested" never means "Android-tested". Anything a player sees or touches still needs the Director's phone.

## Checkpoint A: critical stabilization (The Wilds 0.0.19)

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW-01 | Script API compatibility | Fixed and tested | Every API used was checked against Mojang's `@minecraft/server` 2.6.0 and `@minecraft/server-ui` 2.0.0 type packages (npm). `BiomeTypes` is not in 2.6.0: removed (it was only used by a test command). 2.6.0 shipped with Minecraft 1.26.10, so `min_engine_version` is now 1.26.10 in both packs (was 1.21.90). No experimental APIs. Loads with 0 errors. |
| TW-03 | Survival item transaction safety | Fixed and tested (cage); implemented, same helper (bone meal, Lynx treats) | New `core/txn.js`: each exchange re-checks player, slot, item, count and distance when it actually runs, takes payment first, refunds on failure; one exchange per creature at a time. Server test with a stand-in player: normal catch/release; release twice refused; switched slot, busy creature, 10 blocks away, cage moved before release: all refused with nothing lost (3 cages accounted for every time). Spawn eggs: Creative-only duplication, left as is (by design). |
| TW-04 | Frost Lynx ownership persistence | Implemented, awaiting runtime test | Confirmed: the `tameable` component is gone when the tame event fires. The player who fed it is recorded at the feeding (`wilds:feeder`) and becomes the owner (`wilds:owner`, a player id, saved on the entity: survives restarts and dimension changes). Needs a real player taming on Android. |
| TW-05 | Spawn record reconciliation | Fixed and tested | `core/spawner.js` records: species, square, entity id, dimension, spawn spot, reservation time, last confirmed time and position, misses. Failed spawn or a reservation with no creature after 60 s goes back to pending. An unloaded creature is never counted dead; lost only after 3 checks in a row with its last spot loaded and watched. Death, cage and taming are recorded at once. The Tuskbeast now uses the same spawner; records from before 0.0.19 are carried over and their beasts adopted. Tested: carry-over and adoption, quiet removal lost at the 3rd check, stale reservation back to pending, death recorded at once. |
| TW-09 | Mounted-attacker immunity | Fixed and tested | The `is_riding` damage-sensor rule is gone. A Tuskbeast only ignores damage from someone riding that same beast (`beforeEvents.entityHurt`; arrows count by their shooter). Tested: own seated crew blocked; a guard riding a second Tuskbeast does damage (10 -> 4 after the beast's 0.4 armour). |
| TW-10 | Blanket mercenary immunity | Fixed and tested | The `ironhome_mercenary` damage-sensor rule is gone. Tested: a guard on foot does damage; own crew blocked. |
| TW-12 | Guard dismount permissions | Fixed and tested | "Send guards down": the beast's owner sends down every guard; an invited rider only their own (`ih_merc:<their id>`). Tested: an invited rider could not send the owner's guards down; the owner could. Guild allies: waiting on Guilds+ membership (TW-55). |
| TW-13 | Crew restoration conflicts | Fixed and tested | The crew record drops a guard the moment he is sent down. Re-seating after a load now only lasts 10 s (was 30) and only for guards still within 4 blocks of the beast. Tested: sent-down guards stayed off; a seated guard stayed seated through 3 restarts. |
| TW-15 | Deferred menu validation | Implemented, awaiting runtime test | Tuskbeast menu and Frost Lynx menu re-check player and creature validity, dimension, distance and permission when a choice is made. Needs a real player (menus can't be opened on the server). |
| TW-22 | Summoned zombie lifecycle | Fixed and tested | Each run of summons has an id stamped on its zombies; it is recorded as ended when the seed dies, is caged or healed, and only zombies of ended runs vanish. Unseen zombies still count towards the limit of 2 for 10 minutes. Tested: zombies stayed while their seed was far away (unloaded); a seed that died took only its own zombie. |
| TW-24 | Dimension-aware pulse deduplication | Implemented, awaiting runtime test | Key is now `dimensionId:x:y:z`; a flower placed by a Bloom pulse is added to the touched list. |

## Checkpoint B: existing creature gameplay (The Wilds 0.0.20)

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW-02 | Pebble Mimic natural spawning and breeding | Fixed and tested (spawning, babies, growing up); breeding by a player awaits Android | Natural spawning (`mimic/life.js`, Claude's numbers): every 60 s per player, 3 in 10, at most 4 within 64 blocks, 12-28 blocks away, on open stone-family ground (stone, gravel, sand, clay, tuff...) or on a cave floor near a player below y 50. Breeding with cobblestone (native `breedable`); babies grow up in 20 minutes into small or large; parents rest 5 minutes; names work (`nameable`). Tested: spawned on stone, never on grass; 200 babies grew into 98 large / 102 small with their luck unchanged. |
| TW-18 | Resource progression and balancing | Fixed and tested | Each baby rolls its own affinity at birth with the unchanged odds (entity file, once: births don't re-roll on reload). 200 babies: 68 / 22.5 / 4.5 / 5.0 / 0 %. One change of form, drops (a baby drops like a small one) and transformation rules unchanged; wild and bred treated the same. |
| TW-19 | Aetherseed home behaviour | Fixed and tested | `aether/roost.js`: a homed seed gliding back from 8 blocks ended within 2 blocks of its Roost; crossed a fence row; the bond survived restarts. Real model and icon since 0.0.23 (`assets/aetherseed_roost/`). |
| TW-27 | Population management | Fixed and tested | One seed per Roost, one Roost per seed (both sides checked), Roosts 8 blocks apart (a second one 4 blocks away was given back), Withered can't be homed. No global cap. |
| TW-20 | Collision-safe torch attraction | Fixed and tested | `core/move.js`: one small step at a time with a ray check; rises at most 2 blocks above its target (over fences, never up walls); otherwise waits. Tested: never passed a wall or a roof; floated over a fence. Doors: closed doors block the ray (not separately tested). |
| TW-25 | Guilds+ crop compatibility | Fixed and tested | `core/crops.js`: 21 Guilds+ crops read from the Guilds+ 0.9.18 build (`guilds_farming:crop_<name>`, state `guilds_farming:age` 0..3, farmland) plus the vanilla crops. Tested: Original grew a tomato, corn and wheat; Withered shrank all three. Without Guilds+ those blocks never exist. |
| TW-36 | Bloomling spawn safety | Implemented, awaiting runtime test | Each group member gets its own spot (ground within 3 blocks of the group's height, open air or a plant, allowed for that look); members with no valid spot are skipped. |
| TW-37 | Real parents | Fixed and tested | `core/lifecycle.js`: parents are the adults fed a breeding item within the last 35 s, closest to the baby. Tested 8 times with an unfed adult standing closer: every baby took a fed parent's look. Breeding by a real player awaits Android. |
| TW-39/40 | Cage state preservation | Fixed and tested | The cage keeps name, baby or adult, growth left, breeding rest left (and health, look). Tested: a named baby came out named, a baby, with its growth time untouched after 40 simulated minutes; a resting parent kept its rest. Aetherseed wilting still counts (on purpose). |

**Also found and fixed:** `world.getAbsoluteTime()` stops when the daylight cycle is off and jumps with `/time set`
(seen on the server), so the 0.0.13 wilting timer froze in such worlds. New `core/clock.js` counts play ticks and is
saved in the world; wilting, growing up and resting use it. Tested: it ran with the daylight cycle off and carried on
after a restart.

## Checkpoint C: companion system (The Wilds 0.0.21)

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW-30 | Companion incapacitation | Fixed and tested (server); the lying-down look awaits Android | `companions.js`: lethal damage to a tamed companion is cancelled in `beforeEvents.entityHurt` (one huge hit included) and it is knocked out at 1 health: no movement, no fighting (its defend group is removed), no tricks, immune, no loot, still owned. Raw meat heals 4; it gets up at 10. Wild ones stay mortal. Look: the Director's `death_collapse` then `lying_dead` (`q.skin_id == 2`). Tested: wild lynx died; tamed: a 5 hit landed, a 500 hit -> knocked out at 1, a later hit did nothing, fed 1 -> 5 -> 9 -> 13 and stood up; lethal fall -> knocked out in place; knocked out and restored through a restart. |
| (rescue) | Environmental emergency rescue | Fixed and tested | Lava, fire, magma, drowning, suffocation, void: moved to safe ground within 8 blocks, else beside its owner (any dimension), else its Wander home, else its last safe spot (recorded every 5 s); stays knocked out; at most once per 3 s. Tested: lava pool -> moved to the edge; water pit -> moved out; buried in stone -> moved up into the air; void (y -70, owner offline, no home) -> back to its last safe spot. |
| TW-31 | Owner combat assistance | Implemented, awaiting runtime test | `minecraft:behavior.owner_hurt_target` added; targets exclude players, other Frost Lynxes, Guilds+ guards and any tamed creature (no guild-ally data exists yet: TW-55). Defending (`owner_hurt_by_target`) kept. Both are removed while knocked out. Needs a real owner. |
| TW-32 | Bounded wandering | Fixed and tested (compromise) | Wander records the spot (with dimension) as home, saved on the creature. The entity file's own home behaviour did not bring it back on the server, so the script pushes it home (physics impulses, walls still stop it) while it is more than 12 blocks away. Tested: carried 35 blocks away, it was back within 12 in about 15 s. |
| TW-33 | Persistent companion registry | Fixed and tested (records, recall); Whistle awaits a player; Guild Table blocked on Guilds+ | World record per companion: uid, species, variant, name, owner id and name, health, knocked out, mode, home, last place and dimension, waiting recall; written only on change; last place also saved the moment it unloads. Recall: loaded -> moved to safe ground by the caller; unloaded -> a short ticking area at its last place loads it, then it is moved; if that fails it waits and is delivered the next time it loads (seen working). Never a replacement, never a heal, owner only (a stranger was refused). **Companion Whistle** (bone + iron nugget, placeholder bone icon) opens the list. **Guild Table:** The Wilds side done (script events), Guilds+ part: `GUILDS_PATCH_PROPOSAL.md` part 5. |

## Checkpoint D: architecture and expansion readiness (The Wilds 0.0.22)

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW-42 | World-specific landmark plans | Fixed and tested | `world.seed` (in 2.6.0) is hashed into every cell's plan; a saved random salt is the fallback. A cell's plan is saved the first time it's seen, so existing records are never re-planned (no duplicates on upgrade). Tested: two worlds, different plans for the same cells; the same world kept its plan through restarts. |
| TW-43 | Large creature clearance | Fixed and tested | Per species: footprint, height, flying (and height above ground). Ground creatures need solid, dry ground under the whole footprint; plants and petals count as free space. Tested: a 5x5x9 Colossus refused under a low roof, a 3x3x4 Oni Cairn fitted. |
| TW-44 | Landmark proximity | Fixed and tested | Never closer than `minPlayer` to any player (Oni 40, giants 48, Serpentwreath 64; proposals); candidates searched toward the anchor first, then around, at that distance to +24. Tested: an Oni Cairn appeared 55.5 blocks from the visitor in a real cherry grove. Coordinates appear only in test commands and the (off by default) debug log. |
| TW-45 | Species-specific lifecycle | Fixed (configuration); default kept | Each species has its own `returnMs` (all still the 3-day default) and a role. Serpentwreath: "rare high-altitude wonder (not a boss, not tameable)", flying, 24 blocks above ground. |
| TW-46/47 | Proximity and staggering | Fixed and tested | Aetherseed pulses: at most 4 seeds per second, the rest wait their turn; nothing is switched off for being far from a player (only loaded creatures run anyway). |
| TW-48 | Sunflower detection cache | Implemented, awaiting runtime test | Results kept 60 s per 8x8 area, then re-scanned. |
| TW-49 | Persistent data writes | Fixed and tested | Square records, companion records and Roost records are written only on change (since 0.0.19-0.0.21). Growth: one small record per visited square and kind; acceptable, noted. |
| TW-50 | Runtime map cleanup | Implemented, awaiting long-run test | Tower and howdah maps, Lynx hiss times, exchange locks and rescue times are pruned every minute. |
| TW-51 | Legacy light migration | Fixed and tested | Once no light is recorded and no loaded seed carries one, `wilds:lights_done` stops the scans; a late 0.0.12 seed still drops its own light when seen. |
| TW-52 | Death event optimisation | Fixed | Death listeners only fire for their own creatures (crew: the two ranged guards; squares: the three square species; others already filtered). |
| TW-53 | Diagnostic logging | Fixed and tested | Debug log off by default; `/scriptevent wilds:log on|off`. Errors always reported, the same one at most once a minute with a count. |
| TW-54 | Exception isolation | Fixed | Riders, crew, tower, Withered seeds, pulses, lights, companions, growing up, spawners: each creature is handled on its own (`each`), so one bad entity never stops the others; errors are reported, not swallowed. |
| TW-55 | Guild membership permissions | Fixed | Checked: Guilds+ 0.9.18 has no guild-member tag. The tag now only counts once Guilds+ announces `membership.v1`. Invites work as before. |
| TW-56 | Capability detection | Fixed and tested | `core/integration.js`: mercenaries, ownership, stop, crops detected one by one; membership, alliances, wounded and the Guild Table only when Guilds+ announces them (`wilds:guilds_hello`). Tested: `{"mercenaries":true,"ownership":true,"stop":true,"crops":true,"membership":false,...}`. |
| TW-57 | Wounded mercenary eligibility | Fixed and tested | Checked: Guilds+ 0.9.18 has no wounded or knocked-out guard state. The Wilds' rule: a guard at a quarter of his health or less isn't boarded and doesn't count for the tower (also a `guilds_wounded` tag if Guilds+ adds one). Tested: archer at 3/20 -> only the crossbowman's bolts were fired. |

## v0.0.23 QA register, Patch A: item conservation and multiplayer authority (The Wilds 0.0.26)

Tested on BDS 1.26.66.1 with console stand-in players; `core/txn.js` also has a unit test with a mock inventory
(`tools/tests/run.sh`, 15 checks). Anything a real player touches still needs an in-game check.

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW-58 | Exact transaction refunds | Fixed and tested (unit) | Confirmed: a failed exchange refunded the whole old stack (64 -> 127). Now the consumed amount only, with the item's data, at most once; into the slot, else the inventory, else at the feet, else owed (`wilds:owed:<player>`, delivered once on next join). Unit-tested: 64->63->64, second refund no-op, name/lore kept, switched slot takes nothing, full inventory drops exactly 1, player gone -> owed -> delivered once. Cage catch now takes the creature in *before* handing over the full cage (no duplicate if that fails). |
| TW-59 | Native Lynx ownership | Fixed and tested (unknown tamer); implemented (real tamer) | The taming component lives in its own group `wilds:tameable`, kept through the tame event, so the game's own `tamedToPlayerId` is read, then the group is removed. Fallback: exactly one feeder in the last 2 s. Never the nearest player: unknown = unowned (`wilds:owner_unresolved`). Pre-0.0.26 wild lynxes get the component back when they load. Tested: tame with no tamer -> unowned, component removed. A real two-player race needs an in-game test. |
| TW-60 | Unloaded Roost occupancy | Fixed and tested | A stored occupant counts even when unloaded; the menu says it is away and offers "Let it go". Tested: home a seed, send it 6000 blocks away (unloaded), second assignment refused; after "Let it go" the new seed was accepted. |
| TW-61 | Recall registry concurrency | Fixed and tested | The registry is never held across a wait; every write re-reads it and changes only that companion's recall field. Ticking area removed in `finally`; our own leftover areas removed at world load. Tested: unloaded lynx 8000 blocks away recalled, area gone afterwards. |
| TW-64 | Recall locking and chunk budget | Fixed and tested | One recall per companion at a time, 3 s cooldown, at most 2 temporary areas at once (others wait in the record). Tested: a second recall during the first -> "already on its way". |
| TW-65 | Full-inventory Roost refund | Fixed (unit-tested helper) | The too-close refund uses `give()`: partial fits drop only the leftover; a player who left is owed it. |
| TW-70 | Guilds+ capability trust | Fixed | `wilds:guilds_hello` only counts from another pack's script (source Server, no entity/block), only known capability names. A player's /scriptevent is ignored. Permissions still checked per player. |
| TW-71 | Recall authorization | Fixed and tested (stranger) | Owner re-checked at start and right before the teleport. Guilds+ `wilds:recall`/`wilds:companions`: pack source only; the player must be online and own it; the destination must be within 6 blocks of that player. Tested: a stranger's recall -> "not yours". |
| TW-90 | Howdah construction transaction | Fixed (unit-tested payment) | Owner, tame state and "no howdah / not being built" checked at payment; beast locked; exact 20 emeralds from split stacks; a build flag blocks a second build in the same tick; if the howdah hasn't appeared 5 ticks later the exact emeralds come back. |

## Patch B: persistence and spawning (The Wilds 0.0.27)

Director 30 Nov 2026: clean installs on new worlds only, so no save migration; code for older worlds was removed.

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW-62 | Registry storage | Fixed and tested | New `core/store.js`: one property per record plus an index in chunks of 400 ids. Companions (`wilds:comp:*`) and Roosts (`wilds:roost:*`) use it; writing one record never rewrites the others. Unit test: 1000 records, 3 index chunks, nothing over the 32 767-char limit, update/delete/orphan pruning. Server: tamed lynx recorded and listed. No migration (clean installs). |
| TW-63 | Single incapacitation | Fixed and tested | The first lethal hit marks the companion "going down" in memory at once; every later hit before the knock-out lands is cancelled. Server: 3 lethal hits in one tick -> knocked out once (downs 1), alive at 1 HP; again while down -> still 1. |
| TW-68 | Square reconciliation | Fixed | The record takes a creature's exact spot when it unloads; before a miss counts, it is searched by its square tag within 96 blocks of that spot and adopted if found. Lost still needs 3 watched misses. |
| TW-69 | Landmark reservations | Fixed and tested | Landmark id stored after spawning; a reservation with no id after 60 s goes back to pending; 3 watched misses (also searched by key tag) -> felled, returns after its return time. Server: faked crashed reservation -> pending. |
| TW-72 | Legacy light migration | Closed (removed) | The 0.0.12 light-block clean-up was deleted with the other old-world code (no old worlds). |

## Patch C, batch 1 (The Wilds 0.0.28)

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW-66 | Roost spacing | Fixed and tested | Director left it to Claude: 8 blocks **horizontally** (no stacked Roosts; their pulses would overlap). Server: Roost 5 blocks straight above refused, 9 blocks across accepted. |
| TW-79 | Mimic baby feeding | Fixed (needs player test) | Confirmed: feeding a baby sped it up with nothing consumed (its ageable had no feed list). Now the native ageable takes exactly 1 cobblestone, and the shared clock moves on only when the slot really shrank by one (or in Creative). |
| TW-80 | Pickaxe compatibility | Fixed and tested | Pickaxe = item tagged `minecraft:is_pickaxe`, or a vanilla pickaxe id. A name ending in `_pickaxe` alone no longer counts. Drop table unchanged (tested). |
| TW-81 | Mimic habitat | Verified, no change | The natural-spawn surface list holds no polished blocks (anchored list: stone, cobblestone, andesite, diorite, granite, tuff, deepslate, gravel, sand...). Transformation list in `affinity.js` is separate and unchanged. |
| TW-82 | Native naming, no release | Fixed | Every creature has `minecraft:nameable` and no handler intercepts a name tag; the companion registry now picks up a new name immediately. No release/untame/transfer exists anywhere. |
| TW-83 | Recall resets stale home | Fixed | After a recall the Wander home is cleared and the mode becomes Follow; a knocked-out companion stays down (no heal, no movement) and follows once it gets up. |
| TW-87 | Difficulty and spawning settings | Fixed and tested | Scripted natural spawns (Tuskbeast/Aetherseed squares, village Withered seeds, Bloomlings, Mimics, landmarks) stop when `doMobSpawning` is false; native spawn rules (Lynx, Kindlesprite) follow it natively. Withered zombie summons stop in Peaceful (plant/torch effects continue). Server: Peaceful -> "peaceful", Normal -> summoned. |

## Patch C, batch 2 (The Wilds 0.0.29)

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW-67 | Bloomling parent inheritance | Implemented (breeding needs a player) | Native first: `mutation_factor` 0 on the breedable passes a parent's look (mark_variant) to the baby. The fed-pair tracking is now only a check: the native look stands if it matches a tracked parent (or none were tracked); otherwise a tracked parent's look is used. Counters `nativeLook` / `trackedLook` in bloomStats show which path happened in play. |
| TW-84 | Whistle registry management | Implemented (menus need a player) | Lists every owned companion: name, species, health, mode, last dimension/place, "nearby" or "seen N min ago", knocked out / gone. Tap: Call it to me, or (only for a companion confirmed dead) Dismiss its record. Owner re-checked at every step; unloaded is never treated as gone. |
| TW-85 | Cage identity and wilting info | Implemented | Lore: quoted custom name, health, Baby/Adult, and "Withers after 30 minutes in a cage" on Original/Bloom Aetherseed cages. No live countdown, no inventory scan. |
| TW-86 | Roost selection and visual state | Fixed and tested | Codex's three appearances (Empty / Original / Bloom) integrated as block state `wilds:occupant` 0/1/2 on the same block and item. The menu lists nearby Original/Bloom seeds by name, form and distance; the chosen one is re-checked on submit. The look follows the record (assign, free, cage, death, bone-meal form change, reload). Server: empty 0 -> Bloom homed 2 -> freed 0. |

## Patch C, batch 3 (The Wilds 0.0.30)

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW-88 | Tuskbeast animation and behaviour | Fixed and tested (stomp, charge, grazing); implemented (kneel, shake, trumpet need a player/menu) | `tusk/anim.js`, existing clips on all six models. Grazing: eat_grass while idle (no block eaten). Shake: wild, once on crossing half health, reset above half. Trumpet: ambient with 90 s cooldown and at a charge. Kneel: on menu open, held while any menu is open (per-player refcount, 60 s safety, released on player leave), rise on close; movement 0 while kneeling; skipped if moving or just hurt. Wild retaliation: charges only the player who hurt it, wind-up 1.3 s, one ram hit (6) with knockback at 0.6 s into the clip. Driver stomp: **jump while driving** (native horse jump input: space / mobile jump / controller A, so dismount and attack are untouched); rear_stomp, impact at 1.5 s, monsters within 4 blocks in front: 8 damage + knockback once; never riders, players, guards or tamed animals; 5 s cooldown. Server: stomp hit 2 zombies; charge rammed once (cow 10 -> 3); grazing fired. Tuning numbers are proposals. |
| TW-91 | Frost Lynx animation states | Implemented | Controller (via `tools/lynx_build.py`, which now also builds the 3 coats): stalk_prey while a wild lynx moves toward a target; injured wild state (skin_id 3) rests (sit_idle) and limps (slow roam_walk); listen_and_peek now and then when standing idle (script, 15 s checks). Hiding (slip/hidden/emerge) not wired: it needs a cover rule the design doesn't define yet. Rest/limp/get-up clips still wanted from Codex (Codex queue section 5). |
| Phase II | Injured wild Lynx rescue | Fixed and tested | 1 in 12 natural spawns is injured (set once at spawn): 4 HP, 40% speed, can't hunt, no natural healing. Raw meat heals 4 per piece (exact payment); at 12 HP it bonds with that feeder through the native `tame(player)` (owner = game's record). Damage never creates the state. Server: injured 4 HP slow -> 8 -> 12 tamed, normal speed, hunting removed; a healthy lynx hurt to 4 HP is not injured. |
| TW-78 | Bestiary | Implemented | Wilds Field Guide (book + wheat seeds since 0.0.33; book + feather clashed with Guilds+): one page per creature (Frost Lynx, Kindlesprite, Tuskbeast, Pebble Mimic, Aetherseed, Bloomling) plus "Handy things": habitat, meeting, food, taming/bonding, breeding, carrying, harvesting, risks, in simple language. Discovery/collection progress left as concept work. Interim icon. |
| TW-92 | Existing-world exploration | Verified | All scripted spawns run from player visits in loaded terrain; Lynx and Kindlesprite use native spawn rules, which work in explored chunks. No chunk-generation-only events. Landmark models (Oni, Colossus, Serpentwreath) still placeholders: separate integration task. |

## Phase II art (The Wilds 0.0.33)

Drive handoff "THE WILDS v0.0.32 | Phase II Claude Implementation Handoff". Tested on BDS 1.26.65.1 next to Guilds+
0.9.38. "Server-tested" never means "device-tested": nothing below was looked at on a screen.

| Item | Status | Notes |
|---|---|---|
| Lantern models, atlases, icons | Implemented, awaiting device check | Ids, atlas keys and paths unchanged; 34 of Codex's 35 resource files are byte-identical to the delivery (`SHA256SUMS`); the Kindlesprite clip file differs only by enter_lantern holding its last frame. Loads with no content-log errors. Hanging placement, look on Android: device. |
| Kindlesprite entry | Fixed and tested | A wild sprite flew to a placed lantern, switched to enter mode (speed 0), was removed at 1.7 s; the lantern became a lit Hearth lantern. Recapture into a placed lantern: same. |
| Kindlesprite exit | Fixed and tested | Released sprite appears in exit mode (speed 0, untouchable) for 1.35 s, then anchored mode. First-frame pop: guarded twice (spawned in exit mode; client scale 0 for 0.15 s), device check needed. |
| Follow / anchored clips | Anchored tested; follow implemented | Follow needs a player holding the lantern. |
| Abilities with clips and cues | Tested: Hearth, Frost, Umbral, Autumn; Verdant implemented | 13 ability uses in 9 s; Ward pushed a zombie away; Autumn grew 3 wheat. Verdant needs a player near. |
| Never dies (lethal hit) | Fixed and tested | A 50-damage hit sent it back into its lantern (entry clip, no death). Hits during an entry/exit clip are ignored. |
| Frost Lynx clips | Implemented, awaiting device check | Controller states follow the same skin_id the rescue and knock-out already set (re-tested: injured lynx healed and bonded at 12 HP; knocked out at 1 HP, fed). |
| 21 inventory icons | Implemented, awaiting device check | Through `assets/armour/*/icons` (armour tool) and the lantern assets folder. |
| Selective emission (masks) | Deferred | Stored in `assets/phase_ii/emissive_masks`; blocks already give real light. |
| Guilds+ 0.9.38 compatibility | Fixed and tested | `tools/guilds_compat.py`: Field Guide recipe clash fixed, then 0 problems. Runtime: both packs load with no errors; two hired guards (Guilds+ test build) boarded a howdah (2 seated, crew record 2) and their seated hits on their own beast were blocked. Summoned guards without a Guilds+ hiring record now turn into pillagers (Guilds+ rule since 0.9.38), so tests must hire through Guilds+. |

## QA TW33 and Phase II (The Wilds 0.0.34)

Drive handoff "THE WILDS v0.0.33 | Claude Handoff — Stabilization & Regression QA". BDS 1.26.65.1 next to Guilds+ 0.9.38
(release build). There are no real players on the test server: anything that needs one (menus, holding items, real
attacks by a player, armour on a player) is "awaiting device test". Decisions: `docs/DECISIONS_v0.0.34.md`.

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW33-01 | Released sprite recovery | Fixed and tested (draw home); follow catch-up awaiting device | Using the lantern (or tapping a placed one) when the sprite is far, unloaded or in another dimension: the record turns contained at once and the old body is removed (now, or the moment it loads: duplicate check). Tested: released, drawn home, record contained, body gone. A held lantern whose sprite has not been loaded for 3 s spawns it beside the holder (portal travel). Last place and dimension saved on unload. |
| TW33-02 | Recapture slot identity | Fixed | Every item swap finds the lantern of that exact bond (used slot, else anywhere, else offhand) or does nothing; recapture by interaction checks bond, distance, dimension and that the lantern is still in hand before the record changes. |
| TW33-03 | Transfer/control | Fixed (Claude: lanterns are giftable) | Record keeps owner (finder) and bearer (last holder); lethal return relights every copy of the bond in every online inventory; messages go to whoever holds the lantern, else the bearer, else the owner. |
| TW33-04 | Lantern block lifecycle | Fixed and tested | Every 10 s, a bonded lantern recorded on a loaded block that is no longer there: moved along a line within 12 (piston) -> re-marked; else the lantern item drops there once. Tested with /setblock air: item dropped, record "item". Unloaded spots untouched. |
| TW33-05 | Stale lure claims | Fixed and tested | Claims are sprite -> lure; every end (break, expiry, retarget, bond) releases only its own claim. Two wild sprites at one lure: one bonded, the other stayed wild and free. |
| TW33-06 | Competing taps | Fixed | One lure per lantern; the first caller keeps it (a second player is told); the entry completes only with the lure's token. |
| TW33-07 | Cross-dimension recall | Fixed | Local recapture needs the same dimension; otherwise the bond pulls it home. |
| TW33-08 | Autumn crop registry | Fixed | `core/crops.js` CROPS (vanilla + Guilds+) plus a berry adapter (Aetherseed pulses unchanged); 25% per crop, at most 3 per pulse, once per crop per 8 s across all sprites. |
| TW33-09 | Stale Roost menu | Fixed | Let it go only frees the seed the menu showed; an empty-Roost choice re-checks it is still empty. |
| TW33-10 | Bloomling cap overshoot | Fixed | Group size limited to the room left under 8. |
| TW33-11 | Recall feedback | Fixed | Distinct messages: busy, far, another dimension (named), out of reach. |
| TW33-12 | Bond id in lore | Fixed and tested | Item dynamic property `wilds:bond` (tested: property set, lore without the id). Lore keeps name and colour. |
| TW33-13 | Standalone mount menu | Fixed | Without Guilds+: "Climb aboard" (seats the player only). |
| TW33-14 | Field Guide recovery text | Fixed | Lost sprite and gifts explained. |
| TW33-15 | Kindlesprite scheduling | Fixed | Holders read once per tick (bond -> player map); Autumn scans once per pulse (4 layers, not 5) and re-checks only what it acts on; per-target cooldowns pruned every 30 s. |
| TW33-16 | Colossus curl without timer | Fixed and tested | Deadline saved on the Colossus; checked every second, also after loading. Also fixed: curling stripped its movement for good (group rule). Tested: curled, uncurled after 30 s, walking speed back. |
| TW33-17 | Stale recall destination | Fixed | A waiting recall stores who called; it goes to the owner's current spot and dimension when the companion loads, waits while they are offline. |
| TW33-18 | Tuskbeast kneel recovery | Fixed | `wilds:kneeling` saved on the beast; loading or the 5 s loop stands it up if no menu holds it; kneel loops cleared when the beast is gone. |
| TW33-19 | Lynx ally targeting | Fixed (Claude) | owner_hurt_by_target has the same filters as owner_hurt_target: no family friendly fire. |
| TW33-20 | Lynx hide trick | Fixed | Holds still (stay group) for the trick, no second trick meanwhile, its mode comes back; hurt ends it at once. |
| TW33-21 | Cage release clearance | Fixed | Aetherseed needs 2 open blocks, Bloomling 1; blocked: the full cage stays, with a message. |
| TW33-22 | Basalt heat causes | Fixed (Claude) | Campfire and soul campfire count as fire; magma still hurts; lava still half. |
| TW33-23 | Whistle coat | Fixed | Species-specific coat (Lynx: minecraft:variant); coat names shown. |
| TW33-24 | Whistle loaded vs nearby | Fixed | Nearby (32 blocks, same dimension), N blocks away, in the Nether/End, out of reach. |
| TW33-25 | Mimic affinity text | Fixed | Field Guide explains that most Mimics can only turn common. |
| TW33-26 | Lynx feeding text | Fixed | Raw meat heals 2 hearts every time. |
| TW33-27 | Concurrent boarding | Fixed | Each guard merges only his own id into the crew record as it is at that moment; seat, ownership, fitness and rider re-checked; Send guards down cancels guards on their way. |
| TW33-28 | Breeding guesses | Fixed | Parents only when exactly two fed adults; Bloomling babies always keep the engine's look. |
| TW33-29 | Sprite release clearance | Fixed | Release (hand or lantern) and follow teleports pick a spot with 2 open blocks; none: refused with a message, nothing consumed. |
| TW33-30 | Lure lifetime | Fixed (Claude: both) | Placing a lantern calls for 20 minutes; tapping one keeps it calling until a sprite comes or it is broken. Kept through restarts (at most 16 per player, 48 per world). |
| TW33-31 | Stormmantle spawns | Fixed and tested | Removed from planning and placing; marker entity, render controller and name deleted. |
| TW33-32 | Landmark reconciliation | Fixed | Overworld only, last confirmed place kept (and saved on unload), one check per record per pass, misses 25 s apart; deaths only count for the record's own creature. Same once-per-pass and spacing in the Tuskbeast/Aetherseed square spawner. |
| TW33-33 | Withered torches | Fixed (Claude) | Torch, soul torch and copper torches only; redstone torches and other add-ons' items are left alone. |

| Phase II item | Status | Notes |
|---|---|---|
| Kindlesprite stacking (§18.1) | Implemented | Per-target cooldowns per kind across all sprites; nearest Hearth/Umbral moves a monster (tie: lower id), shared 2 s / 1.5 s; Frost refresh 3 s; Verdant never shortens a stronger Regeneration. |
| Carapex (7) | Fixed and tested (spawn, looks, fight vs husk, flower visit); player fights awaiting device | Fight: warned, 2 attacks, 1 hit. Flower visit flew to a poppy. Drops by kill: loot tables per colour (not killed by a player on BDS). |
| Gloom Moth | Tested (lantern attraction); gust awaiting device | Found a lantern 8 blocks away and hovered. |
| Wildlife wave 5 | Tested | All load; Vinecrawler brought 2 Broodlings once; Cliffjaw and Vinecrawler fought a husk (12 attacks, 10 hits); Shelltortoise tucked and came out; Timberhorn stripped oak and spruce logs. |
| Oni Cairn trial | Tested with a stand-in | Start: trial group, boss bar, 240 HP; damage from a non-participant blocked; defeat: dormant, heart recorded for the challenger (owed delivery). Real fight: awaiting device. |
| Colossus defence | Tested | First hit: warning + curl; same attacker after uncurling: one strike, then curl again. |
| Armour (18 sets) | Built and loaded; effects awaiting device | Recipes (incl. wool tag), repair items, family tags load with no content-log errors. Previews of the assembled pieces checked from the geometry. |
| Field Guide Seen | Implemented, awaiting device | Needs a player. |
| Guilds+ compatibility | Tested | `tools/guilds_compat.py`: 0 problems; both packs load with no errors. |

## QA TW34 (The Wilds 0.0.35, 2 Dec 2026)

Drive: "THE WILDS v0.0.34 | Claude Handoff — Phase II Stabilization & Regression QA". Server: BDS 1.26.65.1, alone and with
Guilds+ 0.9.41 (test build). "Server-tested" = exercised with test hooks (`scripts/dev/tests.js`); no real players.

| Id | Issue | Status | Notes |
|---|---|---|---|
| TW34-01 | Colossus defensive state can stick | Fixed and tested | One saved state machine (`wilds:colossus`: warning, striking, curling, curled, uncurling) with real-time deadlines and a token; the native group is matched to it on every pass and on load. Tested: hit -> warning -> curl; hits while curled change nothing; a strike whose timer was lost is dropped (strikesDropped), never replayed; ordinary recovery to calm. |
| TW34-02 | Oni damage ignores arena boundary | Fixed, needs a device | Incoming damage needs a participant who is alive, in the same dimension and inside the arena (arrows count as their shooter); the finishing blow and contributor note carry the trial's id. Needs two real players (bows). |
| TW34-03 | Recovered Kindlesprite loses its name | Fixed, needs a device | Name saved every follow pass (also a cleared name) and when the sprite unloads; lantern items' name line refreshed. |
| TW34-04 | Species attack interval | Fixed and tested | Per-species `gap` between any two attacks; cooldowns kept outside the fight (survive re-engage). Tested: cooldown carried across disengage/re-engage. |
| TW34-05 | Injured Broodlings re-engage | Fixed and tested | `hold()` blocks engage/look/queued hits for 8 s; runs to its parent. Tested: held, 13.6 -> 6.6 blocks from the parent in 3 s. |
| TW34-06 | Gloom Moth gust cooldown resets | Fixed and tested | Same shared cooldown store as TW34-04. |
| TW34-07 | Timberhorn strips unreachable logs | Fixed and tested | Reach + line checked at pick and at the bite, same trip token, same dimension, not fighting. Tested: ground log yes, log 4 up no, log behind stone no. |
| TW34-08 | Dense canopy prevents Broodling spawn | Fixed and tested | Bounded search under the canopy; saved want/got/tries. Tested: 2 Broodlings on the floor under a 3-deep leaf roof; a second call adds none. |
| TW34-09 | Thorn Druid misattributes food effects | Fixed, needs a device | Food id + 28-38 tick window + the food's effect kinds; one extension per kind per meal. Needs a player eating. |
| TW34-10 | Unique Oni Heart lost or taken | Fixed and tested | `giveKept`: inventory or owed, never dropped; retried at join and every 30 s. Tested: offline winner -> owed. Full-inventory case needs a device. |
| TW34-11 | Texture budget | Not started (device only) | Needs a Switch 2 measurement; no blanket reductions before it. |
| TW34-12/13 | Repeated queries, synchronized scans | Fixed and tested | `entitiesOf(type, maxAge)` shares one query per type; scans spread by a hash of the whole id (`slotOf`). |
| TW34-14 | Deferred hit vs obsolete target | Fixed and tested | Fight token; at impact: same fight, fair, species rule, Peaceful, range, sight; knockback only after a hit that landed. Tested: queued bite voided after a disengage/re-engage. |
| TW34-15 | Unloaded Oni trial outlives reset | Fixed and tested | `seen` saved every 2 s while watched; reset on load/tap/hit when unwatched > 30 s. Tested: 10 s unwatched carries on; 45 s resets. |
| TW34-16 | Colossus strike through cover | Fixed and tested | Shared line-of-sight check. Tested: wall between -> no damage; open, in reach -> 4 damage and push (husk 20 -> 16). |
| TW34-17 | Lantern block state not reconciled | Fixed, needs a device | Loaded bonded lanterns are re-lit/emptied to match the bond every 10 s; held lantern items fixed within 2 s. Roost: an empty recorded Roost resets its look. |
| TW34-18 | Carapex flight choice skipped | Fixed and tested | Air/ground chosen at engagement (`onStart`) for Carapex and Cliffjaw. |
| TW34-19 | Long-lived maps | Fixed | litAt expires, bark/lastStrip/stripping cleared on removal, fight cooldowns and holds pruned, landmark lastWarn pruned; Colossus deadlines live on the entity. |
| TW34-20 | Carapax knockback, Frost Lynx effects | Changed, needs a device | Carapax cuts only the hit's push (after minus before velocity) for landed hits; Lynx effects never override stronger/longer ones. |
| TW34-21 | Companion registry drops owner and name | Fixed and tested | Properties restored; variant and owner name compared. Tested: tamed lynx "Snowball" listed under its owner (1 companion, name and owner saved). |
| TW34-22 | Gloom Moth perching recovery | Fixed and tested | A perched moth with no timer (reloaded) flies on its first update/load. Tested: mode 1 -> 0 within 2 s. |
| TW34-23 | Combat sets and active Oni | Fixed per Director | Universal Grave Sentinel / Sunforged curves; Briarward any melee attacker; the Oni's participant filter still decides. |
| TW34-24 | Recall uses stale destination | Fixed and tested | Caller's place read at the teleport; a fixed spot must still be next to the caller. Tested: recalled to the caller; a spot 40 blocks off refused. |
| TW34-25 | Carapex pollinates after interrupted visit | Fixed | Planting needs: not fighting, same dimension, beside the same flower, flower still there. |
| TW34-26 | Mounted guards exclude Wilds hostiles | Fixed and tested | Replaced by the Director's two modes (`tusk/target.js`). Tested with Guilds+: Defensive shot a husk, not cows; Attack shot a cow outside town, not the cow by a bell, not the guild's guards or Steward. |
| TW34-27 | Delayed bolt bonus eligibility | Fixed and tested | Bonus only from an after-hurt event (the hit landed) on an allowed target, re-checked at the delayed hit. Tested: boltHits counted on the husk only. |
| TW34-28 | Autumn crop targets stale | Fixed, needs a device | At the cue: same bond and sprite, same dimension; moved > 1 block -> crops looked for again; crops must be inside the pulse. |
| TW34-29 | Frost Lynx stuck after hiding | Fixed and tested | Marker `wilds:hiding_until`; a reload mid-trick restores the saved mode. Tested: stay -> follow within 2 s. |
| TW34-30 | Stomp/ram without current checks | Fixed, needs a device | Stomp: same stomp token, same driver, dimension, not wounded, no wall per monster. Ram: still wild, same dimension, in reach, in sight; push only after a landed hit. |
| TW33-27 residual | Boarding guard after the boarder left | Fixed | Seat commit requires the boarder still riding this beast. |

## 0.0.36 additions (2 Dec 2026)
| Item | Status | Notes |
|---|---|---|
| Codex v0.0.34 delivery | Done, server-loaded | 78/78 sprites match the delivered files byte for byte; 53 sound definitions, all 106 files present; 3 particles. Looks and sounds need a device. |
| Five armour sets | Built, server-loaded | 25 items registered; effects need a player wearing them. |
| Nine weapons | Built, server-loaded | 9 items registered; light block id found (`minecraft:light_block_12`). Hits, durability, first-person look need a device. |
| Guilds+ 0.9.42 | Tested together | `caps`: membership true, companionsTable true, guildsVersion 0.9.42; no errors. |

## QA TW36 (The Wilds 0.0.37, 2 Dec 2026)

Drive: "THE WILDS v0.0.36 | Claude Handoff — Release Stabilization & Player Acceptance" (TW36-01 to 19). Server: BDS
1.26.65.1, alone and with Guilds+ 0.9.42 (test build). Player tests: Drive "THE WILDS v0.0.37 | Player Acceptance Testing".

| Id | Change (where) | Server test | Remaining risk |
|---|---|---|---|
| TW36-09 | One damage pipeline: gate, modify, final (`core/damage.js`); companions, Kindlesprite, Oni, armour, weapons, Howdah, Tuskbeast all moved in | 8-health Lynx, 6 damage doubled by a modifier: knocked out at 1 health, not killed (cancelled in "final") | Other add-ons' before-hurt handlers can still run before/after ours (API can't order them) |
| TW36-04 | Side effects from `onLanded` (after-hurt = damage applied): Petaljaw, Cleaver, Hoarfrost, Ridgeback, Briarward, Frostglass, weapon wear | Oni non-participant hit cancelled at "gate" (240 -> 240) | Needs players for each effect |
| TW36-01 | Attack-mode notice when Guilds+ hasn't shared relations (`tusk/menu.js`); fail-closed kept | Guilds+ 0.9.42 hello: membership on, diplomacy off | Guilds+ part 6 not written yet (`GUILDS_PATCH_PROPOSAL.md`) |
| TW36-02 | Every tower arrow carries its beast (`wilds:beast`); the crew rule uses it at impact, beast gone = blocked (`tusk/crewguard.js`, `seats.js`) | Tower shot the husk, bolt bonus once, town cow untouched | Native arrow flight with players aboard needs a device |
| TW36-03 | Staff lights recorded before placing; registry loaded at world load; unreachable spots retried every 10 s and at start; shared holders (`weapons.js`) | Restart: loaded leftover removed, unloaded one kept on record | Real walking/portals need a player |
| TW36-05 | Cleave skips own/allied/unknown Guilds+ hires (`core/diplomacy.js` `hireFairGame`) | - | Device |
| TW36-06 | Town cache per 8x8x8 cell (`tusk/target.js`) | - | - |
| TW36-07 | A seated guard's own arrows are removed as they appear: the tower is the one shot/ammo/rate rule | 0 native shots seen | Guilds+ ammo bookkeeping for a removed native shot unknown |
| TW36-08 | Moth drops a light that is gone (`wildlife.js`) | - | - |
| TW36-10 | Staff `minecraft:allow_off_hand` | Item registers | Device |
| TW36-11 | Sickle replants with one seed from the harvester's bag (no ground drops taken) | - | Device |
| TW36-12 | Moonbough never removes Night Vision (expires by itself) | - | - |
| TW36-13 | Mooneye decided at release (`itemReleaseUse`), arrow matched within 3 ticks | - | Device |
| TW36-14 | Native wear off (`damage_chance` 0); script is the one rule (hit, block, arrow), same item only | - | Device |
| TW36-15 | Recall never uses the surface fallback (`safeNear(..., false)`); clear message | (TW34-24 recall test still passes) | - |
| TW36-16 | `crewEligible` shared by boarding and reload re-seat (fit, same dimension, howdah, owner or invited hirer) | Seated 2 | Guilds+ "return to post" within 10 s of a load still looks like a reload |
| TW36-17 | Mode confirm re-checks 3D range (or driving) and that the mode didn't change meanwhile | - | Device |
| TW36-18 | Guards put down only on checked ground within 2 blocks; no spot: stay where the game put them; count only real dismounts | Walls on both sides: both guards in the open gap, not in stone | - |
| TW36-19 | `groundNear`/`within3d` (`core/spawner.js`): cave Mimics, Bloomling groups, Withered zombies | Cave 40 below the surface: 3 Mimics and 2 zombies at the cave floor | Real terrain |
| TW34-01 residual | Blessing cancelled if hit during its clip (`beings.js`) | - | - |
| Roost note | A loaded, broken Roost no longer blocks a new one nearby (`aether/roost.js`) | - | - |

## 0.0.38 (2 Dec 2026)
| Item | Status | Notes |
|---|---|---|
| Rebuilt armour (5 sets) | Wired, server-loaded | Codex's per-piece geometry, same bone pattern as Basalt; Stormbell helmet animation + particle. Needs a device look. |
| Codex v0.0.36 icons | Done | 34/34 byte-identical in the pack. |
| Weapon sounds | Wired | 3 cues; needs a device listen. |

## 0.0.39 (4 Dec 2026): device content log
| Error | Cause | Fix | Check |
|---|---|---|---|
| 83 x "geometry not found" (armour, weapons) | geometry in `models/attachables/` (not read by the game) | `models/entity/attachables/` | `check_pack.py`; needs a device look |
| Tuskbeast/Bloomling locator clash | our own `armor_offset.default_neck` on each look | removed | `check_pack.py`; needs the device log |
| Sprucewarden `geometry/texture.sprucewarden_l` | layer drawn for a look without a layer | layer only for the armoured look | `check_pack.py` |
| Tuskbeast locator clash (0.0.39 log) | the game derives armor_offset.default_neck from the "body" bone; kinds differ | "body" renamed "torso" (0.0.40) | `check_pack.py` body rule; needs the device log |
| Vibrant Visuals off on the Realm (0.0.40) | RP manifest had no `pbr` capability (Guilds+ neither) | `"capabilities": ["pbr"]` (0.0.41); Guilds+ proposal part 7 | `check_pack.py` manifest rule; needs the Realm |
| Armour arms/legs stiff (Director, 12 Dec) | assigned arm/leg bones hung under `wilds_chestplate`/body | re-parented to the player bones in `armour_models.py` | `check_pack.py` rule 5; device test pending |
