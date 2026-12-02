# The Wilds 0.0.35: revised armour and weapon proposals (2 Dec 2026)

**Status (0.0.36): BUILT.** The Director answered "up to you" (2 Dec 2026); every armour set and weapon below is in the
game as written, plus a swing time for the two heavy weapons (Bedrock has no attack cooldown). Ivory Tusk Lance: held.

The Director asked (2 Dec 2026): "Review the recipes and effects for weapon and armour proposals. Evaluate and change as
you see fit." This replaces the one-line proposals in `docs/DECISIONS_v0.0.34.md` ("Needs the Director"). Nothing here is
in the game yet: these are new designs, so they wait for a yes (Director rule: designs from scratch need approval).
Say yes to all, some, or change any line; each becomes a build task.

## How they were judged
- **One clear job each**, not a copy of vanilla (leather boots already walk on powder snow) or of another set.
- **Universal vs specialised** (Director, 1 Dec): a general effect works on everything; a specialised one names its
  creatures, and the Field Guide lists them.
- **Made from the creatures** where one fits (scutes, membranes, fur, hide), plus ordinary vanilla items.
- **Cost matches tier** (Tier I about leather/chain, II iron, III diamond, IV endgame). Armour: 24 material for a set
  (5 helmet, 8 chest, 7 legs, 4 boots), repaired with its material. Tier stats are the existing table (Phase II §8).
- **Buildable with the stable API** and the shared code (one armour evaluator, the fight rules), no vanilla edits.

## Armour (5 models in Drive Armour/briarforge)

| Set | Was | Verdict | Now: effect | Material (each craft) |
|---|---|---|---|---|
| **Ossuary** (II) | 25% less from wither skeletons | Changed: too narrow, overlaps Gloom Moth's undead list | **The Wither effect can't take hold** (the boss's hits and skulls still hurt). Pairs with Thorn Druid (poison). For Nether fortresses. | Ossuary Plate x2: 1 bone block + 1 soul sand + 1 nether wart |
| **Sunward** (II) | half a heart every 10 s in daylight | Kept, tuned | **Sunlit mending:** in daylight with open sky above, 1 health every 8 s (not while on fire). A slow, honest regen for builders and farmers. | Sunward Weave x2: 1 gold ingot + 1 honeycomb + 1 sunflower |
| **Moonbough** (I) | night vision at night | Kept, made reliable | **Night Vision at night or underground** (no sky light), refreshed so it never flickers; gone a second after a piece comes off. A cheap explorer's set. | Moonbough Bark x4: 2 stripped birch logs + 1 amethyst shard |
| **Frostglass** (II) | walk on powder snow | Changed: leather boots already do this | **Rime:** anything that hits you up close gets Slowness I for 3 s (once per attacker every 4 s; arrows don't count). Universal, like Briarward's thorns but slowing instead of hurting. | Frostglass Shard x2: 2 packed ice + 1 iron ingot |
| **Stormbell** (III) | no lightning damage | Changed: lightning alone is too rare for a Tier III set | **Lightning can't hurt you** (or set you alight), and **in rain or thunder you get Speed I.** | Stormbell Plate x2: 3 copper ingots + 1 lightning rod (about 72 copper a set: copper finally has a use) |

Name note: "Frostglass" is also a Tumbletusk coat (the Field Guide already says so).

## Weapons (10 models in Drive Weapons/Mob-Inspired Weapons)

Damage is Bedrock's (iron sword 7, diamond sword 8, iron axe 6, diamond axe 7). Each weapon repairs with its main material.

| Weapon | Role | Damage / durability | Specialty (universal unless a list is given) | Recipe |
|---|---|---|---|---|
| **Carapex Saber** | light sword | 7 / 350 | **Wingcut:** +4 against flyers, exactly: Phantom, Vex, Blaze, Ghast, Breeze, Bee, Bat, Parrot, Cliffjaw, Gloom Moth, Carapex. | 2 Carapex scutes (any colour) + 1 iron ingot (sword shape) |
| **Crag Cleaver** | axe (chops wood) | 7 / 400 | **Cleave:** a hit also deals 3 to one other creature within 2 blocks of the target. Never your pets, your riders, villagers, or players unless PvP is on. | 2 iron ingots + 1 cobbled deepslate + 2 sticks (axe shape) |
| **Gloomlantern Staff** | light, not a weapon | 3 / 250 | **Moth-light:** while held (either hand) a light follows you (light level 12, never in water, cleaned up when you move or put it away). Gloom Moths drift to you as to a lantern. | 2 Gloomwing Membranes + 1 lantern + 2 sticks |
| **Hoarfrost Axe** | axe (chops wood) | 6 / 375 | **Chill:** every hit gives Slowness I for 2 s. | 1 Frost Lynx fur (any coat) + 2 iron ingots + 1 packed ice + 2 sticks |
| **Ivory Tusk Lance** | mounted lance | - | **HOLD:** Ivory (Tuskbeast tusks) is still deferred by the Director, and vanilla now has spears. Revisit with Ivory. | - |
| **Mandible War Pick** | pickaxe (iron tier) | 5 / 300 | **Tunneler:** Haste I while you hold it and have no sky above you (caves, mines). | 3 Carapex scutes + 2 sticks (pickaxe shape) |
| **Mooneye Recurve** | bow | (bow) / 384 | **Moon-eye:** arrows shot at night or in darkness do +2. | 2 Gloomwing Membranes (the string) + 3 sticks + 1 amethyst shard |
| **Petaljaw Morning Star** | heavy one-hander | 8 / 400, slower | **Blossom:** a hit heals you 1 health, at most once every 2 s (petals burst). | 1 iron block + 2 cherry logs + 1 pink petals |
| **Ridgeback Maul** | two-handed maul | 9 / 450, slowest | **Stagger:** a hit gives Slowness II for 1 s and a stronger push. | 2 iron blocks + 1 Tuskbeast Hide + 2 sticks |
| **Thornvine Sickle** | farming tool | 5 / 250 | **Reap:** cuts grass and flowers instantly; a fully grown crop you harvest with it replants itself from its own seeds. One block at a time (no area breaking, so land protection is never skipped). | 1 Briar Plate + 1 iron ingot + 1 stick |

What these need besides code: Codex already made the 10 models (with textures). Each needs a 32x32 inventory icon (to the
Codex queue once approved). The Gloomlantern light uses the vanilla light block (no new art).

## Not proposed
Riding the Sprucewarden or Timberhorn (the design keeps them wild), Stormmantle / Tempest Leviathan, Wyvern and Ivory: still held.
